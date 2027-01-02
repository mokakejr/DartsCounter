from datetime import datetime
from typing import Literal

from pydantic import BaseModel

Rarity = Literal["commun", "rare", "epique", "legendaire"]


class Gain(BaseModel):
    label: str
    amount: int


class ShopItem(BaseModel):
    kind: Literal["decor", "victory"]
    id: str
    name: str
    rarity: Rarity
    price: int
    was: int | None = None  # le prix des autres jours, pour le fond du jour
    owned: bool = False


class ShopRead(BaseModel):
    balance: int
    items: list[ShopItem]  # du plus rare au plus simple
    deal: str  # l'id du fond du jour
    until: datetime  # quand il change
    rules: list[Gain]
    prizes: list[Gain]  # tournois et challenges
    won: list[Gain]  # mes prix de la semaine
    games_today: int
    games_full: int  # au-delà, une partie rapporte moitié moins
    games_paid: int  # au-delà, plus rien ce jour-là


class Purchase(BaseModel):
    price: int  # celui que le joueur a vu : s'il a changé entre-temps, on ne débite pas
