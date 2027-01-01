"""La rétro : l'année d'un joueur, racontée en quelques chiffres."""

from collections import Counter

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Player
from app.models.elo import GLOBAL_SCOPE
from app.schemas.year import DayCount, GameOfYear, Nemesis, Peak, StreakOfYear, YearRead
from app.services.elo_config import get_engine_config
from app.services.overview import _elo_rows, _games, _Played, rank_progress
from app.services.progression import paris_date

CURVE = 24
MIN_LOSSES = 2  # battu une seule fois : ce n'est pas encore une bête noire


def outline(points: list[int], size: int = CURVE) -> list[int]:
    """La courbe en `size` points : le sommet et le dernier point y sont toujours."""
    if len(points) <= size:
        return points
    top = max(points)
    cuts = [round(i * len(points) / size) for i in range(size + 1)]
    parts = [points[a:b] for a, b in zip(cuts, cuts[1:])]
    kept = [top if top in part else part[-1] for part in parts]
    return kept if kept[-1] == points[-1] else [*kept, points[-1]]


def best_streak(games: list[_Played], me) -> tuple[list[_Played], _Played | None]:
    """Les parties de la plus longue série, et celle qui l'a arrêtée."""
    best, run, ended = [], [], None
    for g in games:
        if g.winner == me:
            run.append(g)
            if len(run) > len(best):
                best, ended = list(run), None
        else:
            if run and run[-1] is (best[-1] if best else None):
                ended = g
            run = []
    return best, ended


async def player_year(session: AsyncSession, player: Player, year: int) -> YearRead:
    me = player.id
    played = [g for g in await _games(session) if me in g.players and paris_date(g.date).year == year]
    counted = [g for g in played if g.counts]
    won = [g for g in counted if g.winner == me]
    names = dict((await session.execute(select(Player.id, Player.name))).all())
    out = YearRead(
        player=player.name, year=year, games=len(played), seconds=sum(g.duration for g in played),
        counted=len(counted), wins=len(won),
    )
    if not played:
        return out

    day, n = Counter(paris_date(g.date) for g in played).most_common(1)[0]
    out.busiest = DayCount(date=day, games=n)
    if won:
        out.best_month = Counter(paris_date(g.date).strftime("%Y-%m") for g in won).most_common(1)[0][0]

    modes = Counter(g.mode for g in played if g.mode != "Challenge")
    if modes:
        mode, n = modes.most_common(1)[0]
        out.favourite = GameOfYear(mode=mode, games=n, wins=sum(g.mode == mode and g.winner == me for g in played))

    lost_to = Counter(g.winner for g in counted if g.winner not in (me, None))
    if lost_to:
        foe, losses = lost_to.most_common(1)[0]
        if losses >= MIN_LOSSES:
            out.nemesis = Nemesis(name=names[foe], losses=losses, revenge=sum(foe in g.players for g in won))

    streak, ended = best_streak(counted, me)
    if streak:
        out.streak = StreakOfYear(
            wins=len(streak), start=paris_date(streak[0].date), end=paris_date(streak[-1].date),
            ended_by=names.get(ended.winner) if ended else None,
        )

    rows = [r for r in await _elo_rows(session, GLOBAL_SCOPE) if r.player_id == me and paris_date(r.date).year == year]
    if rows:
        top = max(rows, key=lambda r: r.elo_after)
        out.peak = Peak(
            elo=top.elo_after, date=paris_date(top.date), last=rows[-1].elo_after,
            rank=rank_progress(top.elo_after, await get_engine_config(session)),
        )
        out.curve = outline([r.elo_after for r in rows])
    return out
