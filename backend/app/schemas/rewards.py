from typing import Literal

from pydantic import BaseModel


class RewardRead(BaseModel):
    lv: int
    kind: Literal["decor", "victory"]
    id: str
    name: str


class RewardsRead(BaseModel):
    level: int | None = None  # celui du joueur demandé
    rewards: list[RewardRead]
