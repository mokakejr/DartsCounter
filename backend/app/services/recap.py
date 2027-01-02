"""Les comptes du jour et de la semaine, pour les messages d'une ligue.

Tout part de `room_games` : les parties classées où chaque joueur est de la
ligue. Le reste (Elo gagné, temps de jeu, duels, séries) se calcule dessus, donc
rien d'extérieur à la ligue ne peut s'y glisser.
"""

from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from itertools import combinations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import EloHistory, Game, GamePlayer, Player
from app.models.elo import GLOBAL_SCOPE
from app.models.game import SOLO_MODES
from app.services.rooms import PARIS, Room

MODE_LABELS = {
    "Cricket": "Cricket",
    "SuperCricket": "Super Cricket",
    "Shanghai": "Shanghai",
    "ShanghaiBull": "Shanghai Bull",
    "ShanghaiRandom": "Shanghai Random",
    "ShanghaiCrazy": "Shanghai Crazy",
    "FiftyOne": "51",
    "Bob27": "Bob's 27",
    "RoundTheClock": "Round the Clock",
    "Killer": "Killer",
    "HalveIt": "Halve It",
    "301": "301",
    "501": "501",
    "Mexicain": "Mexicain",
    "Golf": "Golf",
    "Handicap": "Handicap",
    "PatateChaude": "Patate chaude",
    "RoiDeLaCible": "Roi de la cible",
    "Challenge": "Challenge",
}
WEEKDAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"]


def mode_label(mode: str) -> str:
    return MODE_LABELS.get(mode, mode)


@dataclass
class Played:
    """Une partie de la ligue. `elo` : {joueur: (avant, après, gagné)}."""

    id: str
    start: datetime
    mode: str
    names: list[str]
    winner: str | None
    duration: int
    elo: dict[str, tuple[int, int, int]] = field(default_factory=dict)
    mate: str | None = None  # à 2 contre 2, le partenaire du vainqueur

    def won(self, name: str) -> bool:
        return name in (self.winner, self.mate)

    def delta(self, name: str) -> int:
        return self.elo[name][2] if name in self.elo else 0


def _mate(game: Game) -> str | None:
    teams = (game.raw_data.get("extra") or {}).get("teams") or []
    won = game.raw_data.get("winner")
    return next((n for team in teams if won in team for n in team if n != won), None)


async def room_games(
    session: AsyncSession, room: Room, start: datetime | None = None, end: datetime | None = None, casual: bool = False
) -> list[Played]:
    query = (
        select(Game)
        .options(selectinload(Game.players).selectinload(GamePlayer.player), selectinload(Game.winner))
        .where(Game.mode.not_in(SOLO_MODES))
        .order_by(Game.date)
    )
    if not casual:
        query = query.where(Game.is_casual.is_(False))
    if start:
        query = query.where(Game.date >= start)
    if end:
        query = query.where(Game.date < end)
    rows = [
        g for g in (await session.execute(query)).scalars()
        if len(g.players) > 1 and room.covers(p.player.name for p in g.players)
    ]
    elo: dict = defaultdict(dict)
    changes = await session.execute(
        select(EloHistory.game_id, Player.name, EloHistory.elo_before, EloHistory.elo_after, EloHistory.delta)
        .join(Player, Player.id == EloHistory.player_id)
        .where(EloHistory.scope == GLOBAL_SCOPE, EloHistory.game_id.in_([g.id for g in rows]))
    )
    for game_id, name, before, after, delta in changes:
        elo[game_id][name] = (before, after, delta)
    return [
        Played(
            id=str(g.id), start=g.date.astimezone(PARIS), mode=g.mode, names=[p.player.name for p in g.players],
            winner=g.winner.name if g.winner else None, duration=g.duration or 0, elo=elo[g.id],
            mate=_mate(g),
        )
        for g in rows
    ]  # fmt: skip


@dataclass
class Totals:
    seconds: int = 0
    wins: int = 0
    games: int = 0
    delta: int = 0


def totals(games: list[Played]) -> list[tuple[str, Totals]]:
    """Chaque joueur, du plus gros gain d'Elo à la plus grosse perte."""
    out: dict[str, Totals] = defaultdict(Totals)
    for g in games:
        for name in g.names:
            t = out[name]
            t.seconds += g.duration
            t.games += 1
            t.wins += g.won(name)
            t.delta += g.delta(name)
    return sorted(out.items(), key=lambda x: (-x[1].delta, -x[1].wins, x[1].games, x[0]))


def streak(games: list[Played], name: str) -> int:
    """Victoires d'affilée jusqu'à la dernière partie."""
    n = 0
    for g in reversed(games):
        if name in g.names:
            if g.winner != name:
                break
            n += 1
    return n


def face_to_face(games: list[Played], a: str, b: str) -> tuple[int, int]:
    shared = [g for g in games if a in g.names and b in g.names]
    return sum(g.winner == a for g in shared), sum(g.winner == b for g in shared)


def week_bounds(now: datetime) -> tuple[datetime, datetime]:
    """D'un vendredi 16 h au suivant : aucune partie du week-end ne se perd."""
    end = (now - timedelta(days=(now.weekday() - 4) % 7)).replace(hour=16, minute=0, second=0, microsecond=0)
    if end > now:
        end -= timedelta(days=7)
    return end - timedelta(days=7), end


def _days(games: list[Played], start: datetime) -> list[tuple[str, int]]:
    """Les parties jour par jour ; un week-end vide ne prend pas de place."""
    count = Counter(g.start.date() for g in games)
    days = [start.date() + timedelta(days=i) for i in range(8)]
    keep = [d for i, d in enumerate(days) if count[d] or (0 < i and d.weekday() < 5)]
    return [("LMMJVSD"[d.weekday()], count[d]) for d in keep]


def summarize_week(games: list[Played], history: list[Played], start: datetime) -> dict | None:
    """Les chiffres de la semaine, en noms de comptes. None s'il n'y a rien à raconter."""
    if not games:
        return None
    table = totals(games)
    star, best = table[0]
    mode, mode_games = Counter(mode_label(g.mode) for g in games).most_common(1)[0]
    data = {
        "star": star, "delta": best.delta, "wins": best.wins, "games": best.games,
        "streak": streak(history, star), "total": len(games), "days": _days(games, start),
        "mode": next(g.mode for g in games if mode_label(g.mode) == mode), "mode_games": mode_games, "table": table,
    }  # fmt: skip

    pairs = Counter(pair for g in games for pair in combinations(sorted(g.names), 2) if g.winner in pair)
    if pairs:
        (a, b), met = max(pairs.items(), key=lambda x: (x[1], -abs(face_to_face(games, *x[0])[0] * 2 - x[1])))
        if met >= 2:
            wins_a, wins_b = face_to_face(games, a, b)
            data["duel"] = (a, b, wins_a, wins_b) if wins_a >= wins_b else (b, a, wins_b, wins_a)

    wins = [g for g in games if g.winner and g.delta(g.winner) > 0]
    if wins:
        g = max(wins, key=lambda g: g.delta(g.winner))
        data["coup"] = (g.winner, g.delta(g.winner), [n for n in g.names if n != g.winner])
    longest = max(games, key=lambda g: g.duration)
    if longest.duration >= 60:
        data["longest"] = (longest.duration, longest.winner, longest.names)
    return data
