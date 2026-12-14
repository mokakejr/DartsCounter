from dataclasses import dataclass
from typing import Any, Literal, Protocol

EventType = Literal[
    "game_started",
    "game_finished",
    "game_abandoned",
    "weekly_recap",
    "player_ping",
    "provocation",
    "announcement",
]


@dataclass
class GameEvent:
    type: EventType
    data: dict[str, Any]


class NotificationTarget(Protocol):
    async def send(self, event: GameEvent) -> None: ...
