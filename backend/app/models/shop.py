import uuid
from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Integer, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class CapsuleMove(Base):
    """Une ligne par gain ou par achat ; ce qu'un joueur possède est leur somme."""

    __tablename__ = "capsule_moves"
    __table_args__ = (UniqueConstraint("player_id", "game_id"), UniqueConstraint("player_id", "source"))

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    player_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("players.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Partie effacée : ce qu'elle avait rapporté part avec elle.
    game_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("games.id", ondelete="CASCADE"), nullable=True, index=True
    )
    source: Mapped[str | None] = mapped_column(Text, nullable=True)  # un prix : « tournoi:<id> », « challenge:<id> »
    day: Mapped[date] = mapped_column(Date, nullable=False)  # à l'heure de Paris
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    detail: Mapped[list] = mapped_column(JSONB, nullable=False)  # [{label, amount}]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class PlayerItem(Base):
    """Ce qu'un joueur a acheté, pour toujours."""

    __tablename__ = "player_items"

    player_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("players.id", ondelete="CASCADE"), primary_key=True
    )
    item_id: Mapped[str] = mapped_column(Text, primary_key=True)
    price: Mapped[int] = mapped_column(Integer, nullable=False)
    bought_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
