"""Les capsules : la monnaie de la boutique, qu'on ne gagne qu'en jouant.

Réglé sur le rythme des vraies parties (scripts/simulate_capsules.py le rejoue) : une partie
rapporte une vingtaine de capsules, un habitué environ 200 par semaine. Rejouer sans fin ne
paie pas : au-delà de FULL parties dans la journée c'est moitié moins, au-delà de PAID rien.
"""

from collections.abc import Collection, Mapping
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.models import CapsuleMove, Game, GamePlayer, Player, PlayerRating
from app.models.elo import GLOBAL_SCOPE
from app.schemas.shop import Gain
from app.services.progression import paris_date

FINISHED, WON, STRONGER, FIRST, FRESH = 10, 10, 5, 10, 5
FULL, PAID = 5, 10
SHORTEST = 60  # secondes : en dessous, ce n'était pas une partie

RULES = [
    Gain(label="Finir une partie", amount=FINISHED),
    Gain(label="La gagner", amount=WON),
    Gain(label="Battre un mieux classé", amount=STRONGER),
    Gain(label="Première partie du jour", amount=FIRST),
    Gain(label="Un adversaire pas vu de la semaine", amount=FRESH),
]


def gains(*, won: bool, stronger: bool, fresh: bool, today: int) -> list[Gain]:
    """Ce que rapporte une partie. `today` : celles déjà payées dans la journée."""
    if today >= PAID:
        return []
    found = [Gain(label="Partie finie", amount=FINISHED)]
    if won:
        found.append(Gain(label="Gagnée", amount=WON))
    if won and stronger:
        found.append(Gain(label="Contre un mieux classé", amount=STRONGER))
    if fresh:
        found.append(Gain(label="Un adversaire pas vu de la semaine", amount=FRESH))
    if today == 0:
        found.append(Gain(label="Première du jour", amount=FIRST))
    if today >= FULL:
        found = [Gain(label=g.label, amount=g.amount // 2) for g in found]
    return found


async def balance_of(session: AsyncSession, player_id) -> int:
    total = await session.scalar(select(func.coalesce(func.sum(CapsuleMove.amount), 0)).where(CapsuleMove.player_id == player_id))
    return max(0, int(total))  # une partie effacée peut reprendre des capsules déjà dépensées


async def games_paid(session: AsyncSession, player_id, day: date) -> int:
    return await session.scalar(
        select(func.count()).where(CapsuleMove.player_id == player_id, CapsuleMove.day == day, CapsuleMove.game_id.is_not(None))
    )


async def _seen_this_week(session: AsyncSession, game: Game, ids: Collection) -> set[tuple]:
    """Les paires de joueurs qui se sont déjà croisées dans les sept jours d'avant."""
    me, other = aliased(GamePlayer), aliased(GamePlayer)
    rows = await session.execute(
        select(me.player_id, other.player_id)
        .join(other, other.game_id == me.game_id)
        .join(Game, Game.id == me.game_id)
        .where(
            me.player_id.in_(ids), other.player_id.in_(ids), me.player_id != other.player_id,
            Game.id != game.id, Game.date < game.date, Game.date >= game.date - timedelta(days=7),
        )
        .distinct()
    )  # fmt: skip
    return set(rows.tuples())


async def pay(session: AsyncSession, game: Game, players: Mapping[str, Player], teams: list[list[str]], winners: set[str]) -> dict[str, list[Gain]]:
    """Paie chacun pour cette partie ; l'appelant enregistre. À appeler avant que l'Elo ne bouge.
    Il faut au moins deux vrais comptes : on ne gagne rien seul, ni contre un nom inventé."""
    if game.duration < SHORTEST or sum(p.password_hash is not None for p in players.values()) < 2:
        return {}
    ids = [p.id for p in players.values()]
    # Deux parties envoyées en même temps ne doivent pas être toutes deux « la première du jour ».
    await session.execute(select(Player.id).where(Player.id.in_(ids)).order_by(Player.id).with_for_update())
    elo = dict(
        (await session.execute(select(PlayerRating.player_id, PlayerRating.rating).where(PlayerRating.player_id.in_(ids), PlayerRating.scope == GLOBAL_SCOPE))).tuples().all()
    )
    seen, day, paid = await _seen_this_week(session, game, ids), paris_date(game.date), {}
    for name, player in players.items():
        mates = next((t for t in teams if name in t), [name])
        rivals = [p.id for n, p in players.items() if n not in mates]
        found = gains(
            won=name in winners,
            stronger=player.id in elo and any(elo.get(r, 0) > elo[player.id] for r in rivals),
            fresh=any((player.id, r) not in seen for r in rivals),
            today=await games_paid(session, player.id, day),
        )
        if found:
            paid[name] = found
            session.add(CapsuleMove(player_id=player.id, game_id=game.id, day=day, amount=sum(g.amount for g in found), detail=[g.model_dump() for g in found]))
    return paid


async def paid_for(session: AsyncSession, game: Game) -> dict[str, list[Gain]]:
    """Ce qu'une partie déjà enregistrée a rapporté : un renvoi dit la même chose."""
    rows = await session.execute(select(Player.name, CapsuleMove.detail).join(Player, Player.id == CapsuleMove.player_id).where(CapsuleMove.game_id == game.id))
    return {name: [Gain(**g) for g in detail] for name, detail in rows.tuples()}
