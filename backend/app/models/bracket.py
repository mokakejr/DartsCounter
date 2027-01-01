import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class Bracket(Base):
    """Un tournoi de soirée à élimination directe. Les « challenges » (Tournament)
    sont autre chose : des essais en solo, chacun de son côté.

    `matches` : tout le tableau, tour par tour (voir services/brackets.py). Chaque
    match prêt porte d'avance l'id de sa prochaine partie : quand elle arrive par
    POST /games, même en retard, le vainqueur avance."""

    __tablename__ = "brackets"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    league_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("leagues.id", ondelete="CASCADE"), index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(Text, nullable=False)
    mode: Mapped[str] = mapped_column(Text, nullable=False)  # l'id du jeu dans le compteur : 'x301'
    variant: Mapped[str | None] = mapped_column(Text, nullable=True)
    legs: Mapped[int] = mapped_column(Integer, nullable=False, default=1)  # manches gagnantes
    draw: Mapped[str] = mapped_column(Text, nullable=False)
    matches: Mapped[list] = mapped_column(JSONB, nullable=False)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("players.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
