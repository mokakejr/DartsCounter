import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.shop import Gain


class GameCreate(BaseModel):
    id: uuid.UUID | None = None  # client-supplied for offline-queue retry idempotency
    date: datetime
    mode: str
    variant: str | None = None
    duration: int = 0
    players: list[str]
    scores: list[int]
    winner: str | None = None  # None/empty for a tie — Shanghai allows this
    is_casual: bool = False  # excluded from Elo, still recorded for personal history
    # Generic per-mode metadata bag (e.g. Bob's 27's rounds_completed/busted) —
    # preserved via raw_data without every mode needing its own typed fields.
    extra: dict[str, Any] | None = None
    # Match live (Epic 11) auquel cette partie correspond. Le compteur l'envoie
    # encore ; exclu du dump, il n'a rien à faire dans raw_data.
    live_match_id: str | None = Field(default=None, exclude=True)

    @model_validator(mode="after")
    def _check_consistency(self) -> "GameCreate":
        if len(self.players) != len(self.scores):
            raise ValueError("players and scores must have the same length")
        if not self.players:
            raise ValueError("players must not be empty")
        if self.winner and self.winner not in self.players:
            raise ValueError("winner must be one of players")
        teams = self.teams
        if teams and sorted(n for team in teams for n in team) != sorted(self.players):
            raise ValueError("teams must hold every player once")
        return self

    @property
    def teams(self) -> list[list[str]]:
        """2 contre 2 : les deux équipes. Toujours amical."""
        found = (self.extra or {}).get("teams") or []
        return found if all(isinstance(t, list) and all(isinstance(n, str) for n in t) for t in found) else []


class FanBets(BaseModel):
    name: str
    won: int = Field(ge=0)
    lost: int = Field(ge=0)
    jetons: int


class CrowdReport(BaseModel):
    """Les paris d'une partie suivie en direct, comptés par le téléphone qui l'a enregistrée."""

    live_match_id: str
    bets: list[FanBets] = Field(max_length=200)


class GamePlayerRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    score: int
    position: int


class GhostRead(BaseModel):
    """La meilleure partie d'un joueur, à rejouer contre lui : ce qu'il lui restait après chaque tour."""

    name: str
    date: datetime
    darts: int
    left: list[int]


class GameRead(BaseModel):
    id: uuid.UUID
    date: datetime
    mode: str
    variant: str | None
    duration: int
    winner: str | None
    is_casual: bool
    extra: dict[str, Any] | None = None
    players: list[GamePlayerRead]
    # En réponse à l'envoi d'une partie : les capsules de chacun.
    capsules: dict[str, list[Gain]] | None = None
