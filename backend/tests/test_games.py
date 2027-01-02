BASE_GAME = {
    "date": "2026-01-01T10:00:00Z",
    "mode": "Cricket",
    "variant": "Normal",
    "duration": 120,
    "players": ["Alice", "Bob"],
    "scores": [20, 10],
    "winner": "Alice",
}


async def test_create_and_get_game(client):
    resp = await client.post("/games", json=BASE_GAME)
    assert resp.status_code == 201
    body = resp.json()
    assert body["winner"] == "Alice"
    assert {p["name"] for p in body["players"]} == {"Alice", "Bob"}
    assert next(p["position"] for p in body["players"] if p["name"] == "Alice") == 1
    assert next(p["position"] for p in body["players"] if p["name"] == "Bob") == 2

    games = (await client.get("/games")).json()
    assert len(games) == 1
    assert games[0]["id"] == body["id"]


async def test_create_game_idempotent_retry(client):
    payload = {**BASE_GAME, "id": "11111111-1111-1111-1111-111111111111"}

    first = await client.post("/games", json=payload)
    second = await client.post("/games", json=payload)

    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json() == second.json()
    assert len((await client.get("/games")).json()) == 1


async def test_create_game_invalid_winner_rejected(client):
    payload = {**BASE_GAME, "winner": "Nobody"}
    resp = await client.post("/games", json=payload)
    assert resp.status_code == 422
    assert len((await client.get("/games")).json()) == 0


async def test_create_game_mismatched_scores_rejected(client):
    payload = {**BASE_GAME, "scores": [10]}
    resp = await client.post("/games", json=payload)
    assert resp.status_code == 422


async def test_create_game_tie_has_no_winner(client):
    # Shanghai allows ties — winner is None/absent, not an error. A real tie
    # (equal scores) moves no Elo when both players start at the same
    # rating: expected == actual (0.5 each), delta is exactly zero.
    payload = {**BASE_GAME, "scores": [10, 10], "winner": None}
    resp = await client.post("/games", json=payload)
    assert resp.status_code == 201
    body = resp.json()
    assert body["winner"] is None
    assert all(p["position"] == 2 for p in body["players"])

    leaderboard = (await client.get("/stats/leaderboard")).json()
    assert all(row["elo"] == 10000 for row in leaderboard)  # no elo movement on a tie


async def test_casual_game_recorded_but_excluded_from_elo(client):
    payload = {**BASE_GAME, "is_casual": True}
    resp = await client.post("/games", json=payload)
    assert resp.status_code == 201
    body = resp.json()
    assert body["is_casual"] is True

    # Still logged as a played game...
    games = (await client.get("/games")).json()
    assert len(games) == 1
    assert games[0]["is_casual"] is True

    # ...but never touched Elo — no rating row was ever created for it.
    assert (await client.get("/players/Alice/ratings")).json() == []


async def test_ranked_mexicain_rates_its_own_scope_and_ties_draw(client):
    # Mexicain : le score est le rang d'élimination (vainqueur = nombre de
    # joueurs) et les éliminés d'une même manche ont le même score — l'Elo
    # du mode les traite comme un match nul entre eux.
    payload = {
        **BASE_GAME,
        "mode": "Mexicain",
        "players": ["Alice", "Bob", "Carol"],
        "scores": [3, 1, 1],
        "winner": "Alice",
    }
    resp = await client.post("/games", json=payload)
    assert resp.status_code == 201

    ratings = {}
    for name in ("Alice", "Bob", "Carol"):
        rows = (await client.get(f"/players/{name}/ratings")).json()
        ratings[name] = {r["scope"]: r["rating"] for r in rows}
    assert all("Mexicain" in r and "global" in r for r in ratings.values())
    assert ratings["Alice"]["Mexicain"] > ratings["Bob"]["Mexicain"]
    assert ratings["Bob"]["Mexicain"] == ratings["Carol"]["Mexicain"]


async def test_competitive_game_defaults_is_casual_false(client):
    resp = await client.post("/games", json=BASE_GAME)
    assert resp.json()["is_casual"] is False


async def test_casual_game_excluded_from_leaderboard_games_count(client):
    await client.post("/games", json={**BASE_GAME, "is_casual": True})
    await client.post("/games", json={**BASE_GAME, "date": "2026-01-02T10:00:00Z"})

    leaderboard = (await client.get("/stats/leaderboard")).json()
    alice = next(r for r in leaderboard if r["name"] == "Alice")
    assert alice["games"] == 1
    assert alice["wins"] == 1


