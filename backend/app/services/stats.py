import uuid
from collections.abc import Sequence
from datetime import date, timedelta

from sqlalchemy import exists, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Game, GamePlayer, League, LeagueMember, Player, PlayerRating, Season
from app.models.elo import GLOBAL_SCOPE, modes_in_family
from app.schemas.stats import PlayerStats
from app.services.elo import rank_for_rating
from app.services.elo_config import get_engine_config
from app.services.players import equipped_title, image_url, live_streak


def played_inside(league_ids: Sequence[uuid.UUID]):
    """Les parties d'une de ces ligues : tous leurs joueurs en sont, ou en ont
    été. Un seul joueur de l'extérieur et ce n'est pas une partie de la ligue."""
    members = select(LeagueMember.player_id).where(LeagueMember.league_id == League.id).correlate(League)
    outsider = exists().where(GamePlayer.game_id == Game.id, GamePlayer.player_id.not_in(members)).correlate(Game, League)
    return exists().where(League.id.in_(league_ids), ~outsider).correlate(Game)


async def get_leaderboard(
    session: AsyncSession,
    mode: str | None = None,
    league_id: uuid.UUID | None = None,
    until: date | None = None,
    season: "Season | str | None" = None,
    among: Sequence[uuid.UUID] = (),
) -> list[PlayerStats]:
    """`mode=None` is the global leaderboard (games/wins across every mode,
    elo = the "global" scope rating). Passing a mode name scopes all three
    to just that mode — used by the dashboard's per-mode Standings filter.
    `league_id` restricts rows to that league's members; inactive ("ghost")
    members are returned last with is_active=False, and only games played
    between members count. `among` : la même règle pour plusieurs ligues, sans
    restreindre les lignes.

    `season` choisit la fenêtre de comptage des parties/victoires :
      - None (défaut) : la saison en cours — comportement historique, le
        classement repart d'un soft reset chaque mois ;
      - "all" : tout l'historique, sans borne de date ;
      - un objet Season : la fenêtre [start_date, end_date] de cette saison.

    ⚠️ L'Elo affiché reste toujours la cote VIVANTE (PlayerRating), c'est-à-dire
    celle de la saison courante. Il n'existe pas de cote « à cette date » :
    l'Elo d'une saison passée est figé dans season_standings, exposé par
    l'endpoint palmarès. Un classement `season=<passée>` donne donc les bons
    comptages de participation, mais l'Elo est la cote actuelle — le sélecteur
    du dashboard route les saisons closes vers le palmarès pour cette raison.

    `until` borne le comptage à la fin de ce jour inclus. Réservé à l'archivage
    du palmarès : le job de clôture tourne peu après minuit, mais s'il a pris
    du retard (conteneur redémarré), les parties du mois suivant déjà jouées ne
    doivent pas gonfler le classement de la saison qu'on est en train de figer.
    """
    from app.services.seasons import counts_since, get_active_season

    # Always joined to Game (not just when `mode` is passed) so casual games —
    # excluded from Elo but still logged for personal history — never count
    # toward the competitive "games played" used for leaderboard ranking.
    games_query = (
        select(GamePlayer.player_id, func.count().label("games"))
        .join(Game, Game.id == GamePlayer.game_id)
        .where(Game.is_casual.is_(False))
    )
    wins_query = (
        select(GamePlayer.player_id, func.count().label("wins"))
        .join(Game, Game.id == GamePlayer.game_id)
        .where(Game.is_casual.is_(False), GamePlayer.position == 1)
    )

    # Résolution de la fenêtre de saison.
    if season == "all":
        window = None
    elif season is None:
        window = await get_active_season(session)
    else:
        window = season  # objet Season déjà résolu par le routeur

    since = counts_since(window)
    if since is not None:
        games_query = games_query.where(Game.date >= since)
        wins_query = wins_query.where(Game.date >= since)
        # Borne haute pour une saison close (fenêtre complète), pas pour la
        # saison active dont end_date est future/nulle.
        if window.end_date is not None:
            end_cutoff = window.end_date + timedelta(days=1)
            games_query = games_query.where(Game.date < end_cutoff)
            wins_query = wins_query.where(Game.date < end_cutoff)
    if until is not None:
        cutoff = until + timedelta(days=1)
        games_query = games_query.where(Game.date < cutoff)
        wins_query = wins_query.where(Game.date < cutoff)
    if league_id is not None or among:
        inside = played_inside([league_id] if league_id is not None else among)
        games_query = games_query.where(inside)
        wins_query = wins_query.where(inside)
    if mode is not None:
        # A mode filter may be a shared Elo scope name (e.g. "Shanghai") that
        # several literal Game.mode strings feed into — count all of them,
        # not just the exact string, so this matches the shared rating below.
        family_modes = modes_in_family(mode)
        games_query = games_query.where(Game.mode.in_(family_modes))
        wins_query = wins_query.where(Game.mode.in_(family_modes))
    games_subq = games_query.group_by(GamePlayer.player_id).subquery()
    wins_subq = wins_query.group_by(GamePlayer.player_id).subquery()

    config = await get_engine_config(session)
    scope = mode or GLOBAL_SCOPE

    games_col = func.coalesce(games_subq.c.games, 0)
    wins_col = func.coalesce(wins_subq.c.wins, 0)
    elo_col = func.coalesce(PlayerRating.rating, config.starting_rating)

    stmt = (
        select(Player, games_col.label("games"), wins_col.label("wins"), elo_col.label("elo"))
        .outerjoin(games_subq, games_subq.c.player_id == Player.id)
        .outerjoin(wins_subq, wins_subq.c.player_id == Player.id)
        .outerjoin(
            PlayerRating,
            (PlayerRating.player_id == Player.id) & (PlayerRating.scope == scope),
        )
    )
    if league_id is not None:
        stmt = (
            stmt.add_columns(LeagueMember.is_active.label("is_active"))
            .join(LeagueMember, LeagueMember.player_id == Player.id)
            .where(LeagueMember.league_id == league_id)
            .order_by(LeagueMember.is_active.desc(), elo_col.desc())
        )
    else:
        stmt = stmt.order_by(elo_col.desc())
    rows = (await session.execute(stmt)).all()

    return [
        PlayerStats(
            id=r.Player.id,
            name=r.Player.name,
            display_name=r.Player.display_name,
            avatar_url=image_url(r.Player.avatar_path),
            flight_image_url=image_url(r.Player.flight_image_path),
            accent_color=r.Player.accent_color,
            games=r.games,
            wins=r.wins,
            win_rate=round(r.wins / r.games, 3) if r.games else 0.0,
            elo=r.elo,
            rank=rank_for_rating(r.elo, config),
            is_active=getattr(r, "is_active", True),
            ferveur_xp=r.Player.ferveur_xp,
            ferveur_level=r.Player.ferveur_level,
            current_streak=live_streak(r.Player),
            title=equipped_title(r.Player),
        )
        for r in rows
    ]


