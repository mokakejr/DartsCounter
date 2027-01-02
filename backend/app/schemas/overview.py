import uuid
from datetime import date, datetime

from pydantic import BaseModel

from app.schemas.player import PlayerRead


class RankRead(BaseModel):
    """Le palier (« Gold »), sa division (1 à 3, 0 sans division) et le chemin
    parcouru vers la suivante."""

    tier: str
    division: int
    part: float
    remaining: int | None = None
    next_tier: str | None = None
    next_division: int | None = None


class LevelRead(BaseModel):
    """Le niveau tiré de toutes les parties jouées : il ne redescend jamais."""

    lv: int
    name: str
    xp: int
    next_xp: int | None = None  # None tout en haut
    gift: str | None = None  # ce qu'ouvre le niveau suivant
    pct: int


class OverviewPlayer(BaseModel):
    id: uuid.UUID
    name: str
    display_name: str | None = None
    avatar_url: str | None = None
    accent_color: str | None = None
    fighter: str
    title: str | None = None
    level: LevelRead
    is_active: bool = True
    placed: bool  # assez de parties cette saison pour être classé
    games: int
    wins: int
    win_rate: float
    elo: int
    rank: RankRead
    form: list[bool]
    win_streak: int
    best_win_streak: int
    record: int


class CurveRead(BaseModel):
    name: str
    points: list[int | None]


class DuelRead(BaseModel):
    a: str
    b: str
    a_wins: int
    b_wins: int
    games: int
    b_fighter: str | None = None


class RecentGame(BaseModel):
    id: uuid.UUID
    date: datetime
    mode: str
    variant: str | None = None
    is_casual: bool = False
    players: list[str]
    winner: str | None = None
    winners: list[str] = []  # à 2 contre 2, ils sont deux
    gain: int | None = None  # points gagnés par le vainqueur


class LatestTrophy(BaseModel):
    id: str
    cat: str
    name: str
    desc: str
    player: str
    date: datetime


class ModePlayed(BaseModel):
    mode: str
    games: int


class OverviewRead(BaseModel):
    season: str | None = None
    season_end: date | None = None
    min_games: int
    tiers: list[tuple[str, int]]
    players: list[OverviewPlayer]
    curves: list[CurveRead]
    duel: DuelRead | None = None
    recent: list[RecentGame]
    games_total: int
    modes: list[ModePlayed]  # du plus joué au moins joué


class ModeStatsRead(BaseModel):
    mode: str
    games: int
    wins: int
    # Pour un mois passé : la cote à la fin de ce mois, None si elle n'a pas été gardée.
    elo: int | None = None
    rank: RankRead | None = None


class ProfileRead(BaseModel):
    player: PlayerRead
    level: LevelRead
    min_games: int
    tiers: list[tuple[str, int]]
    position: int | None = None
    season_games: int
    elo: int
    rank: RankRead
    record: int
    games: int
    wins: int
    win_streak: int
    best_win_streak: int
    games_total: int
    seconds: int
    curve: list[int]
    modes: list[ModeStatsRead]
    duels: list[DuelRead]
    calendar: dict[str, int]
    weekday: int | None = None
    recent: list[RecentGame]
    # Les mois joués (« 2026-12 »), le dernier d'abord ; `month` : celui que montrent les
    # chiffres (victoires, temps, courbe, jeux, duels), None : depuis toujours.
    months: list[str] = []
    month: str | None = None