async def test_solo_training_records_no_victory(client):
    # Entraînement solo (Bob27, 1 joueur) : aucune victoire comptée — le joueur
    # solo « gagne » trivialement mais rien ne doit l'enregistrer.
    resp = await client.post("/auth/signup", json={"name": "Solo", "password": "hunter22"})
    solo = {"Authorization": f"Bearer {resp.json()['access_token']}"}

    body = (await client.post("/games", json={
        "date": "2026-07-03T10:00:00Z",
        "mode": "Bob27",
        "players": ["Solo"],
        "scores": [27],
        "winner": "Solo",
        "is_casual": True,
    })).json()
    # Pas de vainqueur enregistré, ni dans la réponse ni en base.
    assert body["winner"] is None
    stored = (await client.get("/games")).json()[0]
    assert stored["winner"] is None

    # Pas de bonus XP de victoire (+30) : base 50 × 1.1 (série 1) = 55,
    # et non (50 + 30) × 1.1 = 88.
    me = (await client.get("/players/me", headers=solo)).json()
    assert me["ferveur_xp"] == 55


async def test_501_alone_is_training(client):
    # Même « classé » par le compteur, un 501 joué seul ne rapporte ni victoire ni Elo.
    body = (await client.post("/games", json={
        **BASE_GAME, "mode": "501", "players": ["Alice"], "scores": [501], "winner": "Alice", "is_casual": False,
    })).json()
    assert (body["winner"], body["is_casual"]) == (None, True)
    board = (await client.get("/stats/leaderboard")).json()
    assert all(r["games"] == r["wins"] == 0 for r in board if r["name"] == "Alice")


async def test_list_games_ordered_newest_first(client):
    for day in (1, 2, 3):
        await client.post("/games", json={**BASE_GAME, "date": f"2026-01-0{day}T10:00:00Z"})

    games = (await client.get("/games", params={"limit": 2})).json()
    assert len(games) == 2
    assert games[0]["date"] > games[1]["date"]


async def test_aberrant_score_is_a_normal_game(client):
    """Non-régression : l'ancien anti-cheat gelait ce cas en PENDING_REVIEW —
    la partie était enregistrée mais sortie de l'Elo et du classement, sans
    aucun moyen de l'homologuer. Elle doit désormais compter comme les autres."""
    shanghai = {**BASE_GAME, "mode": "Shanghai", "variant": None}
    for i in range(10):
        resp = await client.post("/games", json={
            **shanghai,
            "date": f"2026-01-{i + 1:02d}T10:00:00Z",
            "scores": [40 + (i % 3), 38],
        })
        assert resp.status_code == 201

    before = {row["name"]: row for row in (await client.get("/stats/leaderboard")).json()}

    aberrant = await client.post("/games", json={
        **shanghai, "date": "2026-02-01T10:00:00Z", "scores": [400, 38],
    })
    assert aberrant.status_code == 201
    game_id = aberrant.json()["id"]

    # Présente dans l'historique…
    assert game_id in {g["id"] for g in (await client.get("/games")).json()}

    # …et comptée au classement : une partie de plus et un Elo qui bouge.
    after = {row["name"]: row for row in (await client.get("/stats/leaderboard")).json()}
    assert after["Alice"]["games"] == before["Alice"]["games"] + 1
    assert after["Alice"]["elo"] != before["Alice"]["elo"]


# ─── Rattachement à la saison (C2) ────────────────────────────────────────────

async def test_season_for_date_picks_containing_window():
    """season_for_date rattache d'après la date, pas d'après la saison active :
    une partie antidatée doit retomber sur SA saison."""
    from datetime import date

    from app.core.db import async_session
    from app.models import Season
    from app.services.seasons import season_for_date

    async with async_session() as session:
        july = Season(name="Juillet", start_date=date(2026, 7, 1), end_date=date(2026, 7, 31))
        august = Season(name="Août", start_date=date(2026, 8, 1), end_date=None, is_active=True)
        session.add_all([july, august])
        await session.commit()

        assert (await season_for_date(session, date(2026, 7, 15))).name == "Juillet"
        assert (await season_for_date(session, date(2026, 7, 31))).name == "Juillet"  # borne incluse
        assert (await season_for_date(session, date(2026, 8, 20))).name == "Août"
        assert await season_for_date(session, date(2026, 6, 1)) is None  # avant toute saison


