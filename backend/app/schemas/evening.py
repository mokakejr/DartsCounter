from datetime import date, datetime

from pydantic import BaseModel


class EveningRead(BaseModel):
    """Une soirée de la ligue. Son image est à /leagues/{id}/evening/{day}.jpg."""

    day: date
    title: str
    games: int
    players: int
    seconds: int
    star: str
    last: datetime  # la fin de la dernière partie
    previous: date | None
    next: date | None
