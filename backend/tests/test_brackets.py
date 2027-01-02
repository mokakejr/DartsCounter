import uuid

import pytest

from app.services.brackets import draw

NAMES = ["Alice", "Bob", "Carl", "Dina", "Eve", "Finn"]


async def _league(client, names):
    headers = {}
    for name in names:
        token = (await client.post("/auth/signup", json={"name": name, "password": "hunter22"})).json()["access_token"]
        headers[name] = {"Authorization": f"Bearer {token}"}
    league = (await client.post("/leagues", json={"name": "Bureau"}, headers=headers[names[0]])).json()
    for name in names[1:]:
        await client.post("/leagues/join", json={"code": league["invite_code"]}, headers=headers[name])
    return league["id"], headers


async def _launch(client, league, headers, players, **more):
    body = {"league_id": league, "title": "Vendredi", "mode": "x301", "players": players, "draw": "random", **more}
    return await client.post("/brackets", json=body, headers=headers)


def _game(match, winner, scores=(301, 237)):
    a, b = match["players"]
    return {
        "id": match["game_id"], "date": "2027-01-01T20:00:00Z", "mode": "301", "players": [a, b],
        "scores": list(scores if winner != b else scores[::-1]), "winner": winner,
    }  # fmt: skip


def _ready(cup):
    return [m for m in cup["matches"] if m["game_id"]]


@pytest.mark.parametrize("count", range(3, 17))
def test_every_draw_reaches_one_champion(count):
    seeds = [str(i) for i in range(count)]
    matches = draw(seeds)
    first = [m for m in matches if m["round"] == 0]
    assert sorted(s for m in first for s in m["sides"] if s) == sorted(seeds)
    assert all(any(m["sides"]) for m in first)
    byes = [m["winner"] for m in first if m["winner"]]
    assert sorted(byes, key=int) == seeds[: len(byes)]  # les mieux classés sont exemptés
    top = next(m for m in first if "0" in m["sides"])["slot"]
    second = next(m for m in first if "1" in m["sides"])["slot"]
    assert (top < len(first) / 2) != (second < len(first) / 2) or len(first) == 1


async def test_games_move_the_bracket_to_its_champion(client):
    league, headers = await _league(client, NAMES)
    cup = (await _launch(client, league, headers["Bob"], NAMES)).json()  # un simple membre peut lancer
    assert (await _launch(client, league, headers["Alice"], NAMES)).status_code == 409
    assert len(_ready(cup)) == 2 and sum(m["bye"] for m in cup["matches"]) == 2
    played = 0
    while not cup["finished_at"]:
        game = _game(match := _ready(cup)[0], match["players"][1])
        for _ in range(2):  # le renvoi d'une partie ne compte pas double
            assert (await client.post("/games", json=game)).status_code == 201
        cup = (await client.get(f"/brackets/{cup['id']}")).json()
        done = cup["matches"][match["number"]]
        assert done["winner"] == match["players"][1] and done["scores"] == [[64, 0]]
        played += 1
    assert played == len(NAMES) - 1
    assert cup["champion"] == cup["matches"][-1]["winner"]
    assert (await client.get("/brackets", params={"league_id": league})).json()[0]["id"] == cup["id"]
    assert (await _launch(client, league, headers["Alice"], NAMES)).status_code == 201


async def test_two_legs_and_a_tie_are_played_again(client):
    league, headers = await _league(client, NAMES[:4])
    cup = (await _launch(client, league, headers["Alice"], NAMES[:4], legs=2)).json()
    seen = set()
    for winner in (0, None, 1, 0):
        match = (await client.get(f"/brackets/{cup['id']}")).json()["matches"][0]
        assert match["winner"] is None and match["game_id"] not in seen
        seen.add(match["game_id"])
        name = None if winner is None else match["players"][winner]
        await client.post("/games", json=_game(match, name))
    match = (await client.get(f"/brackets/{cup['id']}")).json()["matches"][0]
    assert match["wins"] == [2, 1] and match["winner"] == match["players"][0]


