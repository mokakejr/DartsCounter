"""Ce que montrent la page Ligue et la page d'un joueur, calculé en une passe
sur l'historique : le site n'a plus à télécharger toutes les parties."""

import uuid
from collections import Counter, defaultdict
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import EloHistory, Game, GamePlayer, LeagueMember, Player, PlayerRating
from app.models.elo import GLOBAL_SCOPE, elo_scope_for
from app.models.game import SOLO_MODES
from app.schemas.overview import (
    CurveRead, DuelRead, LatestTrophy, LevelRead, ModePlayed, ModeStatsRead, OverviewPlayer, OverviewRead,
    ProfileRead, RankRead, RecentGame,
)
from app.services.achievements import (
    ACHIEVEMENTS, compute_achievements, compute_player_stats, level_for_xp,
)
from app.services.elo import EloConfig, rank_tier_boundaries
from app.services.elo_config import get_engine_config, get_settings_row
from app.services.games import list_all_games_raw
from app.services.players import player_to_read
from app.services.progression import paris_date
from app.services.rewards import gift
from app.services.seasons import counts_since, get_active_season
from app.services.stats import get_leaderboard

FORM = 5  # pastilles de forme
RACERS = 5  # courbes de la course
RECENT = 8
MIN_DUEL = 3  # parties communes avant de parler de duel
CURVE_MAX = 80


@dataclass
class _Played:
    id: uuid.UUID
    date: datetime
    mode: str
    variant: str | None
    duration: int
    is_casual: bool
    winner: uuid.UUID | None
    players: list[uuid.UUID] = field(default_factory=list)
    winners: list[uuid.UUID] = field(default_factory=list)

    @property
    def counts(self) -> bool:
        """Une vraie partie de la ligue : ni amicale, ni en solo."""
        return not self.is_casual and self.mode not in SOLO_MODES and len(self.players) > 1


async def _games(session: AsyncSession) -> list[_Played]:
    rows = await session.execute(
        select(Game.id, Game.date, Game.mode, Game.variant, Game.duration, Game.is_casual, Game.winner_id)
        .order_by(Game.date, Game.id)
    )
    games = {r[0]: _Played(*r) for r in rows}
    links = await session.execute(
        select(GamePlayer.game_id, GamePlayer.player_id, GamePlayer.position).order_by(GamePlayer.position)
    )
    for game_id, player_id, position in links:
        games[game_id].players.append(player_id)
        if position == 1 and games[game_id].winner:
            games[game_id].winners.append(player_id)
    return list(games.values())


async def _levels(session: AsyncSession) -> dict[str, LevelRead]:
    stats = compute_player_stats(await list_all_games_raw(session))
    return {name: _level(s["level"]) for name, s in stats.items()}


def _level(found: dict) -> LevelRead:
    return LevelRead(
        lv=found["lv"], name=found["name"], xp=found["xp"], pct=found["pct"],
        next_xp=None if found["isMax"] else found["nextXP"],
        gift=gift(found["lv"] + 1),
    )


async def _rosters(session: AsyncSession, league_ids: Sequence[uuid.UUID], gone: bool = False) -> list[set[uuid.UUID]]:
    """Les membres, ligue par ligue. `gone` : avec ceux qui sont partis."""
    query = select(LeagueMember.league_id, LeagueMember.player_id).where(LeagueMember.league_id.in_(league_ids))
    if not gone:
        query = query.where(LeagueMember.is_active.is_(True))
    rosters: dict[uuid.UUID, set[uuid.UUID]] = {}
    for league_id, player_id in await session.execute(query):
        rosters.setdefault(league_id, set()).add(player_id)
    return list(rosters.values())


def rank_progress(rating: int, config: EloConfig) -> RankRead:
    """Le palier, sa division, et ce qui reste avant la suivante."""
    bounds = rank_tier_boundaries(config)
    k = next((i for i, (_, lo, hi) in enumerate(bounds) if lo <= rating < hi), len(bounds) - 1)
    name, lo, hi = bounds[k]
    tier, division = _split(name)
    if k == len(bounds) - 1:
        return RankRead(tier=tier, division=division, part=1)
    # Le Bronze n'a pas de plancher : on le compte comme une division ordinaire.
    span = config.rank_tier_value / 3 if k == 0 else hi - lo
    next_tier, next_division = _split(bounds[k + 1][0])
    return RankRead(
        tier=tier, division=division, part=round(max(0, 1 - (hi - rating) / span), 3),
        remaining=round(hi - rating), next_tier=next_tier, next_division=next_division,
    )


