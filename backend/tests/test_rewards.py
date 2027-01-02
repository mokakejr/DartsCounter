"""Les récompenses de niveau."""

import re
from pathlib import Path

from app.services.achievements import LEVELS
from app.services.rewards import DECOR, LEVEL_OF, REWARDS, VICTORY

ROOT = Path(__file__).parents[2]


def test_every_level_opens_one_thing():
    assert [r.lv for r in REWARDS] == [lvl["lv"] for lvl in LEVELS[1:]]


def test_the_apps_draw_every_reward():
    decors = (ROOT / "shared/ui/decors.js").read_text()
    effects = (ROOT / "shared/ui/winEffects.js").read_text()
    drawn = {DECOR: set(re.findall(r"^  (\w+): \(\) =>", decors, re.M)), VICTORY: set(re.findall(r"^  (\w+): \([^)]*\) =>", effects, re.M))}
    for kind, ids in drawn.items():
        assert ids == {id_ for k, id_ in LEVEL_OF if k == kind}


async def test_a_reward_is_worn_from_its_level_on(client):
    token = (await client.post("/auth/signup", json={"name": "Alice", "password": "hunter22"})).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    async def wear(**what):
        return await client.patch("/players/me", json=what, headers=headers)

    assert (await client.get("/rewards")).json()["level"] is None
    assert (await client.get("/rewards", params={"player": "Alice"})).json()["level"] == 1
    assert (await wear(decor="rayons")).status_code == 403
    assert (await wear(fighter="bull", decor=None)).status_code == 200  # tout le reste est libre

    for i in range(4):
        game = {"date": f"2027-01-0{i + 1}T20:00:00Z", "mode": "Cricket", "players": ["Alice", "Bob"], "scores": [50, 20], "winner": "Alice"}
        assert (await client.post("/games", json=game)).status_code == 201
    level = (await client.get("/rewards", params={"player": "Alice"})).json()["level"]
    assert 2 <= level < 9
    assert (await client.get("/players/Alice/profile")).json()["level"]["gift"]

    assert (await wear(decor="rayons")).json()["decor"] == "rayons"
    assert (await wear(decor="damier")).status_code == 403
    assert (await wear(victory="inconnu")).status_code == 403
    assert (await wear(decor="confettis")).status_code == 403  # un effet n'est pas un décor
    alice = next(p for p in (await client.get("/players")).json() if p["name"] == "Alice")
    assert (alice["decor"], alice["victory"]) == ("rayons", None)
