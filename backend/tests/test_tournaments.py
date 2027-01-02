"""Tournois score-attack (Hub v2). Les saisons sont dans test_seasons.py."""

import uuid
from datetime import datetime, timedelta, timezone

from app.core.db import async_session
from app.models import Tournament
from app.services.tournaments import run_tournament_jobs


async def _signup(client, name):
    resp = await client.post("/auth/signup", json={"name": name, "password": "hunter22"})
    assert resp.status_code == 201
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


async def _tournament(client, headers, league_id, hours_ago_start=1, hours_end=48):
    now = datetime.now(timezone.utc)
    resp = await client.post(
        "/tournaments",
        json={
            "league_id": league_id,
            "title": "Coupe de la Taverne — Sprint 51",
            "starts_at": (now - timedelta(hours=hours_ago_start)).isoformat(),
            "ends_at": (now + timedelta(hours=hours_end)).isoformat(),
        },
        headers=headers,
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def test_tournament_lifecycle_tickets_and_best(client):
    alice = await _signup(client, "Alice")
    league = (await client.post("/leagues", json={"name": "Bureau"}, headers=alice)).json()
    t = await _tournament(client, alice, league["id"])
    assert t["phase"] == "live"

    # Inscription + 3 tickets max, consommés au lancement de l'essai.
    await client.post(f"/tournaments/{t['id']}/enter", json={"name": "Alice"})
    for left in (2, 1, 0):
        resp = await client.post(f"/tournaments/{t['id']}/attempts", json={"name": "Alice"})
        assert resp.status_code == 200
        assert resp.json()["tickets_left"] == left
    assert (await client.post(f"/tournaments/{t['id']}/attempts", json={"name": "Alice"})).status_code == 409

    # Seul le meilleur essai compte (fewest_darts : plus petit = meilleur).
    await client.post(f"/tournaments/{t['id']}/attempts/submit", json={"name": "Alice", "value": 21})
    state = (await client.post(f"/tournaments/{t['id']}/attempts/submit", json={"name": "Alice", "value": 18})).json()
    entry = state["entries"][0]
    assert entry["best_value"] == 18
    # Un moins bon essai ne remplace pas.
    state = (await client.post(f"/tournaments/{t['id']}/attempts/submit", json={"name": "Alice", "value": 25})).json()
    assert state["entries"][0]["best_value"] == 18


async def test_tournament_tie_first_submitter_wins(client):
    alice = await _signup(client, "Alice")
    _bob = await _signup(client, "Bob")  # crée le joueur ; ajouté à la ligue par son nom
    league = (await client.post("/leagues", json={"name": "Bureau"}, headers=alice)).json()
    await client.post(
        f"/leagues/{league['id']}/members", json={"name": "Bob"}, headers=alice
    )
    t = await _tournament(client, alice, league["id"])

    for name in ("Alice", "Bob"):
        await client.post(f"/tournaments/{t['id']}/attempts", json={"name": name})
    await client.post(f"/tournaments/{t['id']}/attempts/submit", json={"name": "Bob", "value": 20})
    state = (await client.post(f"/tournaments/{t['id']}/attempts/submit", json={"name": "Alice", "value": 20})).json()
    ranks = {e["name"]: e["rank"] for e in state["entries"]}
    assert ranks["Bob"] == 1  # premier soumis à égalité stricte
    assert ranks["Alice"] == 2


async def test_tournament_creation_requires_league_admin(client):
    alice = await _signup(client, "Alice")
    bob = await _signup(client, "Bob")
    league = (await client.post("/leagues", json={"name": "Bureau"}, headers=alice)).json()
    await client.post("/leagues/join", json={"code": league["invite_code"]}, headers=bob)
    now = datetime.now(timezone.utc)
    resp = await client.post(
        "/tournaments",
        json={
            "league_id": league["id"],
            "title": "X",
            "starts_at": now.isoformat(),
            "ends_at": (now + timedelta(days=1)).isoformat(),
        },
        headers=bob,
    )
    assert resp.status_code == 403


async def _launch(client, headers, league_id, **challenge):
    now = datetime.now(timezone.utc)
    return await client.post(
        "/tournaments",
        json={
            "league_id": league_id, "title": "Défi", "starts_at": (now - timedelta(hours=1)).isoformat(),
            "ends_at": (now + timedelta(days=2)).isoformat(), **challenge,
        },
        headers=headers,
    )  # fmt: skip


async def test_challenge_keeps_its_rules_and_counts_in_its_own_unit(client):
    alice = await _signup(client, "Alice")
    league = (await client.post("/leagues", json={"name": "Bureau"}, headers=alice)).json()

    # Un challenge d'avant n'a pas de règles enregistrées : c'était un Sprint 51.
    old = await _tournament(client, alice, league["id"])
    assert (old["rules"]["kind"], old["rules"]["target"], old["unit"]) == ("fives", 51, "fléchettes")

    for rules, goal, unit in [
        ({"kind": "zero", "start": 301, "out": "double"}, "fewest_darts", "fléchettes"),
        ({"kind": "close", "targets": [20, 19, 25], "marks": 3}, "fewest_darts", "fléchettes"),
        ({"kind": "points", "turns": 10}, "max_points", "points"),
        ({"kind": "rounds", "targets": [20, "D", "T", 25], "miss": "halve"}, "max_points", "points"),
        ({"kind": "rounds", "targets": [7, 3, 19], "miss": "out"}, "max_points", "tours"),
    ]:
        rules["text"] = "La règle."
        resp = await _launch(client, alice, league["id"], mode="Custom", rules=rules)
        assert resp.status_code == 201, resp.text
        t = resp.json()
        assert (t["goal"], t["unit"]) == (goal, unit)
        assert rules.items() <= t["rules"].items()


async def test_impossible_challenges_are_refused(client):
    alice = await _signup(client, "Alice")
    league = (await client.post("/leagues", json={"name": "Bureau"}, headers=alice)).json()
    for rules in [
        {"kind": "close", "targets": [21]},  # pas sur la cible
        {"kind": "close", "targets": [20, 25], "ring": "T"},  # la bull n'a pas de triple
        {"kind": "close", "targets": []},
        {"kind": "close", "targets": ["D"]},
        {"kind": "zero", "start": 301},  # sans sortie
        {"kind": "rounds", "targets": [20]},  # raté, il se passe quoi ?
        {"kind": "rounds", "targets": [20], "miss": "minus"},  # on part de combien ?
        {"kind": "points", "turns": 0},
        {"kind": "roulette"},
        {"kind": "points", "turns": 3, "bonus": 5},
    ]:
        resp = await _launch(client, alice, league["id"], mode="Custom", rules={**rules, "text": "Non."})
        assert resp.status_code == 422, rules


async def test_only_members_play_a_challenge_and_see_it_at_the_table(client):
    alice, bob = await _signup(client, "Alice"), await _signup(client, "Bob")
    league = (await client.post("/leagues", json={"name": "Bureau"}, headers=alice)).json()
    rules = {"kind": "points", "turns": 5, "text": "Cinq tours, un maximum de points."}
    t = (await _launch(client, alice, league["id"], mode="Total", rules=rules)).json()

    assert (await client.post(f"/tournaments/{t['id']}/attempts", json={"name": "Bob"})).status_code == 403
    assert (await client.get("/tournaments/live", params={"player": "Bob"})).json() == []
    both = (await client.get("/tournaments/live", params={"player": ["Bob", "Alice"]})).json()
    assert [x["id"] for x in both] == [t["id"]]

    # Ici le plus grand gagne, et le meilleur essai reste.
    await client.post("/leagues/join", json={"code": league["invite_code"]}, headers=bob)
    for name, value in (("Alice", 90), ("Alice", 60), ("Bob", 120)):
        await client.post(f"/tournaments/{t['id']}/attempts", json={"name": name})
        state = (await client.post(f"/tournaments/{t['id']}/attempts/submit", json={"name": name, "value": value})).json()
    assert [(e["name"], e["best_value"]) for e in state["entries"]] == [("Bob", 120), ("Alice", 90)]


async def test_a_finished_challenge_pays_its_podium_once_a_week(client):
    people = {n: await _signup(client, n) for n in ("Alice", "Bob", "Carl")}
    league = (await client.post("/leagues", json={"name": "Bureau"}, headers=people["Alice"])).json()
    for name in ("Bob", "Carl"):
        await client.post(f"/leagues/{league['id']}/members", json={"name": name}, headers=people["Alice"])
    for _ in range(2):  # le second de la semaine ne paie plus
        t = await _tournament(client, people["Alice"], league["id"])
        for value, name in enumerate(people, 20):
            await client.post(f"/tournaments/{t['id']}/attempts", json={"name": name})
            await client.post(f"/tournaments/{t['id']}/attempts/submit", json={"name": name, "value": value})
        async with async_session() as session:
            (await session.get(Tournament, uuid.UUID(t["id"]))).ends_at = datetime.now(timezone.utc) - timedelta(minutes=1)
            await session.commit()
            await run_tournament_jobs(session)
            await run_tournament_jobs(session)
        assert [(await client.get("/shop", headers=h)).json()["balance"] for h in people.values()] == [60, 30, 15]
