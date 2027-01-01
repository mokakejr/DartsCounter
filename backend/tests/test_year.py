from app.services.year import outline
from tests.test_overview import _play


async def test_year_tells_the_story(client):
    for day in (2, 3, 4):
        await _play(client, day, "Alice", "Bob")
    await _play(client, 5, "Bob", "Alice")
    await _play(client, 6, "Bob", "Alice", mode="Mexicain")
    await _play(client, 7, "Alice", "Bob", "Cyd")
    await _play(client, 7, "Cyd", "Alice", is_casual=True)  # amicale : jouée, mais pas classée
    await client.post("/games", json={  # 23 h 30 le 31 à Londres : déjà 2027 à Paris
        "date": "2026-12-31T23:30:00Z", "mode": "Cricket", "duration": 60,
        "players": ["Alice", "Bob"], "scores": [1, 0], "winner": "Alice",
    })

    y = (await client.get("/players/Alice/year/2026")).json()
    assert (y["games"], y["counted"], y["wins"], y["seconds"]) == (7, 6, 4, 4200)
    assert y["busiest"] == {"date": "2026-01-07", "games": 2}
    assert y["best_month"] == "2026-01"
    assert y["favourite"] == {"mode": "Cricket", "games": 6, "wins": 4}
    assert y["nemesis"] == {"name": "Bob", "losses": 2, "revenge": 4}
    assert y["streak"] == {"wins": 3, "start": "2026-01-02", "end": "2026-01-04", "ended_by": "Bob"}
    assert y["peak"]["elo"] == max(y["curve"]) and y["peak"]["last"] == y["curve"][-1]
    assert (await client.get("/players/Alice/year/2027")).json()["games"] == 1

    card = await client.get("/players/Alice/year/2026.jpg")
    assert card.headers["content-type"] == "image/jpeg" and b"2026" in card.content


async def test_year_without_games(client):
    await _play(client, 2, "Alice", "Bob")
    y = (await client.get("/players/Bob/year/2026")).json()
    assert y["nemesis"] is None and y["streak"] is None and y["best_month"] is None
    assert (await client.get("/players/Alice/year/2020")).json()["games"] == 0
    assert (await client.get("/players/Alice/year/2020.jpg")).status_code == 404
    assert (await client.get("/players/Personne/year/2026")).status_code == 404


def test_outline_keeps_the_summit_and_the_end():
    points = [*range(100), 500, *range(100, 0, -1)]
    kept = outline(points)
    assert len(kept) <= 25 and max(kept) == 500 and kept[-1] == 1
