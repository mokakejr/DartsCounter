import asyncio
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Path, Query, Response, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import get_current_player
from app.models import Player
from app.models.elo import GLOBAL_SCOPE
from app.schemas.elo import EloHistoryRead, PlayerEloExtremesRead, PlayerRatingRead
from app.schemas.overview import ProfileRead
from app.schemas.player import PlayerRead, ProfileUpdate
from app.schemas.rewards import RewardsRead
from app.schemas.year import YearRead
from app.services import elo_query
from app.services import ping as ping_service
from app.services import players as players_service
from app.services.notifications import send_who_plays
from app.services.overview import player_profile
from app.services.posters import draw, render_cached
from app.services.posters.kit import Who
from app.services.rewards import REWARDS, level_of
from app.services.rooms import is_open, seconds_until_open
from app.services.uploads import InvalidImageError, Slot, save_image
from app.services.year import player_year

router = APIRouter(tags=["players"])


@router.get("/players", response_model=list[PlayerRead])
async def get_players(session: AsyncSession = Depends(get_db)) -> list[PlayerRead]:
    return await players_service.list_players(session)


@router.get("/players/me", response_model=PlayerRead)
async def get_me(
    player: Player = Depends(get_current_player),
    session: AsyncSession = Depends(get_db),
) -> PlayerRead:
    data = players_service.player_to_read(player)
    data.games_played = await players_service.count_games_played(session, player.id)
    return data


@router.get("/players/me/titles")
async def my_titles(
    player: Player = Depends(get_current_player),
    session: AsyncSession = Depends(get_db),
) -> list[dict]:
    from app.models.title import TITLES
    from app.services import titles as titles_service

    rows = await titles_service.list_titles(session, player.id)
    return [
        {
            "id": r.title_id,
            "label": TITLES[r.title_id].label if r.title_id in TITLES else r.title_id,
            "description": TITLES[r.title_id].description if r.title_id in TITLES else "",
            "unlocked_at": r.unlocked_at,
            "is_equipped": r.is_equipped,
        }
        for r in rows
    ]


@router.post("/players/me/titles/{title_id}/equip", response_model=PlayerRead)
async def equip_title(
    title_id: str,
    player: Player = Depends(get_current_player),
    session: AsyncSession = Depends(get_db),
) -> PlayerRead:
    from app.services import titles as titles_service

    if not await titles_service.equip(session, player.id, title_id):
        raise HTTPException(404, "Title not unlocked")
    await session.refresh(player)
    return players_service.player_to_read(player)


@router.patch("/players/me", response_model=PlayerRead)
async def update_me(
    payload: ProfileUpdate,
    player: Player = Depends(get_current_player),
    session: AsyncSession = Depends(get_db),
) -> PlayerRead:
    try:
        player = await players_service.update_profile(session, player, payload.model_dump(exclude_unset=True))
    except players_service.NameTakenError:
        raise HTTPException(409, "This name is already taken")
    except players_service.NameTooLongError:
        raise HTTPException(422, f"Name is limited to {players_service.MAX_NAME_LENGTH} characters")
    except players_service.RewardLockedError:
        raise HTTPException(403, "Ce niveau n’est pas encore atteint")
    return players_service.player_to_read(player)


@router.post("/players/me/image", response_model=PlayerRead)
async def upload_my_image(
    slot: Slot = Query(...),
    file: UploadFile = File(...),
    player: Player = Depends(get_current_player),
    session: AsyncSession = Depends(get_db),
) -> PlayerRead:
    try:
        path = await save_image(file, slot)
    except InvalidImageError as exc:
        raise HTTPException(400, str(exc))
    player = await players_service.set_image_path(session, player, slot, path)
    return players_service.player_to_read(player)


