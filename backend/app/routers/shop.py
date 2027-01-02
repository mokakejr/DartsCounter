from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.security import get_current_player
from app.models import Player
from app.schemas.shop import Purchase, ShopRead
from app.services import shop

router = APIRouter(prefix="/shop", tags=["shop"])


@router.get("", response_model=ShopRead)
async def get_shop(player: Player = Depends(get_current_player), session: AsyncSession = Depends(get_db)) -> ShopRead:
    return await shop.shop_for(session, player)


@router.post("/{item_id}/buy", response_model=ShopRead)
async def buy(
    item_id: str,
    payload: Purchase,
    player: Player = Depends(get_current_player),
    session: AsyncSession = Depends(get_db),
) -> ShopRead:
    try:
        return await shop.buy(session, player, item_id, payload.price)
    except shop.UnknownItemError:
        raise HTTPException(404, "Cet objet n’existe pas")
    except shop.AlreadyOwnedError:
        raise HTTPException(409, "Tu l’as déjà")
    except shop.PriceChangedError:
        raise HTTPException(409, "Le prix vient de changer")
    except shop.TooExpensiveError:
        raise HTTPException(402, "Il te manque des capsules")
