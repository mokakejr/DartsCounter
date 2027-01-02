import io

from PIL import Image

from tests.test_leagues import _create_league, _signup


async def _play(client, day, winner, *losers, mode="Cricket", **extra):
    resp = await client.post("/games", json={
        "date": f"2026-01-{day:02d}T10:00:00Z", "mode": mode, "duration": 600,
        "players": [winner, *losers], "scores": [20, *([10] * len(losers))], "winner": winner, **extra,
    })
    assert resp.status_code < 300


async def test_overview_streaks_form_and_placement(client):
    for day in range(1, 5):
        await _play(client, day, "Alice", "Bob")
    await _play(client, 5, "Bob", "Alice")
    await _play(client, 6, "Bob", "Alice")
    await _play(client, 7, "Bob", "Cyd")

    data = (await client.get("/stats/overview")).json()
    by = {p["name"]: p for p in data["players"]}
    assert (by["Alice"]["win_streak"], by["Alice"]["best_win_streak"]) == (0, 4)
    assert (by["Bob"]["win_streak"], by["Bob"]["best_win_streak"]) == (3, 3)
    assert by["Alice"]["form"] == [True, True, True, False, False]
    assert by["Alice"]["placed"] and not by["Cyd"]["placed"]  # 5 parties pour être classé
    assert data["players"][-1]["name"] == "Cyd"
    assert by["Alice"]["record"] > by["Alice"]["elo"]


async def test_overview_ignores_casual_games_in_streaks_but_lists_them(client):
    await _play(client, 1, "Alice", "Bob")
    await _play(client, 2, "Bob", "Alice", is_casual=True)

    data = (await client.get("/stats/overview")).json()
    by = {p["name"]: p for p in data["players"]}
    assert by["Alice"]["win_streak"] == 1
    await _play(client, 3, "Alice", mode="Challenge", variant="Gros total", is_casual=True)  # un essai : pas une partie de la ligue
    casual, ranked = (await client.get("/stats/overview")).json()["recent"]
    assert casual["is_casual"] and casual["gain"] is None
    assert ranked["winner"] == "Alice" and ranked["gain"] > 0


async def test_overview_curves_carry_everyone_forward(client):
    for day in range(1, 6):
        await _play(client, day, "Alice", "Bob")
    await _play(client, 6, "Cyd", "Bob")

    curves = {c["name"]: c["points"] for c in (await client.get("/stats/overview")).json()["curves"]}
    assert set(curves) == {"Alice", "Bob"}  # Cyd n'est pas classé
    assert len(curves["Alice"]) == len(curves["Bob"]) == 6
    assert curves["Alice"][-1] == curves["Alice"][-2]  # absente de la dernière partie


async def test_overview_duel_is_the_closest_one(client):
    for day, winner, loser in [(1, "Alice", "Bob"), (2, "Bob", "Alice"), (3, "Alice", "Bob"),
                               (4, "Alice", "Cyd"), (5, "Alice", "Cyd"), (6, "Alice", "Cyd"), (7, "Cyd", "Alice")]:
        await _play(client, day, winner, loser)
    duel = (await client.get("/stats/overview")).json()["duel"]
    assert {duel["a"], duel["b"]} == {"Alice", "Bob"}
    assert sorted([duel["a_wins"], duel["b_wins"]]) == [1, 2]


async def test_overview_scoped_to_league_and_mode(client):
    alice = await _signup(client, "Alice")
    await _play(client, 1, "Alice", "Bob")
    await _play(client, 2, "Bob", "Cyd")
    await _play(client, 3, "Alice", "Bob", mode="ShanghaiBull")
    await _play(client, 4, "Alice", "Cyd", mode="Mexicain")
    league = await _create_league(client, alice)
    params, members = {"league_id": league["id"]}, f"/leagues/{league['id']}/members"

    data = (await client.get("/stats/overview", params=params)).json()
    assert [p["name"] for p in data["players"]] == ["Alice"]
    assert data["games_total"] == 0  # Bob et Cyd sont de l'extérieur

    await client.post(members, json={"name": "Bob"}, headers=alice)
    data = (await client.get("/stats/overview", params=params)).json()
    assert [g["players"] for g in data["recent"]] == [["Alice", "Bob"]] * 2
    assert {m["mode"] for m in data["modes"]} == {"Cricket", "Shanghai"}

    bob = next(p for p in data["players"] if p["name"] == "Bob")
    await client.delete(f"{members}/{bob['id']}", headers=alice)
    assert (await client.get("/stats/overview", params=params)).json()["games_total"] == 0
    data = (await client.get("/stats/overview", params={"mode": "Shanghai"})).json()
    assert [g["mode"] for g in data["recent"]] == ["ShanghaiBull"]


