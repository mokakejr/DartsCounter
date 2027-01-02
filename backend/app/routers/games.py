import uuid
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.models.game import is_solo
from app.schemas.game import CrowdReport, GameCreate, GameRead, GhostRead
from app.services import brackets
from app.services import games as games_service
from app.services import live
from app.services.notifications import dispatch_game_finished

router = APIRouter(tags=["games"])


@router.post("/games", response_model=GameRead, status_code=201)
async def create_game(
    payload: GameCreate,
    background_tasks: BackgroundTasks,
    session: AsyncSession = Depends(get_db),
) -> GameRead:
    game, created = await games_service.create_game(session, payload)
    await brackets.record(session, game.id)  # même déjà connue : un renvoi rattrape une coupure
    if created and not is_solo(game.mode, game.players):
        # Own DB session, not the request's — by the time background tasks
        # run the request's session (Depends(get_db)) has already closed.
        # Les entraînements solo ne déclenchent aucune notification.
        background_tasks.add_task(dispatch_game_finished, game)
    return game


@router.post("/games/{game_id}/crowd")
async def save_crowd(game_id: uuid.UUID, report: CrowdReport, session: AsyncSession = Depends(get_db)) -> dict:
    """Le public d'une partie suivie en direct, envoyé juste après elle."""
    game = await games_service.get_game(session, game_id)
    match = live.get_match(report.live_match_id)
    if game is None or match is None:
        raise HTTPException(404, "Game or live match not found")
    if sorted(match.players) != sorted(game.raw_data.get("players", [])):
        raise HTTPException(409, "This live match is not that game")
    return {"fans": await games_service.save_crowd(session, game, match, report)}


@router.get("/games/ghosts", response_model=list[GhostRead])
async def ghosts(
    mode: Literal["301", "501"],
    variant: str = "Double Out",
    session: AsyncSession = Depends(get_db),
) -> list[GhostRead]:
    return await games_service.ghosts(session, mode, variant)


@router.get("/games", response_model=list[GameRead])
async def list_games(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    session: AsyncSession = Depends(get_db),
) -> list[GameRead]:
    return await games_service.list_games(session, limit=limit, offset=offset)
