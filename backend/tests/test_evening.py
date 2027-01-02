"""Le bilan d'une soirée."""

from test_brackets import _league


async def _play(client, day, **game):
    base = {"mode": "301", "variant": "Double Out", "duration": 600, "players": ["Alice", "Bob"], "scores": [301, 200], "winner": "Alice"}
    resp = await client.post("/games", json={**base, "date": f"{day}:00Z", **game})
    assert resp.status_code == 201, resp.text


async def test_the_evening_tells_its_star_its_comeback_and_its_slap(client):
    league, _ = await _league(client, ["Alice", "Bob", "Cleo"])
    url = f"/leagues/{league}/evening"
    assert (await client.get(url)).json() is None

    await _play(client, "2026-12-30T19:00")
    await _play(client, "2027-01-01T20:00", extra={"turns": [[0, 20, 0], [1, 20, 140], [0, 120, 140], [1, 120, 200], [0, 301, 200]]})
    await _play(client, "2027-01-01T21:00", winner="Bob", scores=[100, 301])
    await _play(client, "2027-01-02T01:30", mode="Killer", variant=None, is_casual=True, players=["Bob", "Alice", "Cleo"], scores=[0, 2, 0])
    await _play(client, "2027-01-01T22:00", players=["Alice"], scores=[301], winner=None)  # seule : ne compte pas
    await _play(client, "2027-01-01T22:30", players=["Alice", "Inconnu"], winner="Alice")  # pas de la ligue

    night = (await client.get(url, params={"day": "2027-01-01"})).json()
    # Bob, moins bien classé, prend plus à Alice qu’il ne lui a donné.
    assert (night["title"], night["games"], night["players"], night["star"]) == ("Soirée du vendredi 1er janvier", 3, 3, "Bob")
    assert (night["previous"], night["next"], night["seconds"]) == ("2026-12-30", None, 1800)
    card = await client.get(f"{url}/2027-01-01.jpg")
    assert card.status_code == 200 and card.headers["content-type"] == "image/jpeg"
    assert (await client.get(f"{url}/2026-12-31.jpg")).status_code == 404


async def test_a_comeback_is_measured_on_the_winner_turns(client):
    from app.core.db import async_session
    from app.services import evening, leagues

    league, _ = await _league(client, ["Alice", "Bob"])
    await _play(client, "2027-01-01T12:00", extra={"turns": [[0, 20, 0], [1, 20, 180], [0, 80, 180], [1, 80, 200], [0, 301, 200]]})
    async with async_session() as session:
        read, data = await evening.read(session, await leagues.get_league(session, league))
    assert read.title.startswith("Journée")
    assert data["comeback"][1:] == ("100 points", "Alice, contre Bob (301)")
    assert data["slap"][2] == "Bob, contre Alice"