async def test_overview_several_leagues_together(client):
    alice, bob = await _signup(client, "Alice"), await _signup(client, "Bob")
    ids = [(await _create_league(client, h, name=n))["id"] for h, n in ((alice, "A"), (bob, "B"))]
    await _play(client, 1, "Alice", "Bob")
    await _play(client, 2, "Alice", "Bob", "Cyd")
    data = (await client.get("/stats/overview", params={"league_id": ids})).json()
    assert {p["name"] for p in data["players"]} == {"Alice", "Bob"}
    assert data["modes"] == []  # chacun dans la sienne : ce n'est la partie d'aucune des deux


async def test_latest_trophies_are_dated_by_their_game(client):
    for day in range(1, 4):
        await _play(client, day, "Alice", "Bob")
    await _play(client, 4, "Bob", "Alice")
    rows = (await client.get("/stats/achievements/latest")).json()
    assert 0 < len(rows) <= 4
    assert rows[0]["date"].startswith("2026-01-04")
    first_blood = [r for r in rows if r["id"] == "first_blood" and r["player"] == "Bob"]
    assert first_blood and first_blood[0]["date"].startswith("2026-01-04")


async def test_overview_empty(client):
    data = (await client.get("/stats/overview")).json()
    assert data["players"] == data["recent"] == data["curves"] == []
    assert data["duel"] is None


async def test_profile(client):
    for day in range(1, 5):
        await _play(client, day, "Alice", "Bob")
    await _play(client, 5, "Bob", "Alice", "Cyd", mode="Shanghai")
    await _play(client, 5, "Alice", mode="Bob27", is_casual=True)

    p = (await client.get("/players/Alice/profile")).json()
    assert (p["games"], p["wins"], p["games_total"], p["seconds"]) == (5, 4, 6, 3600)
    assert (p["position"], p["win_streak"], p["best_win_streak"]) == (1, 0, 4)
    assert {m["mode"]: (m["games"], m["wins"]) for m in p["modes"]} == {"Cricket": (4, 4), "Shanghai": (1, 0)}
    assert (p["duels"][0]["b"], p["duels"][0]["a_wins"], p["duels"][0]["b_wins"]) == ("Bob", 4, 1)
    assert p["calendar"]["2026-01-05"] == 2
    assert p["curve"][-1] == p["elo"] < p["record"]
    assert (await client.get("/players/Personne/profile")).status_code == 404


async def test_profile_by_month(client):
    async def play(when, winner, loser, mode="Cricket"):
        await client.post("/games", json={
            "date": when, "mode": mode, "duration": 600, "players": [winner, loser], "scores": [20, 10], "winner": winner,
        })

    await play("2026-01-10T10:00:00Z", "Bob", "Alice")
    await play("2026-01-11T10:00:00Z", "Alice", "Bob")
    # Le 31 janvier à 23 h 30 UTC, on est déjà en février à Paris.
    await play("2026-01-31T23:30:00Z", "Alice", "Bob")
    await play("2026-02-03T10:00:00Z", "Alice", "Cyd", mode="Shanghai")

    ever = (await client.get("/players/Alice/profile")).json()
    assert (ever["months"], ever["month"], ever["games"], ever["wins"]) == (["2026-02", "2026-01"], None, 4, 3)

    january = (await client.get("/players/Alice/profile", params={"month": "2026-01"})).json()
    assert (january["games"], january["wins"], january["seconds"], january["best_win_streak"]) == (2, 1, 1200, 1)
    assert [m["mode"] for m in january["modes"]] == ["Cricket"]
    assert [d["b"] for d in january["duels"]] == ["Bob"]
    assert len(january["curve"]) == 2 and january["modes"][0]["elo"] is not None
    # Ce qui dit où il en est aujourd'hui ne change pas avec le mois choisi.
    for key in ("elo", "position", "win_streak", "calendar", "level", "months"):
        assert january[key] == ever[key]

    # Un mois sans partie : on montre tout.
    assert (await client.get("/players/Alice/profile", params={"month": "2025-05"})).json()["month"] is None
    assert (await client.get("/players/Alice/profile", params={"month": "mai"})).status_code == 422


async def test_rank_progress():
    from app.services.elo import EloConfig
    from app.services.overview import rank_progress

    config = EloConfig()
    third = config.rank_tier_value / 3
    r = rank_progress(round(config.bronze_ceiling + third * 1.25), config)
    assert (r.division, r.next_division, r.part) == (2, 3, 0.25)
    assert r.remaining == round(third * 0.75)
    top = rank_progress(10**6, config)
    assert (top.tier, top.part, top.remaining) == ("Grand Champion", 1, None)


