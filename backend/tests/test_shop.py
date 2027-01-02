"""Les capsules et la boutique."""

import asyncio
from datetime import date, timedelta

import pytest

from app.core.db import async_session
from app.models import CapsuleMove, Player
from app.scripts.simulate_capsules import replay
from app.services.capsules import FULL, PAID, gains
from app.services.progression import paris_date
from app.services.shop import DEAL, ITEMS, deal_of
from sqlalchemy import select


@pytest.fixture
async def people(client):
    """Alice et Bob ont un compte."""
    return {
        name: {"Authorization": f"Bearer {(await client.post('/auth/signup', json={'name': name, 'password': 'hunter22'})).json()['access_token']}"}
        for name in ("Alice", "Bob")
    }


async def play(client, day=1, players=("Alice", "Bob"), winner="Alice", duration=600, **more):
    game = {
        "date": f"2027-01-{day:02}T20:00:00Z", "mode": "Cricket", "players": list(players), "duration": duration,
        "scores": [50 if p == winner else 20 for p in players], "winner": winner, **more,
    }  # fmt: skip
    answer = await client.post("/games", json=game)
    assert answer.status_code == 201
    return answer.json()


async def give(name, amount):
    async with async_session() as session:
        player = await session.scalar(select(Player).where(Player.name == name))
        session.add(CapsuleMove(player_id=player.id, day=paris_date(), amount=amount, detail=[]))
        await session.commit()


def total(game, name):
    return sum(g["amount"] for g in game["capsules"].get(name, []))


def test_playing_on_and_on_pays_less_then_nothing():
    day = [sum(g.amount for g in gains(won=True, stronger=False, fresh=False, today=n)) for n in range(PAID + 1)]
    assert day == [30] + [20] * (FULL - 1) + [10] * (PAID - FULL) + [0]


def test_every_fine_item_has_its_day():
    fine = {i.id for i in ITEMS if i.rarity != "commun"}
    start = date(2027, 1, 1)
    start -= timedelta(days=start.toordinal() % len(fine))
    assert {deal_of(start + timedelta(days=d)) for d in range(len(fine))} == fine


def test_the_simulation_follows_the_same_rules():
    games = [{"date": f"2027-01-01T{h}:00:00+00:00", "mode": "Cricket", "players": ["A", "B"], "winner": "A", "duration": 600} for h in (10, 11)]
    found = replay(games)
    assert (found["A"]["total"], found["B"]["total"]) == (35 + 20, 25 + 10)


async def test_a_game_pays_everyone_once(client, people):
    game = await play(client, id="00000000-0000-0000-0000-000000000001")
    assert (total(game, "Alice"), total(game, "Bob")) == (35, 25)
    again = await play(client, id="00000000-0000-0000-0000-000000000001")
    assert again["capsules"] == game["capsules"]
    assert (await client.get("/shop", headers=people["Alice"])).json()["balance"] == 35

    # Bob est maintenant moins bien classé : sa victoire vaut plus. Ils se sont vus hier.
    game = await play(client, day=2, winner="Bob")
    assert (total(game, "Alice"), total(game, "Bob")) == (20, 35)
    # Une semaine plus tard, ils se retrouvent.
    assert total(await play(client, day=12, winner=None), "Alice") == 25


async def test_what_earns_nothing(client, people):
    assert (await play(client, duration=20))["capsules"] == {}
    assert (await play(client, players=["Alice"]))["capsules"] == {}
    assert (await play(client, players=["Alice", "Inventé"]))["capsules"] == {}
    # Un invité parmi de vrais comptes : tout le monde gagne.
    assert set((await play(client, players=["Alice", "Bob", "Invité"]))["capsules"]) == {"Alice", "Bob", "Invité"}


async def test_partners_win_together_and_are_not_rivals(client, people):
    teams = [["Alice", "Bob"], ["Cleo", "Dan"]]
    game = await play(client, players=["Alice", "Cleo", "Bob", "Dan"], extra={"teams": teams})
    assert [total(game, n) for n in ("Alice", "Bob", "Cleo")] == [35, 35, 25]
    assert total(await play(client, day=2), "Bob") == 20  # ils se sont croisés hier


async def test_a_deleted_game_takes_its_capsules_back(client, people):
    from app.services.admin import delete_game

    game = await play(client)
    async with async_session() as session:
        await delete_game(session, game["id"])
    assert (await client.get("/shop", headers=people["Alice"])).json()["balance"] == 0


async def test_buying_and_wearing(client, people):
    alice = people["Alice"]
    assert (await client.get("/shop")).status_code == 401
    shop = (await client.get("/shop", headers=alice)).json()
    assert len(shop["items"]) == len(ITEMS) and not any(i["owned"] for i in shop["items"])
    deal = next(i for i in shop["items"] if i["id"] == shop["deal"])
    assert deal["price"] == round(deal["was"] * DEAL)

    item = next(i for i in shop["items"] if i["rarity"] == "commun")

    async def buy(price=item["price"], id_=item["id"]):
        return await client.post(f"/shop/{id_}/buy", json={"price": price}, headers=alice)

    async def wear():
        return (await client.patch("/players/me", json={"decor": item["id"]}, headers=alice)).status_code

    assert (await buy()).status_code == 402
    assert await wear() == 403
    await give("Alice", item["price"] * 3)
    assert (await buy(id_="rien")).status_code == 404
    assert (await buy(price=1)).status_code == 409

    # Deux appuis d'un coup : un seul achat.
    answers = await asyncio.gather(buy(), buy())
    assert sorted(a.status_code for a in answers) == [200, 409]
    shop = (await client.get("/shop", headers=alice)).json()
    assert shop["balance"] == item["price"] * 2
    assert [i["id"] for i in shop["items"] if i["owned"]] == [item["id"]]
    assert await wear() == 200
    assert not any(i["owned"] for i in (await client.get("/shop", headers=people["Bob"])).json()["items"])


async def test_merging_players_keeps_capsules_and_items(client, people):
    from app.models import PlayerItem
    from app.scripts.merge_players import merge_players

    await play(client)
    await give("Bob", 500)
    async with async_session() as session:
        for name, items in {"Alice": ["pixel"], "Bob": ["pixel", "alpes"]}.items():
            player = await session.scalar(select(Player).where(Player.name == name))
            session.add_all(PlayerItem(player_id=player.id, item_id=i, price=1) for i in items)
        await session.commit()
    async with async_session() as session:
        session.add(Player(name="Vieux Bob"))
        await session.commit()
    await merge_players("Vieux Bob", "Bob", dry_run=False)
    async with async_session() as session:
        old = await session.scalar(select(Player).where(Player.name == "Vieux Bob"))
        assert set(await session.scalars(select(PlayerItem.item_id).where(PlayerItem.player_id == old.id))) == {"pixel", "alpes"}
        assert sum(await session.scalars(select(CapsuleMove.amount).where(CapsuleMove.player_id == old.id))) == 500 + 25
