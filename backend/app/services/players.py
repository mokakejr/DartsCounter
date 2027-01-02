import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models import Game, GamePlayer, Player, PlayerRating
from app.models.elo import GLOBAL_SCOPE
from app.models.title import TITLES
from app.schemas.player import PlayerRead
from app.services.fighters import next_fighter
from app.services.progression import effective_streak, paris_date
from app.services.rewards import DECOR, LEVEL_OF, VICTORY, level_of


MAX_NAME_LENGTH = 12  # tient en entier sur tous les écrans de jeu


class RewardLockedError(Exception):
    pass


def image_url(path: str | None) -> str | None:
    return f"{get_settings().public_api_url}/uploads/{path}" if path else None


def live_streak(player: Player) -> int:
    last = paris_date(player.last_streak_update) if player.last_streak_update else None
    return effective_streak(last, player.current_streak, paris_date())


def equipped_title(player: Player) -> str | None:
    """Label of the equipped title (Player.titles is selectin-loaded)."""
    for t in player.titles:
        if t.is_equipped and t.title_id in TITLES:
            return TITLES[t.title_id].label
    return None


def player_to_read(player: Player) -> PlayerRead:
    return PlayerRead(
        id=player.id,
        name=player.name,
        display_name=player.display_name,
        avatar_url=image_url(player.avatar_path),
        flight_image_url=image_url(player.flight_image_path),
        flight_crop_a=player.flight_crop_a,
        flight_crop_b=player.flight_crop_b,
        flight_mode=player.flight_mode,
        accent_color=player.accent_color,
        fighter=player.fighter,
        decor=player.decor,
        victory=player.victory,
        is_admin=player.is_admin,
        created_at=player.created_at,
        ferveur_xp=player.ferveur_xp,
        ferveur_level=player.ferveur_level,
        current_streak=live_streak(player),
        title=equipped_title(player),
    )


async def get_or_create_player(
    session: AsyncSession, name: str, cache: dict[str, Player] | None = None
) -> Player:
    if cache is not None and name in cache:
        return cache[name]
    player = (await session.execute(select(Player).where(Player.name == name))).scalar_one_or_none()
    if player is None:
        player = Player(name=name, fighter=await next_fighter(session))
        session.add(player)
        await session.flush()
    if cache is not None:
        cache[name] = player
    return player


async def list_players(session: AsyncSession) -> list[PlayerRead]:
    """Avec le nombre de parties jouées, amicales comprises : le compteur met les
    habitués en tête du choix des joueurs (le classement, lui, les ignore)."""
    rows = (await session.execute(select(Player).order_by(Player.name))).scalars().all()
    totals = dict(
        (await session.execute(select(GamePlayer.player_id, func.count()).group_by(GamePlayer.player_id))).all()
    )
    elo = dict(
        (await session.execute(select(PlayerRating.player_id, PlayerRating.rating).where(PlayerRating.scope == GLOBAL_SCOPE))).all()
    )
    return [player_to_read(p).model_copy(update={"games_total": totals.get(p.id, 0), "elo": elo.get(p.id)}) for p in rows]


async def count_games_played(session: AsyncSession, player_id: uuid.UUID) -> int:
    stmt = (
        select(func.count())
        .select_from(GamePlayer)
        .join(Game, Game.id == GamePlayer.game_id)
        .where(GamePlayer.player_id == player_id, Game.is_casual.is_(False))
    )
    return (await session.execute(stmt)).scalar_one()


async def get_by_name(session: AsyncSession, name: str) -> Player | None:
    return (await session.execute(select(Player).where(Player.name == name))).scalar_one_or_none()


class NameTakenError(Exception):
    pass


class NameTooLongError(Exception):
    pass


def check_name_length(name: str | None) -> None:
    if name and len(name) > MAX_NAME_LENGTH:
        raise NameTooLongError(name)


async def _check_rewards(session: AsyncSession, player: Player, updates: dict) -> None:
    """Un décor ou un effet se porte à partir de son niveau. Celui qu'on porte déjà reste."""
    asked = [(f, updates[f]) for f in (DECOR, VICTORY) if updates.get(f) and updates[f] != getattr(player, f)]
    if not asked:
        return
    level = await level_of(session, player.name)
    if any(LEVEL_OF.get(reward, level + 1) > level for reward in asked):
        raise RewardLockedError


async def update_profile(session: AsyncSession, player: Player, updates: dict) -> Player:
    """`updates` should come from `payload.model_dump(exclude_unset=True)` so
    omitted fields are left untouched and an explicit null still clears one."""
    await _check_rewards(session, player, updates)
    # Un pseudo plus long, choisi avant la limite, reste valable tant qu'il ne change pas.
    for field in ("name", "display_name"):
        if field in updates and updates[field] != getattr(player, field):
            check_name_length(updates[field])
    if "name" in updates and updates["name"] != player.name:
        clash = (
            await session.execute(select(Player).where(Player.name == updates["name"]))
        ).scalar_one_or_none()
        if clash is not None:
            raise NameTakenError(updates["name"])
        player.name = updates["name"]
    if "display_name" in updates:
        player.display_name = updates["display_name"]
    if "fighter" in updates:
        player.fighter = updates["fighter"]
    for field in (DECOR, VICTORY):
        if field in updates:
            setattr(player, field, updates[field])
    if "accent_color" in updates:
        player.accent_color = updates["accent_color"]
    if "flight_crop_a" in updates:
        player.flight_crop_a = updates["flight_crop_a"]
    if "flight_crop_b" in updates:
        player.flight_crop_b = updates["flight_crop_b"]
    if "flight_mode" in updates:
        player.flight_mode = updates["flight_mode"]

    await session.commit()
    return player


async def set_image_path(session: AsyncSession, player: Player, slot: str, path: str) -> Player:
    if slot == "avatar":
        player.avatar_path = path
    else:
        player.flight_image_path = path
    await session.commit()
    return player
