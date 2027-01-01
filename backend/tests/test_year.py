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


async def _game(client, when, players, scores, winner, mode="Cricket", duration=600, **more):
    resp = await client.post("/games", json={
        "date": when, "mode": mode, "duration": duration, "players": players, "scores": scores, "winner": winner, **more,
    })
    assert resp.status_code < 300


async def _year_of(client, name):
    return (await client.get(f"/players/{name}/year/2026")).json()


async def test_year_places_come_from_the_scores(client):
    trio = ["Alice", "Bob", "Cyd"]
    await _game(client, "2026-03-05T08:30:00Z", trio, [90, 50, 70], "Alice")
    await _game(client, "2026-03-05T09:00:00Z", trio, [90, 70, 50], "Alice")
    await _game(client, "2026-07-06T20:00:00Z", trio, [90, 70, 50], "Alice")  # 22 h à Paris, l'été
    bob, cyd = await _year_of(client, "Bob"), await _year_of(client, "Cyd")
    assert (bob["places"], bob["last"]) == ([0, 2, 1], 1)
    assert (cyd["places"], cyd["last"]) == ([0, 1, 2], 2)
    assert bob["expected"] == 1.0
    assert [h for h, n in enumerate(bob["rhythm"]["hours"]) if n] == [9, 10, 22]
    assert (bob["rhythm"]["weekday"], bob["rhythm"]["weekday_games"]) == (3, 2)


async def test_year_records_and_darts(client):
    duo = ["Alice", "Bob"]
    await _game(client, "2026-02-01T10:00:00Z", duo, [90, 88], "Alice", duration=1800)
    await _game(client, "2026-02-02T10:00:00Z", duo, [90, 20], "Alice", duration=20)  # saisie après coup
    await _game(client, "2026-02-03T10:00:00Z", duo, [501, 300], "Alice", mode="501", duration=400,
                extra={"darts": {"Alice": 21, "Bob": 18}, "averages": {"Alice": 71.6, "Bob": 50}, "checkout": 96})
    y = await _year_of(client, "Alice")
    records = {r["kind"]: (r["value"], r["rival"]) for r in y["records"]}
    assert records == {
        "longest": (1800, None), "fastest": (400, None), "tightest": (2, "Bob"), "average": (71.6, None), "checkout": (96, None),
    }
    assert y["darts"] == 21
    bob = {r["kind"]: r["value"] for r in (await _year_of(client, "Bob"))["records"]}
    assert bob == {"longest": 1800, "average": 50}  # la sortie est celle du vainqueur


async def test_year_exploit_victim_standings_and_style(client):
    for day in range(1, 8):
        await _play(client, day, "Alice", "Bob", "Cyd")
    await _play(client, 9, "Bob", "Alice", "Cyd")
    bob, alice = await _year_of(client, "Bob"), await _year_of(client, "Alice")
    assert bob["exploit"]["name"] == "Alice" and bob["exploit"]["gap"] > 0 and bob["exploit"]["gain"] > 0
    assert alice["exploit"] is None or alice["exploit"]["gap"] > 0
    assert alice["victim"] == {"name": "Bob", "wins": 7, "games": 8} or alice["victim"]["name"] == "Cyd"
    ranks = {s["kind"]: s["rank"] for s in alice["standings"]}
    assert ranks["wins"] == ranks["rate"] == ranks["streak"] == ranks["peak"] == 1 and alice["rivals"] == 3
    assert alice["style"]["key"] == "boss" and alice["style"]["rank"] == 1

    card = await client.get("/players/Alice/year/2026.jpg")
    assert b"PATRON" in card.content


async def test_year_says_nothing_when_there_is_too_little(client):
    await _play(client, 2, "Alice", "Bob")
    y = await _year_of(client, "Alice")
    assert y["style"] is None and y["standings"] == [] and y["best_game"] is None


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
