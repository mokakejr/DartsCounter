"""Les salons : une ligue, ses joueurs, et l'adresse où lui écrire.

La règle, partout la même : un salon ne parle que des joueurs de SA ligue. Une
partie avec quelqu'un d'extérieur n'y apparaît jamais, ni son Elo, ni son temps.

Un message par jour dans le salon ; tout le reste va dans son fil. La clé du fil
est choisie par nous (ligue + jour) : rien à retenir côté Google.
"""

import logging
import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import League, LeagueMember, Player
from app.services.leagues import TAVERNE_LEAGUE_ID
from app.services.targets import NotificationTarget, load_targets, target_for_url
from app.services.targets.base import GameEvent

logger = logging.getLogger(__name__)

PARIS = ZoneInfo("Europe/Paris")
OPENS, CLOSES = time(9, 0), time(18, 30)


def now_paris() -> datetime:
    return datetime.now(PARIS)


def is_open(now: datetime | None = None) -> bool:
    return OPENS <= (now or now_paris()).time() < CLOSES


def seconds_until_open(now: datetime | None = None) -> int:
    now = now or now_paris()
    day = now.date() if now.time() < OPENS else now.date() + timedelta(days=1)
    return int((datetime.combine(day, OPENS, PARIS) - now).total_seconds())


@dataclass
class Room:
    league_id: uuid.UUID
    name: str
    members: dict[str, Player]  # par nom de compte
    targets: list[NotificationTarget]
    call_url: str | None = None  # le lien d'appel des parties à distance

    def covers(self, names: Iterable[str]) -> bool:
        """Tous ces joueurs sont-ils de la ligue ?"""
        return set(names) <= self.members.keys()

    def key(self, what: str) -> str:
        return f"{self.league_id}:{what}"

    async def send(
        self, text: str, image_url: str | None = None, *buttons: tuple[str, str], day: date | None = None,
    ) -> bool:  # fmt: skip
        """Poste dans le fil du jour, ou directement dans le salon sans `day`."""
        data = {"text": text, "image_url": image_url, "buttons": buttons}
        if day:
            data["thread_key"] = f"dc-{self.league_id}-{day.isoformat()}"
        sent = False
        for target in self.targets:
            try:
                await target.send(GameEvent(type="poster", data=data))
                sent = True
            except Exception:
                logger.exception("Room %s: message not delivered (%s)", self.name, text)
        return sent


async def list_rooms(session: AsyncSession) -> list[Room]:
    """Une ligue sans adresse n'a pas de salon. Tant qu'aucune n'en a, les
    adresses globales servent à la seule ligue qui existe ; s'il y en a
    plusieurs, on ne devine pas à laquelle elles appartiennent."""
    leagues = (
        await session.execute(
            select(League)
            .options(selectinload(League.memberships).selectinload(LeagueMember.player))
            .order_by(League.created_at)
        )
    ).scalars().all()

    def room(league: League, targets: list[NotificationTarget]) -> Room:
        members = {m.player.name: m.player for m in league.memberships if m.is_active}
        return Room(league.id, league.name, members, targets, league.call_url)

    own = [league for league in leagues if league.webhook_url]
    if own:
        return [room(league, [target_for_url(league.webhook_url)]) for league in own]

    targets = list((await load_targets(session)).values())
    real = [league for league in leagues if league.id != TAVERNE_LEAGUE_ID] or leagues
    if not targets or len(real) != 1:
        logger.warning("No room: %d global target(s), %d league(s), none with a webhook", len(targets), len(real))
        return []
    return [room(real[0], targets)]


def once_each(rooms: Iterable[Room]) -> list[Room]:
    """Deux ligues peuvent partager une adresse : elle ne reçoit qu'un exemplaire."""
    seen: set[str] = set()
    kept = []
    for r in rooms:
        r.targets = [t for t in r.targets if t.url not in seen]
        seen |= {t.url for t in r.targets}
        if r.targets:
            kept.append(r)
    return kept


async def rooms_of(session: AsyncSession, names: Iterable[str]) -> list[Room]:
    """Les salons où cette partie, ou ce joueur, a sa place."""
    names = list(names)
    return once_each(r for r in await list_rooms(session) if r.covers(names))


async def room_of_league(session: AsyncSession, league_id: uuid.UUID) -> Room | None:
    return next((r for r in await list_rooms(session) if r.league_id == league_id), None)
