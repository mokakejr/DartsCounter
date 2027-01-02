from typing import Literal

from pydantic import BaseModel


class RewardRead(BaseModel):
    lv: int | None = None  # gagnée à ce niveau…
    tier: str | None = None  # … ou à ce rang
    kind: Literal["decor", "victory"]
    id: str
    name: str
    open: bool = False  # le joueur demandé l'a gagnée


class RewardsRead(BaseModel):
    rewards: list[RewardRead]
