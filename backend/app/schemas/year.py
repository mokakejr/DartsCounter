import datetime as dt

from pydantic import BaseModel

from app.schemas.overview import RankRead


class DayCount(BaseModel):
    date: dt.date
    games: int


class GameOfYear(BaseModel):
    mode: str
    games: int
    wins: int


class Nemesis(BaseModel):
    """Celui qui a gagné le plus de parties contre le joueur."""

    name: str
    losses: int
    revenge: int


class StreakOfYear(BaseModel):
    wins: int
    start: dt.date
    end: dt.date
    ended_by: str | None = None


class Peak(BaseModel):
    elo: int
    date: dt.date
    last: int  # l'Elo à la fin de l'année
    rank: RankRead


class YearRead(BaseModel):
    """`games` compte tout, amicales et solo compris ; `counted` les parties classées."""

    player: str
    year: int
    games: int
    seconds: int
    counted: int
    wins: int
    busiest: DayCount | None = None
    best_month: str | None = None
    favourite: GameOfYear | None = None
    nemesis: Nemesis | None = None
    streak: StreakOfYear | None = None
    peak: Peak | None = None
    curve: list[int] = []
