"""La boutique : des fonds vivants qui s'achètent en capsules (services/capsules.py).

Ceux des rangs et des niveaux n'y sont pas : ils se méritent (services/rewards.py).
Les dessins sont côté applis, comme les autres (shared/ui/decors.js).
"""

import random
from datetime import date, datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import CapsuleMove, Player, PlayerItem
from app.schemas.shop import Gain, ShopItem, ShopRead
from app.services import capsules
from app.services.progression import PARIS, paris_date

# Combien de temps un habitué joue pour chacun : ~2 semaines, un mois, deux à trois, six.
PRICES = {"commun": 250, "rare": 600, "epique": 1100, "legendaire": 1800}
DEAL = 0.8  # le fond du jour, à -20 %

ITEMS = [
    ShopItem(kind="decor", id=id_, name=name, rarity=rarity, price=PRICES[rarity])
    for rarity, id_, name in (
        ("legendaire", "finale", "Finale PDC"),
        ("legendaire", "trounoir", "Trou noir"),
        ("legendaire", "dragon", "L’œil du dragon"),
        ("legendaire", "titan", "Titan"),
        ("epique", "volcan", "Volcan"),
        ("epique", "aurore", "Aurore"),
        ("epique", "orage", "Orage"),
        ("epique", "portail", "Portail"),
        ("epique", "ville", "La ville"),
        ("rare", "route", "Route 80"),
        ("rare", "fuji", "Soleil rouge"),
        ("rare", "nuages", "Mer de nuages"),
        ("rare", "abysses", "Abysses"),
        ("rare", "boum", "Boum"),
        ("rare", "sakura", "Cerisiers"),
        ("rare", "code", "Le code"),
        ("commun", "alpes", "Les Alpes"),
        ("commun", "canyon", "Canyon"),
        ("commun", "foret", "La forêt"),
        ("commun", "ile", "L’île"),
        ("commun", "pixel", "8 bits"),
        ("commun", "taverne", "La taverne"),
    )
]


class UnknownItemError(Exception):
    pass


class AlreadyOwnedError(Exception):
    pass


class PriceChangedError(Exception):
    pass


class TooExpensiveError(Exception):
    pass


def deal_of(day: date) -> str:
    """Le fond du jour : tous y passent sauf les communs, dans un ordre remélangé à chaque tour."""
    ids = [i.id for i in ITEMS if i.rarity != "commun"]
    turn, place = divmod(day.toordinal(), len(ids))
    random.Random(turn).shuffle(ids)
    return ids[place]


def on_sale(day: date, owned: set[str] = frozenset()) -> list[ShopItem]:
    deal = deal_of(day)
    return [
        i.model_copy(update={"owned": i.id in owned, **({"price": round(i.price * DEAL), "was": i.price} if i.id == deal else {})})
        for i in ITEMS
    ]


async def owned_by(session: AsyncSession, player_id) -> set[str]:
    return set(await session.scalars(select(PlayerItem.item_id).where(PlayerItem.player_id == player_id)))


async def shop_for(session: AsyncSession, player: Player) -> ShopRead:
    today = paris_date()
    return ShopRead(
        balance=await capsules.balance_of(session, player.id),
        items=on_sale(today, await owned_by(session, player.id)),
        deal=deal_of(today),
        until=datetime.combine(today + timedelta(days=1), time(), PARIS),
        rules=capsules.RULES,
        prizes=capsules.PRIZES,
        won=await capsules.prizes_of(session, player.id),
        games_today=await capsules.games_paid(session, player.id, today),
        games_full=capsules.FULL,
        games_paid=capsules.PAID,
    )


async def buy(session: AsyncSession, player: Player, item_id: str, price: int) -> ShopRead:
    item = next((i for i in on_sale(paris_date()) if i.id == item_id), None)
    if item is None:
        raise UnknownItemError
    # Un double appui ne doit ni payer deux fois, ni dépenser ce qu'on n'a plus.
    await session.execute(select(Player.id).where(Player.id == player.id).with_for_update())
    if item_id in await owned_by(session, player.id):
        raise AlreadyOwnedError
    if item.price != price:
        raise PriceChangedError
    if await capsules.balance_of(session, player.id) < price:
        raise TooExpensiveError
    session.add(PlayerItem(player_id=player.id, item_id=item_id, price=price))
    session.add(CapsuleMove(player_id=player.id, day=paris_date(), amount=-price, detail=[Gain(label=item.name, amount=-price).model_dump()]))
    await session.commit()
    return await shop_for(session, player)
