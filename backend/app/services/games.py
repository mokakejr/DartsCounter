import uuid
from datetime import date, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import EloHistory, Game, GamePlayer, Player, PlayerRating
from app.models.elo import GLOBAL_SCOPE, elo_scope_for
from app.models.game import is_solo
from app.schemas.game import CrowdReport, GameCreate, GamePlayerRead, GameRead, GhostRead
from app.services import capsules
from app.services.elo import recompute_elo
from app.services.elo_config import get_engine_config, get_score_direction_map
from app.services.leagues import in_one_league
from app.services.players import get_or_create_player
from app.services.progression import apply_game_to_player
from app.services.seasons import season_for_date
from app.services.titles import evaluate_titles

_EAGER = (selectinload(Game.players).selectinload(GamePlayer.player), selectinload(Game.winner))


def _shown(extra: dict | None) -> dict | None:
    """Le tour par tour ne sert qu'à la rétro : il alourdirait chaque liste de parties."""
    return {k: v for k, v in extra.items() if k != "turns"} if extra else extra


def _to_game_read(game: Game) -> GameRead:
    return GameRead(
        id=game.id,
        date=game.date,
        mode=game.mode,
        variant=game.variant,
        duration=game.duration,
        winner=game.winner.name if game.winner else None,
        is_casual=game.is_casual,
        extra=_shown(game.raw_data.get("extra")),
        players=[
            GamePlayerRead(name=gp.player.name, score=gp.score, position=gp.position)
            for gp in game.players
        ],
    )


def _winners(payload: GameCreate) -> set[str]:
    """Le vainqueur, avec son partenaire à 2 contre 2."""
    team = next((t for t in payload.teams if payload.winner in t), [payload.winner])
    return {name for name in team if name}


async def get_game(session: AsyncSession, game_id: uuid.UUID) -> Game | None:
    return await session.get(Game, game_id, options=_EAGER)


async def create_game(session: AsyncSession, payload: GameCreate) -> tuple[GameRead, bool]:
    """Returns (game, created) — created is False on an idempotent retry hit,
    so callers (e.g. the notification dispatch) don't re-announce a game that
    was already reported once."""
    game_id = payload.id or uuid.uuid4()

    existing = await get_game(session, game_id)
    if existing is not None:
        return _to_game_read(existing).model_copy(update={"capsules": await capsules.paid_for(session, existing)}), False

    # Entraînement solo (1 joueur) : aucune victoire n'est comptée — pas de
    # winner_id persisté, pas de bonus XP de victoire, pas de série de victoires,
    # et jamais classé.
    solo = is_solo(payload.mode, payload.players)

    # Rattache la partie à sa saison d'après sa date. La colonne existait dans
    # le schéma depuis le début mais n'était jamais écrite (colonne morte) : le
    # scoping par saison se faisait entièrement par comparaison de dates. La
    # peupler rend les requêtes par saison indexables et robustes aux imports.
    season = await season_for_date(session, payload.date.date())

    # L'Elo se joue entre membres d'une même ligue : avec quelqu'un de
    # l'extérieur la partie est amicale, quoi qu'ait demandé le compteur
    # (son choix reste dans raw_data).
    casual = payload.is_casual or solo or bool(payload.teams) or not await in_one_league(session, payload.players)

    game = Game(
        id=game_id,
        date=payload.date,
        mode=payload.mode,
        variant=payload.variant,
        duration=payload.duration,
        is_casual=casual,
        season_id=season.id if season else None,
        raw_data=payload.model_dump(mode="json"),
    )
    session.add(game)

    cache: dict[str, Player] = {}
    players_by_name: dict[str, Player] = {}
    winners = _winners(payload)
    game_players_read: list[GamePlayerRead] = []
    for name, score in zip(payload.players, payload.scores, strict=True):
        player = await get_or_create_player(session, name, cache)
        players_by_name[name] = player
        is_winner = name in winners
        position = 1 if is_winner else 2
        session.add(
            GamePlayer(
                game_id=game_id,
                player_id=player.id,
                score=score,
                position=position,
            )
        )
        if name == payload.winner and not solo:
            game.winner_id = player.id
        game_players_read.append(GamePlayerRead(name=name, score=score, position=position))

    # Ferveur XP + daily streak — awarded on every game, casual included:
    # the progression layer always ends on a positive note (Epic 7.3).
    darts_by_name = (payload.extra or {}).get("darts") or {}
    for name, player in players_by_name.items():
        darts = darts_by_name.get(name, 0)
        apply_game_to_player(
            player,
            payload.date,
            is_victory=name in winners and not solo,
            darts_total=int(darts or 0),
        )

    # Avant l'Elo : « mieux classé » se juge sur le classement d'avant la partie.
    paid = await capsules.pay(session, game, players_by_name, payload.teams, set() if solo else winners)

    score_direction = await get_score_direction_map(session) if not casual else {}

    updates = []
    ratings_by_player_id: dict[tuple[uuid.UUID, str], PlayerRating] = {}
    if not casual:
        player_ids = [p.id for p in players_by_name.values()]
        existing_ratings = (
            await session.execute(select(PlayerRating).where(PlayerRating.player_id.in_(player_ids)))
        ).scalars().all()
        ratings_by_player_id = {(r.player_id, r.scope): r for r in existing_ratings}

        initial_ratings: dict[str, dict[str, float]] = {}
        initial_games_played: dict[str, dict[str, int]] = {}
        for name, player in players_by_name.items():
            for scope in (GLOBAL_SCOPE, elo_scope_for(payload.mode)):
                row = ratings_by_player_id.get((player.id, scope))
                if row is not None:
                    initial_ratings.setdefault(name, {})[scope] = row.rating
                    initial_games_played.setdefault(name, {})[scope] = row.games_played

        config = await get_engine_config(session)
        updates = recompute_elo(
            [{
                "id": game_id,
                "mode": payload.mode,
                "variant": payload.variant,
                "players": payload.players,
                "scores": payload.scores,
                "winner": payload.winner,
            }],
            config,
            score_direction,
            initial_ratings=initial_ratings,
            initial_games_played=initial_games_played,
        )
    for u in updates:
        player_id = players_by_name[u.player_name].id
        session.add(
            EloHistory(
                player_id=player_id,
                game_id=u.game_id,
                scope=u.scope,
                elo_before=u.elo_before,
                elo_after=u.elo_after,
                delta=u.delta,
                perf_multiplier=u.perf_multiplier,
            )
        )
        row = ratings_by_player_id.get((player_id, u.scope))
        if row is None:
            row = PlayerRating(player_id=player_id, scope=u.scope, rating=u.elo_after, games_played=1)
            session.add(row)
            ratings_by_player_id[(player_id, u.scope)] = row
        else:
            row.rating = u.elo_after
            row.games_played += 1

    # Title conditions read the ratings/streaks updated above (same session,
    # pre-commit state is visible to its own queries).
    await evaluate_titles(session, list(players_by_name.values()))

    await session.commit()

    return GameRead(
        id=game_id,
        date=payload.date,
        mode=payload.mode,
        variant=payload.variant,
        duration=payload.duration,
        winner=None if solo else payload.winner,
        is_casual=casual,
        extra=_shown(payload.extra),
        players=game_players_read,
        capsules=paid,
    ), True


