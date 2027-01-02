"""Le bilan de la soirée : les parties d'une ligue, un jour, en une image à partager.

Une soirée va de 6 h à 6 h le lendemain. Les parties amicales comptent (sauf
celles jouées seul), et comme partout, seulement entre joueurs de la ligue.
"""

from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Game, League
from app.schemas.evening import EveningRead
from app.services import recap, rooms
from app.services.elo import lower_is_better_for
from app.services.elo_config import get_score_direction_map
from app.services.notifications import who_in
from app.services.posters.draw import mode_name
from app.services.posters.kit import signed
from app.services.year import TURN_POINTS, leads

DAWN = timedelta(hours=6)
MEMORY = timedelta(days=60)
MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]


def room_for(league: League) -> rooms.Room:
    return rooms.Room(league.id, league.name, {m.player.name: m.player for m in league.memberships if m.is_active}, [])


def _title(games: list[recap.Played], day: date) -> str:
    hour = (sorted(g.start for g in games)[len(games) // 2] - DAWN).hour
    name = "Soirée" if hour >= 11 else "Journée"  # 17 h, une fois la nuit retirée
    return f"{name} du {recap.WEEKDAYS[day.weekday()].lower()} {day.day}{'er' * (day.day == 1)} {MONTHS[day.month - 1]}"


async def _comeback(session: AsyncSession, games: list[recap.Played]) -> tuple[int, recap.Played, str] | None:
    """Le plus gros retard remonté par un vainqueur : (points, partie, rival)."""
    directions = await get_score_direction_map(session)
    rows = await session.execute(
        select(Game.id, Game.variant, Game.raw_data["players"], Game.raw_data["extra"]["turns"])
        .where(Game.id.in_([g.id for g in games]), Game.raw_data["extra"].has_key("turns"))
    )
    told = {str(id_): rest for id_, *rest in rows}
    best = None
    for g in games:
        if g.id not in told or not g.winner:
            continue
        variant, order, turns = told[g.id]
        if g.winner not in order or len(order) < 2:
            continue
        gap, rival = min(leads(turns, order.index(g.winner), lower_is_better_for(g.mode, variant, directions)), default=(0, 0))
        gap *= TURN_POINTS.get(g.mode, 1)
        if gap < 0 and (best is None or -gap > best[0]):
            best = (-gap, g, order[rival])
    return best


async def read(session: AsyncSession, league: League, day: date | None = None) -> tuple[EveningRead, dict] | None:
    """La soirée demandée, ou la dernière : ce que lit la page, et ce que dessine l'image."""
    room = room_for(league)
    since = (datetime.combine(day, datetime.min.time(), rooms.PARIS) if day else rooms.now_paris()) - MEMORY
    nights: dict[date, list[recap.Played]] = {}
    for g in await recap.room_games(session, room, since, casual=True):
        nights.setdefault((g.start - DAWN).date(), []).append(g)
    day = day or max(nights, default=None)
    if day not in nights:
        return None
    games = nights[day]
    table = recap.totals(games)
    star, best = table[0]
    label = lambda name: who_in(room, name).name  # noqa: E731
    ranked = any(g.elo for g in games)
    data = {
        "title": _title(games, day), "star": who_in(room, star), "delta": best.delta, "wins": best.wins, "games": best.games,
        "rows": [(who_in(room, n), t.wins, t.games, t.delta if ranked else None) for n, t in table],
    }  # fmt: skip
    if found := await _comeback(session, games):
        gap, g, rival = found
        unit = "coup" if g.mode == "Golf" else "point"
        data["comeback"] = (who_in(room, g.winner), f"{gap} {unit}{'s' * (gap > 1)}", f"{label(g.winner)}, contre {label(rival)} ({mode_name(g.mode)})")
    falls = [(g.delta(n), n, g) for g in games for n in g.names if g.delta(n) < 0]
    if falls:
        delta, name, g = min(falls, key=lambda f: f[0])
        against = f", contre {label(g.winner)}" if g.winner and g.winner != name else ""
        data["slap"] = (who_in(room, name), signed(delta), f"{label(name)}{against}")
    days = sorted(nights)
    at = days.index(day)
    return EveningRead(
        day=day, title=data["title"], games=len(games), players=len(table), seconds=sum(g.duration for g in games),
        star=star, last=max(g.start + timedelta(seconds=g.duration) for g in games),
        previous=days[at - 1] if at else None, next=days[at + 1] if at + 1 < len(days) else None,
    ), data  # fmt: skip