async def test_a_live_match_shows_in_the_bracket(client):
    league, headers = await _league(client, NAMES[:3])
    cup = (await _launch(client, league, headers["Alice"], NAMES[:3])).json()
    match = _ready(cup)[0]
    options = {"bracket": cup["id"], "match": match["number"]}
    room = (await client.post("/live/matches", json={"mode": "301", "players": match["players"], "options": options})).json()
    state = (await client.get(f"/brackets/{cup['id']}")).json()["matches"][match["number"]]
    assert state["live"] == {"id": room["id"], "scores": None}


async def test_forfeit_and_stop_are_for_whoever_runs_it(client):
    league, headers = await _league(client, NAMES[:4])
    cup = (await _launch(client, league, headers["Bob"], NAMES[:4])).json()
    match, url = cup["matches"][0], f"/brackets/{cup['id']}"
    body = {"winner": match["players"][0]}
    assert (await client.post(f"{url}/matches/0/forfeit", json=body, headers=headers["Carl"])).status_code == 403
    after = (await client.post(f"{url}/matches/0/forfeit", json=body, headers=headers["Bob"])).json()
    assert after["matches"][0]["forfeit"] and after["matches"][2]["players"][0] == match["players"][0]
    assert (await client.post(f"{url}/matches/0/forfeit", json=body, headers=headers["Bob"])).status_code == 409
    assert (await client.delete(url, headers=headers["Carl"])).status_code == 403
    assert (await client.delete(url, headers=headers["Alice"])).status_code == 204  # capitaine
    assert (await client.get(url)).status_code == 404


async def test_only_members_play_and_only_duels_are_allowed(client):
    league, headers = await _league(client, NAMES[:3])
    assert (await _launch(client, league, headers["Alice"], [*NAMES[:3], "Zoé"])).status_code == 400
    assert (await _launch(client, league, headers["Alice"], NAMES[:2])).status_code == 422
    assert (await _launch(client, league, headers["Alice"], NAMES[:3], mode="killer")).status_code == 422
    assert (await client.get(f"/brackets/{uuid.uuid4()}")).status_code == 404


async def _balance(client, headers, name):
    return (await client.get("/shop", headers=headers[name])).json()


async def test_a_cup_pays_its_finalists_once_a_day(client):
    league, headers = await _league(client, NAMES)
    for paid in (True, False):
        cup = (await _launch(client, league, headers["Alice"], NAMES)).json()
        assert cup["stake"] == [100, 40]
        while not cup["finished_at"]:
            match = _ready(cup)[0]
            game = _game(match, min(match["players"]))  # Alice gagne toujours
            await client.post("/games", json={**game, "duration": 5})
            await client.post("/games", json={**game, "duration": 5})
            cup = (await client.get(f"/brackets/{cup['id']}")).json()
        final = cup["matches"][-1]["players"]
        assert cup["prizes"].get("Alice") == (100 if paid else None)
        if paid:
            assert cup["prizes"] == {"Alice": 100, next(n for n in final if n != "Alice"): 40}
    shop = await _balance(client, headers, "Alice")
    assert shop["balance"] == 100 and shop["won"] == [{"label": "Vendredi", "amount": 100}]


async def test_a_small_or_forfeited_cup_pays_nothing(client):
    league, headers = await _league(client, NAMES)
    small = (await _launch(client, league, headers["Alice"], NAMES[:3])).json()
    assert small["stake"] is None
    while not small["finished_at"]:
        match = _ready(small)[0]
        small = (await client.post(f"/brackets/{small['id']}/matches/{match['number']}/forfeit", json={"winner": match["players"][0]}, headers=headers["Alice"])).json()
    cup = (await _launch(client, league, headers["Alice"], NAMES)).json()
    while not cup["finished_at"]:
        match = _ready(cup)[0]
        cup = (await client.post(f"/brackets/{cup['id']}/matches/{match['number']}/forfeit", json={"winner": match["players"][0]}, headers=headers["Alice"])).json()
    assert cup["prizes"] == {} and small["prizes"] == {}