def _split(name: str) -> tuple[str, int]:
    for division, suffix in ((3, " III"), (2, " II"), (1, " I")):
        if name.endswith(suffix):
            return name.removesuffix(suffix), division
    return name, 0


def tier_floors(config: EloConfig) -> list[tuple[str, int]]:
    floors: dict[str, int] = {}
    for name, lo, _ in rank_tier_boundaries(config)[1:]:
        floors.setdefault(_split(name)[0], round(lo))
    return list(floors.items())


def _streaks(results: list[bool]) -> tuple[int, int]:
    """Victoires d'affilée : la série en cours, et la plus longue."""
    best = run = 0
    for won in results:
        run = run + 1 if won else 0
        best = max(best, run)
    return run, best


def _results(games: list[_Played]) -> dict[uuid.UUID, list[bool]]:
    out: dict[uuid.UUID, list[bool]] = defaultdict(list)
    for g in games:
        for p in g.players:
            out[p].append(g.winner == p)
    return out


def _thin(points: list[int], size: int = CURVE_MAX) -> list[int]:
    if len(points) <= size:
        return points
    step = len(points) / size
    return [points[int(i * step)] for i in range(size - 1)] + [points[-1]]


async def _elo_rows(session: AsyncSession, scope: str, since=None) -> list:
    stmt = (
        select(EloHistory.game_id, EloHistory.player_id, EloHistory.elo_after, EloHistory.delta, Game.date)
        .join(Game, Game.id == EloHistory.game_id)
        .where(EloHistory.scope == scope)
        .order_by(Game.date, Game.id)
    )
    if since is not None:
        stmt = stmt.where(Game.date >= since)
    return (await session.execute(stmt)).all()


def _recent(g: _Played, names: dict, gains: dict) -> RecentGame:
    return RecentGame(
        id=g.id, date=g.date, mode=g.mode, variant=g.variant, is_casual=g.is_casual,
        players=[names[p] for p in g.players], winner=names.get(g.winner), winners=[names[p] for p in g.winners],
        gain=gains.get((g.id, g.winner)),
    )


async def league_overview(
    session: AsyncSession, league_ids: Sequence[uuid.UUID] = (), mode: str | None = None
) -> OverviewRead:
    config = await get_engine_config(session)
    min_games = (await get_settings_row(session)).min_ranked_games
    season = await get_active_season(session)
    scope = mode or GLOBAL_SCOPE

    rosters = await _rosters(session, league_ids)
    if len(league_ids) == 1:
        board = await get_leaderboard(session, mode, league_ids[0])
    else:
        board = await get_leaderboard(session, mode, among=league_ids)
        if league_ids:
            together = set().union(*rosters)
            board = [r for r in board if r.id in together]
    members = {r.id for r in board if r.is_active}
    names = {r.id: r.name for r in board}
    fighters = dict((await session.execute(select(Player.id, Player.fighter))).all())

    levels = await _levels(session)

    everything = await _games(session)
    names |= dict((await session.execute(select(Player.id, Player.name))).all())
    # Le classement repart chaque mois, et ce qui l'accompagne avec lui : forme,
    # victoires, record, duel. Le total depuis toujours est sur la page du joueur.
    since = counts_since(season)
    ever = await _rosters(session, league_ids, gone=True)
    ranked_games = [
        g for g in everything
        if g.counts and (mode is None or elo_scope_for(g.mode) == mode)
        and (not league_ids or any(r.issuperset(g.players) for r in ever))
    ]
    season_games = [g for g in ranked_games if since is None or g.date.date() >= since]
    results, form = _results(ranked_games), _results(season_games)

    rows = await _elo_rows(session, scope, since)
    gains = {(r.game_id, r.player_id): r.delta for r in rows}
    record: dict[uuid.UUID, int] = {}
    for r in rows:
        record[r.player_id] = max(record.get(r.player_id, r.elo_after), r.elo_after)

    players = []
    for r in board:
        streak, best = _streaks(results[r.id])
        players.append(OverviewPlayer(
            **r.model_dump(exclude={"rank"}), fighter=fighters[r.id],
            level=levels.get(r.name) or _level(level_for_xp(0)),
            rank=rank_progress(r.elo, config), placed=r.is_active and r.games >= min_games,
            form=form[r.id][-FORM:], win_streak=streak, best_win_streak=best,
            record=max(record.get(r.id, r.elo), r.elo),
        ))
    # Les classés d'abord, puis ceux à qui il manque des parties, puis les partis.
    players.sort(key=lambda p: (not p.is_active, not p.placed, -p.elo))

    # La course : une valeur par partie jouée pour tous, chacun gardant sa cote entre deux.
    racers = [p for p in players if p.placed][:RACERS]
    curves: dict[uuid.UUID, list[int | None]] = {p.id: [] for p in racers}
    now: dict[uuid.UUID, int] = {}
    seen = None
    for r in rows:
        if r.game_id != seen and seen is not None:
            for pid, line in curves.items():
                line.append(now.get(pid))
        seen = r.game_id
        now[r.player_id] = r.elo_after
    if seen is not None:
        for pid, line in curves.items():
            line.append(now.get(pid))

    # Une partie de la ligue se joue entre ses membres : un seul joueur de
    # l'extérieur et elle n'en est pas une (même règle que l'Elo et les annonces).
    # Les essais d'un challenge ont leur page : dix joueurs, trois essais, ils noieraient les autres.
    shown = [
        g for g in everything
        if g.players and g.mode != "Challenge" and (not league_ids or any(r.issuperset(g.players) for r in rosters))
    ]
    modes = Counter(elo_scope_for(g.mode) for g in shown if g.counts)
    if mode is not None:
        shown = [g for g in shown if elo_scope_for(g.mode) == mode]
    return OverviewRead(
        season=season.name if season else None, season_end=season.end_date if season else None,
        min_games=min_games, tiers=tier_floors(config), players=players,
        curves=[CurveRead(name=p.name, points=_thin(curves[p.id])) for p in racers if curves[p.id]],
        duel=_tightest(season_games, members, names),
        recent=[_recent(g, names, gains) for g in reversed(shown[-RECENT:])],
        games_total=len(shown), modes=[ModePlayed(mode=m, games=n) for m, n in modes.most_common()],
    )