async def test_fighter_in_its_own_colors(client):
    """Les couleurs voyagent dans le code du perso ; le serveur dessine l'image."""
    headers = await _signup(client, "Zoé")
    red = "knight.11~FF0000-----"  # l'armure en rouge, le reste comme avant
    assert (await client.patch("/players/me", json={"fighter": red}, headers=headers)).json()["fighter"] == red
    for wrong in ("knight.11~FF0000", "knight.11~red-----", "knight.11~ff0000-----", "knight.11~FF0000-----/../x"):
        assert (await client.patch("/players/me", json={"fighter": wrong}, headers=headers)).status_code == 422

    def pixel(data):
        return Image.open(io.BytesIO(data)).convert("RGB").getpixel((400, 250))  # le casque

    res = await client.get(f"/fighters/{red}.webp")
    assert res.status_code == 200 and res.headers["content-type"] == "image/webp"
    r, g, b = pixel(res.content)
    assert r > 90 and g < 60 and b < 60
    assert (await client.get(f"/fighters/{red}@duel.webp")).status_code == 200
    for wrong in ("knight.11", "knight.11~FF0000", "nobody.11~FF0000-----", f"{red}@side"):
        assert (await client.get(f"/fighters/{wrong}.webp")).status_code == 404


async def test_fighters_are_distinct_then_chosen(client):
    headers = await _signup(client, "Alice")
    await _play(client, 1, "Alice", "Bob", "Cyd")
    fighters = {p["name"]: p["fighter"] for p in (await client.get("/players")).json()}
    assert len(set(fighters.values())) == 3

    assert (await client.patch("/players/me", json={"fighter": "mage"}, headers=headers)).json()["fighter"] == "mage"
    assert (await client.patch("/players/me", json={"fighter": "rogue-hooded.23"}, headers=headers)).json()["fighter"] == "rogue-hooded.23"
    await _play(client, 2, "Dan", "Eve")  # avec un look, c’est le même perso : les nouveaux en ont un autre
    fighters = [p["fighter"].split(".")[0] for p in (await client.get("/players")).json()]
    assert len(set(fighters)) == 5
    for wrong in ("pikachu", "rogue.", "rogue.5", "rogue.15", "rogue.111", ".11", None):
        assert (await client.patch("/players/me", json={"fighter": wrong}, headers=headers)).status_code == 422


async def test_overview_and_profile_give_the_trophy_level(client):
    await _signup(client, "Dan")
    for day in range(1, 4):
        await _play(client, day, "Alice", "Bob")

    by = {p["name"]: p["level"] for p in (await client.get("/stats/overview")).json()["players"]}
    # 3 parties, 3 victoires, puis 2 et 3 d'affilée : 30 + 60 + 10 + 15
    assert by["Alice"] == {"lv": 2, "name": "Touriste du Comptoir", "xp": 115, "next_xp": 250, "pct": 10, "gift": "l’effet Confettis"}
    assert by["Bob"]["xp"] == 30
    assert (await client.get("/players/Alice/profile")).json()["level"] == by["Alice"]
    assert (await client.get("/players/Dan/profile")).json()["level"]["lv"] == 1  # jamais joué


async def test_league_page_only_counts_the_season(client):
    """Victoires, forme, record et duel : ceux du mois, entre membres. Le total est sur le profil."""
    from datetime import date

    from app.core.db import async_session
    from app.models import Season

    alice = await _signup(client, "Alice")
    league = await _create_league(client, alice)
    params, members = {"league_id": league["id"]}, f"/leagues/{league['id']}/members"
    await _signup(client, "Bob")
    await client.post(members, json={"name": "Bob"}, headers=alice)

    async def play(month, day, winner, *losers):
        await _play(client, 1, winner, *losers, date=f"2026-{month:02d}-{day:02d}T10:00:00Z")

    for day in range(1, 7):
        await play(2, day, "Alice", "Bob")
    async with async_session() as session:  # ouverte trop tôt : elle ne compte que son mois
        session.add(Season(name="Mars 2026", start_date=date(2026, 2, 1), end_date=date(2026, 3, 31), is_active=True))
        await session.commit()
    for day, winner in enumerate(("Bob", "Bob", "Alice", "Bob"), start=1):
        await play(3, day, winner, *{"Alice", "Bob"} - {winner})
    await play(3, 5, "Alice", "Zoé")  # quelqu'un de l'extérieur

    data = (await client.get("/stats/overview", params=params)).json()
    by = {p["name"]: p for p in data["players"]}
    assert (by["Alice"]["games"], by["Alice"]["wins"], by["Alice"]["form"]) == (4, 1, [False, False, True, False])
    assert (by["Bob"]["games"], by["Bob"]["wins"], by["Bob"]["win_rate"]) == (4, 3, 0.75)
    assert sorted([data["duel"]["a_wins"], data["duel"]["b_wins"]]) == [1, 3]
    together = (await client.get("/stats/overview", params={"league_id": [league["id"]] * 2})).json()
    assert {p["name"]: p["games"] for p in together["players"]} == {"Alice": 4, "Bob": 4}

    profile = (await client.get("/players/Alice/profile", params=params)).json()
    assert (profile["games"], profile["wins"], profile["season_games"]) == (10, 7, 4)
