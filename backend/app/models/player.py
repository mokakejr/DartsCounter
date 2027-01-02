import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import BigInteger, DateTime, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base

if TYPE_CHECKING:
    from app.models.elo import EloHistory
    from app.models.game import GamePlayer
    from app.models.title import PlayerTitle


# Les persos, dans l'ordre de shared/ui/fighters.js. Un joueur porte « knight »,
# ou « knight.23 » : son 2e look (1 à 4) dans sa 3e pose (1 à 4), ou encore
# « knight.23~FF0000-… » avec ses couleurs à lui (services/fighters.py).
FIGHTERS = (
    "engineer", "rogue", "skeleton-warrior", "rogue-hooded", "barbarian", "druid",
    "ranger", "knight", "skeleton-mage", "mage", "skeleton-rogue", "skeleton-minion",
    "bull", "chat",
)


class Player(Base):
    __tablename__ = "players"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    # All nullable — null password_hash means "no account", i.e. an ordinary
    # anonymous player created on the fly by the counter app (get_or_create_player).
    # Signing up either claims an existing unclaimed row or creates a new one.
    password_hash: Mapped[str | None] = mapped_column(nullable=True)
    is_admin: Mapped[bool] = mapped_column(nullable=False, default=False, server_default="false")
    # Activity signal (login + throttled touch on authenticated requests) —
    # drives league ownership inheritance for absentee owners.
    last_login: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    display_name: Mapped[str | None] = mapped_column(nullable=True)
    avatar_path: Mapped[str | None] = mapped_column(nullable=True)
    flight_image_path: Mapped[str | None] = mapped_column(nullable=True)
    accent_color: Mapped[str | None] = mapped_column(nullable=True)
    # Le perso du joueur, dans les deux applis (services/fighters.py).
    fighter: Mapped[str] = mapped_column(Text, nullable=False, server_default="engineer")
    # Gagnés avec les niveaux et les rangs (services/rewards.py) ; rien par défaut.
    decor: Mapped[str | None] = mapped_column(Text, nullable=True)
    victory: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Relative (0.0-1.0) crop region within the source flight image, e.g.
    # {"x": .1, "y": .1, "w": .5, "h": .5, "scale": 1.0} — survives the
    # upload pipeline's resize since that preserves aspect ratio.
    flight_crop_a: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    # Only used when flight_mode == "paired" (vanes 1+3); null in "symmetric" mode.
    flight_crop_b: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    flight_mode: Mapped[str] = mapped_column(nullable=False, server_default="symmetric")

    # Ferveur (parallel, never-negative progression) + daily play streak.
    # The streak break is derived at read time (services/progression.py) —
    # last_streak_update is the timestamp of the last counted game.
    ferveur_xp: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0, server_default="0")
    ferveur_level: Mapped[int] = mapped_column(nullable=False, default=1, server_default="1")
    current_streak: Mapped[int] = mapped_column(nullable=False, default=0, server_default="0")
    last_streak_update: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    game_links: Mapped[list["GamePlayer"]] = relationship(back_populates="player")
    elo_history: Mapped[list["EloHistory"]] = relationship(back_populates="player")
    # selectin: cheap (few rows) and lets player_to_read expose the equipped
    # title without every call site growing a join.
    titles: Mapped[list["PlayerTitle"]] = relationship(lazy="selectin")
