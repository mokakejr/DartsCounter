import uuid

from app.core.db import async_session
from app.models.elo_config import ScoreDirection
from app.services import live
from app.services.year import FINISHES, outline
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


async def test_year_turn_by_turn(client):
    duo = ["Alice", "Bob"]
    turns = [[0, 20, 0], [1, 20, 180], [0, 60, 180], [1, 60, 240], [0, 240, 240], [1, 240, 250], [0, 261, 250], [1, 261, 250], [0, 301, 250]]
    await _game(client, "2026-04-01T10:00:00Z", duo, [301, 250], "Alice", mode="301", variant="Double Out", extra={"turns": turns})
    shown = (await client.get("/games")).json()[0]
    assert shown["extra"] == {}  # le tour par tour n'alourdit pas les listes

    y = await _year_of(client, "Alice")
    back = y["comeback"]
    assert (back["gap"], back["rival"], back["mode"]) == (120, "Bob", "301")
    assert back["curve"] == [0, 20, -120, 0, 11, 51]  # après chacun de ses tours à elle
    assert {r["kind"]: r["value"] for r in y["records"]}["turn"] == 180
    assert y["clutch"] is None  # deux occasions : trop peu pour en parler
    assert (await _year_of(client, "Bob"))["comeback"] is None


async def test_year_comeback_when_the_lowest_score_wins(client):
    async with async_session() as session:
        session.add(ScoreDirection(mode="Cricket", variant="CutThroat", lower_is_better=True))
        await session.commit()
    cut = {"mode": "Cricket", "variant": "CutThroat"}
    await _game(client, "2026-04-02T10:00:00Z", ["Alice", "Bob"], [60, 80], "Alice", **cut, extra={"turns": [[0, 0, 0], [1, 60, 0], [0, 60, 80]]})
    assert (await _year_of(client, "Alice"))["comeback"] is None  # devant après chacun de ses tours
    await _game(client, "2026-04-03T10:00:00Z", ["Alice", "Bob"], [60, 80], "Alice", **cut,
                extra={"turns": [[0, 0, 0], [1, 60, 0], [0, 60, 20], [0, 60, 80]]})
    assert (await _year_of(client, "Alice"))["comeback"]["gap"] == 40


def test_finishes_follow_the_way_out():
    double, straight = FINISHES[True], FINISHES[False]
    assert 170 in double and not double & {1, 159, 162, 163, 165, 166, 168, 169, 180}
    assert {1, 180} <= straight and 179 not in straight


async def test_year_clutch(client):
    turns = [[0, 281], *[[0, 281]] * 5, [0, 301]]
    await _game(client, "2026-04-01T10:00:00Z", ["Alice"], [301], "Alice", mode="301", variant="Double Out", extra={"turns": turns})
    assert (await _year_of(client, "Alice"))["clutch"] == {"chances": 6, "hits": 1}


async def _crowd(client, day, fans, bets, players=("Alice", "Bob")):
    game_id = str(uuid.uuid4())
    await _game(client, f"2026-05-{day:02d}T10:00:00Z", list(players), [20, 10], players[0], id=game_id)
    match = live.create_match("Cricket", list(players))
    for name, side, messages in fans:
        live.seat_fan(match, name).update(side=side, messages=messages)
    report = {"live_match_id": match.id, "bets": [{"name": n, "won": w, "lost": lost, "jetons": 20 * w - 5 * lost} for n, w, lost in bets]}
    return game_id, match, report, await client.post(f"/games/{game_id}/crowd", json=report)


async def test_year_crowd_and_bets(client):
    await _play(client, 20, "Cyd", "Dan")
    fans = [("Cyd", "Alice", 4), ("Dan", "Bob", 1), ("Bob", "Alice", 9)]
    for day in (1, 2):
        if day == 2:  # le même, qui tape son nom autrement
            fans[0] = ("cyd ", "Alice", 4)
        game_id, _, report, resp = await _crowd(client, day, fans, [(fans[0][0], 3, 1), ("Dan", 1, 4), ("Inconnu", 99, 0)])
        assert resp.json() == {"fans": 2}  # Bob joue : il n'est pas son propre public, et l'inconnu n'était pas là
    report["bets"][0]["won"] = 50
    assert (await client.post(f"/games/{game_id}/crowd", json=report)).json() == {"fans": 2}  # la première fois compte

    assert (await _year_of(client, "Alice"))["fan"] == {"name": "Cyd", "games": 2, "messages": 8}
    assert (await _year_of(client, "Cyd"))["bets"] == {"won": 6, "lost": 2, "jetons": 110, "rank": 1, "among": 2}
    assert (await _year_of(client, "Dan"))["bets"]["rank"] == 2


async def test_crowd_must_match_the_game(client):
    game_id, _, report, _ = await _crowd(client, 1, [], [])
    other = live.create_match("Cricket", ["Cyd", "Dan"])
    assert (await client.post(f"/games/{game_id}/crowd", json={**report, "live_match_id": other.id})).status_code == 409
    assert (await client.post(f"/games/{game_id}/crowd", json={**report, "live_match_id": "rien"})).status_code == 404
    assert (await client.post(f"/games/{uuid.uuid4()}/crowd", json=report)).status_code == 404
