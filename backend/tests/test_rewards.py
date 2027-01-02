"""Les récompenses de niveau."""

import re
from pathlib import Path

from app.services.achievements import LEVELS
from app.services.rewards import DECOR, REWARDS, TIERS, VICTORY

ROOT = Path(__file__).parents[2]


def test_every_level_opens_one_thing():
    assert [r.lv for r in REWARDS if r.lv] == [lvl["lv"] for lvl in LEVELS[1:]]


def test_every_rank_opens_its_decor():
    assert [r.tier for r in REWARDS if r.tier] == list(TIERS)


def test_the_apps_draw_every_reward():
    decors = (ROOT / "shared/ui/decors.js").read_text() + (ROOT / "shared/ui/shopDecors.js").read_text()
    effects = (ROOT / "shared/ui/winEffects.js").read_text()
    drawn = {DECOR: set(re.findall(r"^  (\w+): `$", decors, re.M)), VICTORY: set(re.findall(r"^  (\w+): \([^)]*\) =>", effects, re.M))}
    for kind, ids in drawn.items():
        assert ids == {r.id for r in REWARDS if r.kind == kind}


async def test_a_reward_is_worn_from_its_level_on(client):
    token = (await client.post("/auth/signup", json={"name": "Alice", "password": "hunter22"})).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    async def wear(**what):
        return await client.patch("/players/me", json=what, headers=headers)

    async def won():
        rewards = (await client.get("/rewards", params={"player": "Alice"})).json()["rewards"]
        return {r["id"] for r in rewards if r["open"]}

    assert not any(r["open"] for r in (await client.get("/rewards")).json()["rewards"])
    assert await won() == set()
    assert (await wear(decor="projecteurs")).status_code == 403
    assert (await wear(fighter="bull", decor=None)).status_code == 200  # tout le reste est libre

    for i in range(4):
        game = {"date": f"2027-01-0{i + 1}T20:00:00Z", "mode": "Cricket", "players": ["Alice", "Bob"], "scores": [50, 20], "winner": "Alice"}
        assert (await client.post("/games", json=game)).status_code == 201
    assert "projecteurs" in await won()
    assert not await won() & {"trame", "bronze"}  # quatre parties : pas encore classée
    assert (await client.get("/players/Alice/profile")).json()["level"]["gift"]

    assert (await wear(decor="projecteurs")).json()["decor"] == "projecteurs"
    assert (await wear(decor="trame")).status_code == 403
    assert (await wear(victory="inconnu")).status_code == 403
    assert (await wear(decor="confettis")).status_code == 403  # un effet n'est pas un décor
    alice = next(p for p in (await client.get("/players")).json() if p["name"] == "Alice")
    assert (alice["decor"], alice["victory"]) == ("projecteurs", None)

    # La cinquième partie la classe : son rang et tous ceux d'en dessous s'ouvrent, et restent.
    async def play(day, winner):
        game = {"date": f"2027-01-{day:02}T20:00:00Z", "mode": "Cricket", "players": ["Alice", "Bob"], "scores": [50, 20] if winner == "Alice" else [20, 50], "winner": winner}
        assert (await client.post("/games", json=game)).status_code == 201

    await play(5, "Alice")
    tier = (await client.get("/players/Alice/profile")).json()["rank"]["tier"]
    ranks = [r for r in (await client.get("/rewards", params={"player": "Alice"})).json()["rewards"] if r["tier"]]
    assert [r["open"] for r in ranks] == [TIERS.index(r["tier"]) <= TIERS.index(tier) for r in ranks]
    top = [r["id"] for r in ranks if r["open"]][-1]
    assert (await wear(decor=top)).json()["decor"] == top
    assert (await wear(decor="legende")).status_code == 403
    for day in range(6, 16):
        await play(day, "Bob")
    assert (await client.get("/players/Alice/profile")).json()["rank"]["tier"] != tier
    assert top in await won()
