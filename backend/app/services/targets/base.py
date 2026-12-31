from dataclasses import dataclass
from typing import Any, Literal, Protocol

EventType = Literal["poster", "announcement"]


@dataclass
class GameEvent:
    """`poster` : {text, image_url, button, thread_key} — le format de tous les messages d'une ligue.
    `announcement` : {title, subtitle, text, button} — une annonce libre, écrite à la main."""

    type: EventType
    data: dict[str, Any]


class NotificationTarget(Protocol):
    url: str

    async def send(self, event: GameEvent) -> None: ...