async def test_created_game_carries_active_season(client):
    """Une partie créée pendant une saison ouverte porte son season_id — la
    colonne n'était jamais écrite jusqu'ici."""
    from datetime import UTC, date, datetime, timedelta

    from sqlalchemy import select

    from app.core.db import async_session
    from app.models import Game, Season

    async with async_session() as session:
        season = Season(
            name="Courante",
            start_date=date.today() - timedelta(days=10),
            end_date=None,
            is_active=True,
        )
        session.add(season)
        await session.commit()
        season_id = season.id

    # BASE_GAME est daté 2026-01-01 : on force une date dans la fenêtre ouverte.
    # Relative à aujourd'hui, comme la saison — une date en dur sortait de la
    # fenêtre (aujourd'hui − 10 j) dès que le calendrier avançait.
    played_at = (datetime.now(UTC) - timedelta(days=1)).isoformat()
    resp = await client.post("/games", json=BASE_GAME | {"date": played_at})
    assert resp.status_code == 201
    game_id = resp.json()["id"]

    async with async_session() as session:
        game = (await session.execute(select(Game).where(Game.id == game_id))).scalar_one()
        assert game.season_id == season_id


async def test_elo_only_moves_between_members_of_one_league(client):
    """Avec quelqu'un de l'extérieur, la partie est gardée mais reste amicale."""
    from tests.test_leagues import _create_league, _signup

    async def play(day, *players):
        game = (await client.post("/games", json={
            "date": f"2026-01-{day:02d}T10:00:00Z", "mode": "Cricket", "duration": 60,
            "players": players, "scores": [20, 10], "winner": players[0],
        })).json()
        rows = (await client.get("/stats/leaderboard")).json()
        return game["is_casual"], {r["name"]: r["elo"] for r in rows if r["games"]}

    alice, _bob = await _signup(client, "Alice"), await _signup(client, "Bob")
    # Seule la Taverne existe : pas de ligue, pas de règle.
    casual, first = await play(1, "Alice", "Bob")
    assert not casual and first["Alice"] > first["Bob"]

    league = await _create_league(client, alice)
    casual, second = await play(2, "Alice", "Bob")  # la Taverne en commun ne suffit pas
    assert casual and second == first

    await client.post(f"/leagues/{league['id']}/members", json={"name": "Bob"}, headers=alice)
    casual, third = await play(3, "Alice", "Bob")
    assert not casual and third["Alice"] > first["Alice"]


async def test_two_against_two_is_casual_and_shares_the_win(client):
    """La victoire est à l'équipe : les deux sont premiers, et l'Elo ne bouge pas."""
    body = {
        "date": "2026-07-04T20:00:00Z", "mode": "Cricket", "variant": "Normal", "duration": 300,
        "players": ["Ana", "Bo", "Cy", "Di"], "scores": [40, 20, 40, 20], "winner": "Cy",
        "extra": {"teams": [["Ana", "Cy"], ["Bo", "Di"]]},
    }  # fmt: skip
    game = (await client.post("/games", json=body)).json()
    assert game["is_casual"] is True
    assert {p["name"]: p["position"] for p in game["players"]} == {"Ana": 1, "Cy": 1, "Bo": 2, "Di": 2}
    players = {p["name"]: p for p in (await client.get("/players")).json()}
    assert players["Ana"]["ferveur_xp"] == players["Cy"]["ferveur_xp"] > players["Bo"]["ferveur_xp"]

    body["extra"] = {"teams": [["Ana", "Cy"], ["Bo", "Zed"]]}
    assert (await client.post("/games", json=body)).status_code == 422


async def test_ghosts_keep_the_best_finished_game_of_each_player(client):
    base = {**BASE_GAME, "mode": "301", "variant": "Double Out"}

    def solo(day, turns, darts):
        extra = {"turns": [[0, n] for n in turns], "darts": {"Alice": darts}}
        return {**base, "date": f"2026-01-0{day}T10:00:00Z", "players": ["Alice"], "scores": [turns[-1]], "winner": None, "extra": extra}

    duel = {"turns": [[0, 180, 0], [1, 180, 60], [0, 301, 60]], "darts": {"Alice": 6, "Bob": 3}}
    for game in (
        solo(1, [100, 200, 301], 9),
        solo(2, [180, 181], 6),  # pas finie
        {**base, "date": "2026-01-03T10:00:00Z", "scores": [301, 60], "extra": duel},
        solo(4, [100, 200, 300, 301], 12),
        {**base, "date": "2026-01-05T10:00:00Z", "scores": [301, 60]},  # d'avant le tour par tour
    ):
        assert (await client.post("/games", json=game)).status_code == 201

    ghosts = (await client.get("/games/ghosts", params={"mode": "301"})).json()
    assert [(g["name"], g["darts"], g["left"]) for g in ghosts] == [("Alice", 6, [121, 0])]
    assert (await client.get("/games/ghosts", params={"mode": "301", "variant": "Straight Out"})).json() == []
    assert (await client.get("/games/ghosts", params={"mode": "Cricket"})).status_code == 422
