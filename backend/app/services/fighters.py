"""Les persos : chaque joueur en a un, le même dans le compteur et sur le site."""

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Player
from app.models.player import FIGHTERS


async def next_fighter(session: AsyncSession) -> str:
    """Le perso le moins porté : deux joueurs ne se ressemblent que si tous sont pris."""
    fighter = func.split_part(Player.fighter, ".", 1)  # sans le look ni la pose
    worn = dict((await session.execute(select(fighter, func.count()).group_by(fighter))).all())
    return min(FIGHTERS, key=lambda f: worn.get(f, 0))