@router.get("/players/{name}/ratings", response_model=list[PlayerRatingRead])
async def get_player_ratings(name: str, session: AsyncSession = Depends(get_db)) -> list[PlayerRatingRead]:
    player = await players_service.get_by_name(session, name)
    if player is None:
        raise HTTPException(404, "Player not found")
    rows = await elo_query.get_player_ratings(session, player.id)
    return [PlayerRatingRead(**r) for r in rows]


@router.get("/players/{name}/elo-history", response_model=list[EloHistoryRead])
async def get_player_elo_history(
    name: str,
    scope: str | None = Query(default=None),
    session: AsyncSession = Depends(get_db),
) -> list[EloHistoryRead]:
    player = await players_service.get_by_name(session, name)
    if player is None:
        raise HTTPException(404, "Player not found")
    rows = await elo_query.get_player_elo_history(session, player.id, scope)
    return [EloHistoryRead(**r) for r in rows]


@router.get("/players/{name}/elo-extremes", response_model=PlayerEloExtremesRead)
async def get_player_elo_extremes(
    name: str,
    scope: str = Query(default=GLOBAL_SCOPE),
    session: AsyncSession = Depends(get_db),
) -> PlayerEloExtremesRead:
    player = await players_service.get_by_name(session, name)
    if player is None:
        raise HTTPException(404, "Player not found")
    data = await elo_query.get_player_elo_extremes(session, player.id, scope)
    return PlayerEloExtremesRead(**data)


@router.get("/rewards", response_model=RewardsRead)
async def get_rewards(player: str | None = Query(default=None), session: AsyncSession = Depends(get_db)) -> RewardsRead:
    """Ce qu'ouvre chaque niveau, et celui de `player`."""
    return RewardsRead(level=await level_of(session, player) if player else None, rewards=REWARDS)


@router.get("/players/{name}/profile", response_model=ProfileRead)
async def get_profile(
    name: str,
    league_id: uuid.UUID | None = Query(default=None),
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    session: AsyncSession = Depends(get_db),
) -> ProfileRead:
    """Toute la page d'un joueur en un appel. `month` : ses chiffres de ce mois-là."""
    player = await players_service.get_by_name(session, name)
    if player is None:
        raise HTTPException(404, "Player not found")
    return await player_profile(session, player, league_id, month)


async def _year(name: str, year: int, session: AsyncSession) -> YearRead:
    player = await players_service.get_by_name(session, name)
    if player is None:
        raise HTTPException(404, "Player not found")
    return await player_year(session, player, year)


# Avant /year/{year}, qui lirait « 2026.jpg » comme une année.
@router.get("/players/{name}/year/{year}.jpg")
async def get_year_card(name: str, year: int = Path(ge=2000, le=2100), session: AsyncSession = Depends(get_db)) -> Response:
    """La rétro en une image, à partager."""
    data = await _year(name, year, session)
    if not data.games:
        raise HTTPException(404, "No game that year")
    names = [data.player, data.nemesis.name] if data.nemesis else [data.player]
    people = [Who.of(await players_service.get_by_name(session, n)) for n in names]
    jpg = await asyncio.to_thread(lambda: render_cached(draw.year(data, *people)))
    return Response(jpg, media_type="image/jpeg", headers={"Cache-Control": "public, max-age=600"})


@router.get("/players/{name}/year/{year}", response_model=YearRead)
async def get_year(name: str, year: int = Path(ge=2000, le=2100), session: AsyncSession = Depends(get_db)) -> YearRead:
    """La rétro d'un joueur."""
    return await _year(name, year, session)


@router.post("/players/ping", status_code=202)
async def ping(
    player: Player = Depends(get_current_player),
    session: AsyncSession = Depends(get_db),
) -> dict:
    if not is_open():
        raise HTTPException(429, detail={"retry_after_seconds": seconds_until_open(), "closed": True})
    if not await ping_service.try_claim_ping(player.id):
        retry_after = await ping_service.ping_retry_after_seconds(player.id)
        raise HTTPException(429, detail={"retry_after_seconds": retry_after})

    await send_who_plays(session, player)
    return {"status": "sent"}