async def ghosts(session: AsyncSession, mode: str, variant: str) -> list[GhostRead]:
    """La meilleure partie finie de chacun à un 301 ou un 501, seul ou à plusieurs.
    Seules les parties notées tour par tour (`extra.turns`) se rejouent."""
    rows = await session.execute(
        select(Game.date, Game.raw_data["players"], Game.raw_data["extra"])
        .where(Game.mode == mode, Game.variant == variant, Game.raw_data["extra"].has_key("turns"))
        .order_by(Game.date)
    )
    best: dict[str, GhostRead] = {}
    for date_, names, extra in rows:
        for seat, name in enumerate(names):
            left = [int(mode) - scores[seat] for who, *scores in extra["turns"] if who == seat]
            darts = (extra.get("darts") or {}).get(name)
            if left and left[-1] == 0 and darts and (name not in best or darts < best[name].darts):
                best[name] = GhostRead(name=name, date=date_, darts=darts, left=left)
    return sorted(best.values(), key=lambda g: g.darts)


async def save_crowd(session: AsyncSession, game: Game, match, report: CrowdReport) -> int:
    """Range le public avec la partie, une seule fois. Du téléphone, on ne prend
    que les paris ; qui était là et combien il a parlé, le serveur le sait."""
    if "crowd" in game.raw_data:
        return len(game.raw_data["crowd"])
    bets = {b.name: b for b in report.bets}
    crowd = [
        {
            "name": name, "side": fan["side"], "messages": fan["messages"], "throws": fan["throws"],
            "won": bets[name].won if name in bets else 0,
            "lost": bets[name].lost if name in bets else 0,
            "jetons": bets[name].jetons if name in bets else 0,
        }
        for name, fan in match.fans.items() if name not in match.players
    ]  # fmt: skip
    game.raw_data = {**game.raw_data, "crowd": crowd}
    await session.commit()
    return len(crowd)


async def list_games(session: AsyncSession, limit: int = 50, offset: int = 0) -> list[GameRead]:
    rows = (
        await session.execute(
            select(Game).options(*_EAGER).order_by(Game.date.desc()).limit(limit).offset(offset)
        )
    ).scalars().all()
    return [_to_game_read(g) for g in rows]


async def list_all_games_raw(
    session: AsyncSession,
    since: date | None = None,
    until_exclusive: date | None = None,
) -> list[dict]:
    """Games as plain dicts for the achievement engine, ascending chronological
    order. `since` / `until_exclusive` bornent la fenêtre de saison — mêmes
    bornes que get_leaderboard : Game.date >= since et Game.date < until_exclusive.
    Sans bornes : tout l'historique."""
    query = select(Game).options(*_EAGER).order_by(Game.date)
    if since is not None:
        query = query.where(Game.date >= since)
    if until_exclusive is not None:
        query = query.where(Game.date < until_exclusive)
    rows = (await session.execute(query)).scalars().all()
    return [_to_achievement_dict(g) for g in rows]


def _to_achievement_dict(g: Game) -> dict:
    return {
        "id": str(g.id),
        "date": g.date.isoformat(),
        "mode": g.mode,
        "variant": g.variant,
        "players": [gp.player.name for gp in g.players],
        # Aligné sur "players" — les trophées basés sur le score (ex. « Thomas »)
        # indexent la liste par la position du joueur.
        "scores": [gp.score for gp in g.players],
        "winner": g.winner.name if g.winner else None,
        "duration": g.duration or 0,
    }


async def list_games_between(session: AsyncSession, start: datetime, end: datetime) -> list[GameRead]:
    rows = (
        await session.execute(
            select(Game).options(*_EAGER).where(Game.date >= start, Game.date <= end).order_by(Game.date)
        )
    ).scalars().all()
    return [_to_game_read(g) for g in rows]