def _duels(games: list[_Played], among: set[uuid.UUID]) -> dict[tuple[uuid.UUID, uuid.UUID], list[int]]:
    """(a, b) → [victoires de a, victoires de b, parties communes]."""
    pairs: dict[tuple[uuid.UUID, uuid.UUID], list[int]] = defaultdict(lambda: [0, 0, 0])
    for g in games:
        present = sorted(among.intersection(g.players), key=str)
        for i, a in enumerate(present):
            for b in present[i + 1:]:
                score = pairs[a, b]
                score[0] += g.winner == a
                score[1] += g.winner == b
                score[2] += 1
    return pairs


def _tightest(games: list[_Played], members: set, names: dict) -> DuelRead | None:
    """Le duel le plus disputé : beaucoup de victoires de chaque côté, peu d'écart."""
    live = {k: v for k, v in _duels(games, members).items() if v[2] >= MIN_DUEL and v[0] and v[1]}
    if not live:
        return None
    (a, b), (wa, wb, n) = max(live.items(), key=lambda kv: (min(kv[1][:2]) - abs(kv[1][0] - kv[1][1]), kv[1][2]))
    return DuelRead(a=names[a], b=names[b], a_wins=wa, b_wins=wb, games=n)


def _month(when: datetime) -> str:
    return paris_date(when).isoformat()[:7]


