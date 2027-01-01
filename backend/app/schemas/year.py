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


class BestGame(BaseModel):
    """Le jeu où il gagne le plus souvent."""

    mode: str
    games: int
    wins: int


class Victim(BaseModel):
    """Celui contre qui il a gagné le plus de parties."""

    name: str
    wins: int
    games: int  # parties communes


class Rhythm(BaseModel):
    hours: list[int]  # parties commencées à chaque heure, à Paris
    hour: int
    weekday: int  # 0 : lundi
    weekday_games: int


class Exploit(BaseModel):
    """La victoire sur l'adversaire le plus au-dessus de lui ce jour-là."""

    name: str
    gap: int
    gain: int
    date: dt.date
    mode: str


class RecordRead(BaseModel):
    """`kind` : longest, fastest, tightest, turn, average ou checkout. Durées en secondes."""

    kind: str
    value: float
    mode: str
    date: dt.date
    rival: str | None = None


class Standing(BaseModel):
    """Sa place parmi les joueurs qu'il a croisés dans l'année."""

    kind: str  # games, wins, rate, seconds, streak, peak
    value: float
    rank: int


class StyleRead(BaseModel):
    key: str
    title: str
    value: float
    rank: int


class Comeback(BaseModel):
    """La victoire arrachée du plus loin."""

    gap: int
    rival: str  # qui menait à ce moment-là
    mode: str
    date: dt.date
    curve: list[int]  # son avance après chacun de ses tours, négative quand il est mené


class Clutch(BaseModel):
    """Au 301 / 501 : les tours où il pouvait finir, et ceux où il l'a fait."""

    chances: int
    hits: int


class Fan(BaseModel):
    """Celui qui l'a le plus soutenu dans les gradins."""

    name: str
    games: int
    messages: int


class Bets(BaseModel):
    """Ses paris à lui, quand il regarde les autres jouer."""

    won: int
    lost: int
    jetons: int
    rank: int
    among: int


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
    expected: float = 0  # victoires attendues si chaque partie se tirait au sort
    darts: int = 0  # au moins : le compteur ne les envoie que depuis peu
    busiest: DayCount | None = None
    best_month: str | None = None
    favourite: GameOfYear | None = None
    best_game: BestGame | None = None
    rhythm: Rhythm | None = None
    places: list[int] = []  # combien de fois 1er, 2e, 3e…
    last: int = 0  # dernier, à trois joueurs ou plus
    nemesis: Nemesis | None = None
    victim: Victim | None = None
    exploit: Exploit | None = None
    records: list[RecordRead] = []
    comeback: Comeback | None = None
    clutch: Clutch | None = None
    fan: Fan | None = None
    bets: Bets | None = None
    rivals: int = 0  # joueurs comparés, lui compris
    standings: list[Standing] = []
    style: StyleRead | None = None
    streak: StreakOfYear | None = None
    peak: Peak | None = None
    curve: list[int] = []