async def get_head_to_head(session: AsyncSession, names: list[str]) -> list[dict]:
    """Pairwise duel history + Elo-based win probability for the "Rivalité"
    block on the pre-game screen (Epic 5.2)."""
    from itertools import combinations

    from app.services.games import list_all_games_raw

    config = await get_engine_config(session)
    games = await list_all_games_raw(session)

    ratings = dict(
        (
            await session.execute(
                select(Player.name, PlayerRating.rating)
                .join(PlayerRating, PlayerRating.player_id == Player.id)
                .where(Player.name.in_(names), PlayerRating.scope == GLOBAL_SCOPE)
            )
        ).all()
    )

    pairs = []
    for a, b in combinations(names, 2):
        a_wins = b_wins = 0
        for g in games:
            players = g["players"]
            if a in players and b in players:
                if g["winner"] == a:
                    a_wins += 1
                elif g["winner"] == b:
                    b_wins += 1
        ra = ratings.get(a, config.starting_rating)
        rb = ratings.get(b, config.starting_rating)
        prob = 1 / (1 + 10 ** ((rb - ra) / config.convergence))
        pairs.append({"a": a, "b": b, "a_wins": a_wins, "b_wins": b_wins, "a_win_probability": round(prob, 3)})
    return pairs


async def get_modes_meta(session: AsyncSession) -> list[dict]:
    """Per-mode-family activity stats feeding the mode-card tags (Epic 5.1):
    the front derives 🔥 Tendance (most played over 30 days) and ⏱️ Rapide
    (short average duration) from these numbers."""
    from datetime import datetime, timedelta, timezone

    from app.models.elo import elo_scope_for

    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    rows = (
        await session.execute(
            select(
                Game.mode,
                func.count().label("games"),
                func.count().filter(Game.date >= cutoff).label("games_30d"),
                func.avg(Game.duration).filter(Game.duration > 0).label("avg_duration"),
            ).group_by(Game.mode)
        )
    ).all()

    families: dict[str, dict] = {}
    for mode, games, games_30d, avg_duration in rows:
        fam = families.setdefault(
            elo_scope_for(mode), {"games": 0, "games_30d": 0, "_durs": []}
        )
        fam["games"] += games
        fam["games_30d"] += games_30d
        if avg_duration:
            fam["_durs"].append(float(avg_duration))
    return [
        {
            "mode": name,
            "games": f["games"],
            "games_30d": f["games_30d"],
            "avg_duration": round(sum(f["_durs"]) / len(f["_durs"])) if f["_durs"] else None,
        }
        for name, f in families.items()
    ]
