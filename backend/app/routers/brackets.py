"""Les tournois de soirée. Lire et jouer sans compte, comme tout le compteur ;
lancer un tournoi demande d'être de la ligue, l'arrêter d'en être capitaine ou
de l'avoir lancé."""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import get_current_player
from app.models import Bracket, Player
from app.routers.leagues import _get_league_or_404, _require_role
from app.services import brackets
from app.services.players import get_by_name

router = APIRouter(prefix="/brackets", tags=["brackets"])


class BracketCreate(BaseModel):
    league_id: uuid.UUID
    title: str = Field(min_length=1, max_length=40)
    mode: Literal[brackets.MODES]
    variant: str | None = Field(default=None, max_length=20)
    legs: int = Field(default=1, ge=1, le=3)
    draw: Literal[brackets.DRAW_RANDOM, brackets.DRAW_ELO] = brackets.DRAW_ELO
    players: list[str] = Field(min_length=brackets.MIN_PLAYERS, max_length=brackets.MAX_PLAYERS)


class Forfeit(BaseModel):
    winner: str


async def _get_or_404(session: AsyncSession, bracket_id: uuid.UUID) -> Bracket:
    bracket = await session.get(Bracket, bracket_id)
    if bracket is None:
        raise HTTPException(404, "Tournoi introuvable")
    return bracket


async def _managed(session: AsyncSession, bracket_id: uuid.UUID, player: Player) -> Bracket:
    bracket = await _get_or_404(session, bracket_id)
    if bracket.created_by != player.id:
        _require_role(await _get_league_or_404(session, bracket.league_id), player, "admin")
    return bracket


@router.post("", status_code=201)
async def create(
    payload: BracketCreate, player: Player = Depends(get_current_player), session: AsyncSession = Depends(get_db)
) -> dict:
    league = await _get_league_or_404(session, payload.league_id)
    _require_role(league, player, "member")
    members = {m.player.name: m.player for m in league.memberships if m.is_active}
    if len(set(payload.players)) != len(payload.players) or not set(payload.players) <= set(members):
        raise HTTPException(400, "Un joueur est en double, ou n’est pas dans la ligue")
    if await brackets.running(session, league.id):
        raise HTTPException(409, "Un tournoi est déjà en cours dans cette ligue")
    bracket = await brackets.create(
        session, league.id, payload.title.strip(), payload.mode, payload.variant, payload.legs,
        payload.draw, [members[n] for n in payload.players], player.id,
    )  # fmt: skip
    return await brackets.to_dict(session, bracket)


@router.get("")
async def latest(league_id: list[uuid.UUID] = Query(max_length=50), session: AsyncSession = Depends(get_db)) -> list[dict]:
    return [await brackets.to_dict(session, b) for b in await brackets.latest(session, league_id)]


@router.get("/{bracket_id}")
async def read(bracket_id: uuid.UUID, session: AsyncSession = Depends(get_db)) -> dict:
    return await brackets.to_dict(session, await _get_or_404(session, bracket_id))


@router.post("/{bracket_id}/matches/{number}/forfeit")
async def forfeit(
    bracket_id: uuid.UUID, number: int, payload: Forfeit,
    player: Player = Depends(get_current_player), session: AsyncSession = Depends(get_db),
) -> dict:  # fmt: skip
    await _managed(session, bracket_id, player)
    winner = await get_by_name(session, payload.winner)
    bracket = winner and number >= 0 and await brackets.forfeit(session, bracket_id, number, winner)
    if not bracket:
        raise HTTPException(409, "Ce match n’est pas à jouer")
    return await brackets.to_dict(session, bracket)


@router.delete("/{bracket_id}", status_code=204)
async def stop(
    bracket_id: uuid.UUID, player: Player = Depends(get_current_player), session: AsyncSession = Depends(get_db)
) -> None:
    await session.delete(await _managed(session, bracket_id, player))
    await session.commit()