async def player_profile(
    session: AsyncSession, player: Player, league_id: uuid.UUID | None = None, month: str | None = None
) -> ProfileRead:
    config = await get_engine_config(session)
    min_games = (await get_settings_row(session)).min_ranked_games
    board = [r for r in await get_leaderboard(session, None, league_id) if r.is_active]
    if all(r.id != player.id for r in board):  # hors de la ligue affichée
        board = await get_leaderboard(session)
    placed = [r.id for r in board if r.games >= min_games]
    me = next(r for r in board if r.id == player.id)

    everything = [g for g in await _games(session) if player.id in g.players]
    months = list(dict.fromkeys(_month(g.date) for g in reversed(everything)))
    month = month if month in months else None
    streak, _ = _streaks([g.winner == player.id for g in everything if g.counts])  # en cours, quel que soit le mois
    during = [g for g in everything if month is None or _month(g.date) == month]
    counted = [g for g in during if g.counts]
    _, best = _streaks([g.winner == player.id for g in counted])
    names = dict((await session.execute(select(Player.id, Player.name))).all())

    rows = [r for r in await _elo_rows(session, GLOBAL_SCOPE) if r.player_id == player.id]
    gains = {(r.game_id, r.player_id): r.delta for r in rows}
    ratings: dict[str, float] = {}
    if month is None:
        rows_now = await session.execute(
            select(PlayerRating.scope, PlayerRating.rating).where(PlayerRating.player_id == player.id)
        )
        ratings = {scope: rating for scope, rating in rows_now}
    curve = [r.elo_after for r in rows if month is None or _month(r.date) == month]

    per_mode: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for g in counted:
        tally = per_mode[elo_scope_for(g.mode)]
        tally[0] += 1
        tally[1] += g.winner == player.id
    modes = []
    for m, (n, w) in per_mode.items():
        elo = ratings.get(m, config.starting_rating)
        if month is not None:  # la cote à la fin de ce mois-là
            then = [r.elo_after for r in await _elo_rows(session, m) if r.player_id == player.id and _month(r.date) == month]
            elo = then[-1] if then else None
        modes.append(ModeStatsRead(mode=m, games=n, wins=w, elo=elo, rank=None if elo is None else rank_progress(elo, config)))

    against: dict[uuid.UUID, list[int]] = defaultdict(lambda: [0, 0, 0])
    for g in counted:
        for other in g.players:
            if other != player.id:
                score = against[other]
                score[0] += g.winner == player.id
                score[1] += g.winner == other
                score[2] += 1

    days = Counter(paris_date(g.date) for g in everything)
    weekdays = Counter(d.weekday() for d in days.elements())
    seconds = sum(g.duration for g in during)
    fighters = dict((await session.execute(select(Player.name, Player.fighter))).all())
    return ProfileRead(
        player=player_to_read(player), level=(await _levels(session)).get(player.name) or _level(level_for_xp(0)),
        min_games=min_games, tiers=tier_floors(config),
        position=placed.index(player.id) + 1 if player.id in placed else None,
        season_games=me.games, elo=me.elo, rank=rank_progress(me.elo, config),
        record=max(curve, default=me.elo) if month else max([me.elo, *curve]),
        games=len(counted), wins=sum(g.winner == player.id for g in counted),
        win_streak=streak, best_win_streak=best, games_total=len(during), seconds=seconds,
        curve=_thin(curve), months=months, month=month,
        modes=sorted(modes, key=lambda m: (-(m.elo or 0), -m.games)),
        duels=[
            DuelRead(a=player.name, b=names[o], a_wins=w, b_wins=lost, games=n, b_fighter=fighters[names[o]])
            for o, (w, lost, n) in sorted(against.items(), key=lambda kv: -kv[1][2])
        ],
        calendar={d.isoformat(): n for d, n in sorted(days.items())},
        weekday=weekdays.most_common(1)[0][0] if weekdays else None,
        recent=[_recent(g, names, gains) for g in reversed(everything[-RECENT:])],
    )


async def latest_trophies(
    session: AsyncSession, league_ids: Sequence[uuid.UUID] = (), size: int = 4, look_back: int = 12
) -> list[LatestTrophy]:
    """On rejoue les dernières parties une à une : un trophée est daté de la
    première partie après laquelle son joueur l'a."""
    games = await list_all_games_raw(session)
    wanted = None
    if league_ids:
        members = set().union(*await _rosters(session, league_ids))
        rows = await session.execute(select(Player.name).where(Player.id.in_(members)))
        wanted = set(rows.scalars())
    by_id = {a["id"]: a for a in ACHIEVEMENTS}
    after = compute_achievements(compute_player_stats(games))
    found: list[LatestTrophy] = []
    for k in range(len(games) - 1, max(-1, len(games) - 1 - look_back), -1):
        before = compute_achievements(compute_player_stats(games[:k]))
        for trophy, names in after.items():
            for name in names:
                # Un titre qui change de mains (« meilleur score ») n'est daté que pour qui jouait.
                if name in games[k]["players"] and name not in before[trophy] and (wanted is None or name in wanted):
                    a = by_id[trophy]
                    found.append(LatestTrophy(
                        id=trophy, cat=a["cat"], name=a["name"], desc=a["desc"], player=name, date=games[k]["date"],
                    ))
        if len(found) >= size:
            break
        after = before
    return _varied(found, size)


def _varied(found: list[LatestTrophy], size: int) -> list[LatestTrophy]:
    """Une seule partie peut en débloquer dix : on montre d'abord un trophée par joueur."""
    seen: set[str] = set()
    first = [t for t in found if not (t.player in seen or seen.add(t.player))]
    return (first + [t for t in found if t not in first])[:size]
