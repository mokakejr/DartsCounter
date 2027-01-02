"""Ce que les niveaux, les rangs et la boutique débloquent : un décor derrière le perso, un effet quand on gagne.

Persos, looks, couleurs, poses et fonds restent libres : on n'y ajoute que du neuf.
Les dessins sont côté applis (shared/ui/decors.js, shared/ui/winEffects.js).
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EloHistory, Game, Player
from app.models.elo import GLOBAL_SCOPE
from app.schemas.rewards import RewardRead
from app.services.achievements import compute_player_stats
from app.services.elo import RANK_TIERS, rank_for_rating
from app.services.elo_config import get_engine_config, get_settings_row
from app.services.shop import ITEMS, owned_by

DECOR, VICTORY = "decor", "victory"
TIERS = ("Bronze", *RANK_TIERS, "Champion", "Grand Champion")
REWARDS = [
    RewardRead(lv=lv, kind=kind, id=id_, name=name)
    for lv, kind, id_, name in (
        (2, DECOR, "projecteurs", "Projecteurs"),
        (3, VICTORY, "confettis", "Confettis"),
        (4, DECOR, "tunnel", "Tunnel"),
        (5, VICTORY, "flechettes", "Fléchettes"),
        (6, DECOR, "vitesse", "Vitesse"),
        (7, VICTORY, "bulles", "Bulles"),
        (8, DECOR, "trame", "Trame"),
        (9, DECOR, "braises", "Braises"),
        (10, VICTORY, "eclats", "Éclats"),
        (11, DECOR, "relief", "Relief"),
        (12, VICTORY, "centquatrevingt", "180"),
        (13, DECOR, "neon", "Néon"),
        (14, DECOR, "cible", "Cible d’or"),
    )
] + [
    RewardRead(tier=tier, kind=DECOR, id=id_, name=name)
    for tier, id_, name in zip(
        TIERS,
        ("bronze", "argent", "or", "platine", "diamant", "champion", "legende"),
        ("Bronze", "Argent", "Or", "Platine", "Diamant", "Champion", "Grand champion"),
        strict=True,
    )
] + [RewardRead(rarity=i.rarity, kind=i.kind, id=i.id, name=i.name) for i in ITEMS]


def gift(lv: int) -> str | None:
    """Ce qu'ouvre ce niveau, en toutes lettres."""
    found = next((r for r in REWARDS if r.lv == lv), None)
    return found and f"{'le décor' if found.kind == DECOR else 'l’effet'} {found.name}"


async def _level_of(session: AsyncSession, name: str) -> int:
    from app.services.games import list_all_games_raw  # games.py lit déjà players.py, qui nous lit

    stats = compute_player_stats(await list_all_games_raw(session)).get(name)
    return stats["level"]["lv"] if stats else 1


async def _best_tier(session: AsyncSession, name: str) -> int:
    """Le plus haut palier atteint une fois classé (sa place dans TIERS), -1 s'il ne l'a jamais été.
    Redescendre ne le reprend pas."""
    minimum = max(1, (await get_settings_row(session)).min_ranked_games)
    ratings = (
        await session.scalars(
            select(EloHistory.elo_after)
            .join(Player, Player.id == EloHistory.player_id)
            .join(Game, Game.id == EloHistory.game_id)
            .where(Player.name == name, EloHistory.scope == GLOBAL_SCOPE)
            .order_by(Game.date, Game.id)
        )
    ).all()[minimum - 1 :]
    if not ratings:
        return -1
    return TIERS.index(rank_for_rating(max(ratings), await get_engine_config(session)).rstrip(" I"))


async def rewards_of(session: AsyncSession, name: str | None) -> list[RewardRead]:
    """Toutes les récompenses ; `open` : celles que ce joueur a gagnées."""
    if name is None:
        return REWARDS
    level, tier = await _level_of(session, name), await _best_tier(session, name)
    player_id = await session.scalar(select(Player.id).where(Player.name == name))
    bought = await owned_by(session, player_id)

    def is_open(r: RewardRead) -> bool:
        if r.rarity:
            return r.id in bought
        return r.lv <= level if r.lv else TIERS.index(r.tier) <= tier

    return [r.model_copy(update={"open": is_open(r)}) for r in REWARDS]
