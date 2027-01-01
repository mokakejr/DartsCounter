"""Live rooms: role segregation, deltas, chat rate limit (Epics 11/12/14).

The WS tests use starlette's sync TestClient (its own event loop) — no
Postgres needed, the live registry is pure memory.
"""

import time

import pytest
from starlette.testclient import TestClient

from app.core.db import engine
from app.main import app
from app.services import live


@pytest.fixture(autouse=True)
def _clean_registry(monkeypatch):
    async def no_call(players):
        return None

    monkeypatch.setattr("app.routers.live.call_of", no_call)
    # TestClient a sa propre boucle asyncio : ses annonces ne doivent ni prendre les
    # connexions des autres tests, ni leur en laisser d'interrompues (verrou, blocage).
    engine.sync_engine.dispose(close=False)
    live.MATCHES.clear()
    yield
    live.MATCHES.clear()
    engine.sync_engine.dispose(close=False)


def _create(client, remote=False, players=("Leo", "Theo"), mode="FiftyOne", options=None):
    body = {"mode": mode, "players": list(players), "remote": remote}
    if options is not None:
        body["options"] = options
    resp = client.post("/live/matches", json=body)
    assert resp.status_code == 201
    return resp.json()


def test_create_and_list():
    with TestClient(app) as client:
        match = _create(client)
        assert match["started"] is True  # local match live immediately
        listed = client.get("/live/matches").json()
        assert [m["id"] for m in listed] == [match["id"]]


def test_options_roundtrip():
    """Les réglages du créateur (mode front, aléatoire partagé, vies…)
    reviennent intacts au rejoignant — le serveur ne les interprète pas."""
    options = {"mode": "killer", "numbers": [5, 17], "lives": 3, "isCasual": True}
    with TestClient(app) as client:
        match = _create(client, remote=True, mode="Killer", options=options)
        assert match["options"] == options
        assert client.get(f"/live/matches/{match['id']}").json()["options"] == options
        assert client.get("/live/matches").json()[0]["options"] == options
        # Sans options (ancien front) : None, pas de 422.
        legacy = _create(client, players=("Ana", "Bea"))
        assert legacy["options"] is None


def test_deltas_reach_spectator_and_update_state():
    with TestClient(app) as client:
        match = _create(client)
        with client.websocket_connect(f"/ws/live/{match['id']}?role=player&name=Leo") as leo, \
             client.websocket_connect(f"/ws/live/{match['id']}?role=spectator&name=Bob") as bob:
            assert leo.receive_json()["event"] == "STATE"
            assert bob.receive_json()["event"] == "STATE"
            leo.receive_json()  # SPECTATORS count after Bob joined

            leo.send_json({"event": "DART_THROWN", "dart_index": 2, "score_hit": {"multiplier": 3, "zone": 20}})
            seen = bob.receive_json()
            assert seen["event"] == "DART_THROWN"
            assert seen["player_id"] == "Leo"
            assert seen["score_hit"] == {"multiplier": 3, "zone": 20}

            leo.send_json({"event": "SCORE_UPDATED", "scores": {"Leo": 12}, "round": 4})
            bob.receive_json()

        state = client.get(f"/live/matches/{match['id']}").json()
        assert state["scores"]["Leo"] == 12
        assert state["round"] == 4


def test_chat_reaches_everyone_and_is_rate_limited():
    with TestClient(app) as client:
        match = _create(client)
        with client.websocket_connect(f"/ws/live/{match['id']}?role=player&name=Leo") as leo, \
             client.websocket_connect(f"/ws/live/{match['id']}?role=spectator&name=Bob") as bob, \
             client.websocket_connect(f"/ws/live/{match['id']}?role=spectator&name=Carl") as carl:
            for ws in (leo, bob, carl):
                ws.receive_json()  # STATE
            leo.receive_json(), leo.receive_json()  # SPECTATORS x2 (players only)

            bob.send_json({"event": "CHAT_MESSAGE", "message": "Encore un 26 ! " + "x" * 100})
            msg = carl.receive_json()
            assert msg["event"] == "CHAT_MESSAGE"
            assert len(msg["message"]) <= 60  # length cap (14.4)
            assert bob.receive_json()["event"] == "CHAT_MESSAGE"  # own echo
            # Players see the chat too (product decision).
            assert leo.receive_json()["event"] == "CHAT_MESSAGE"

            # Second message within 3s: rejected.
            bob.send_json({"event": "CHAT_MESSAGE", "message": "spam"})
            assert bob.receive_json()["event"] == "CHAT_REJECTED"

            # Cooldown passed + Leo in Focus mode: his phone stays quiet, but the
            # message still reaches him for the history he may open later.
            leo.send_json({"event": "DND", "enabled": True})
            time.sleep(3.1)
            bob.send_json({"event": "CHAT_MESSAGE", "message": "silence radio ?"})
            assert carl.receive_json()["event"] == "CHAT_MESSAGE"
            assert leo.receive_json()["event"] == "CHAT_MESSAGE"

        # Vestiaire (14.3): transcript readable after the fact.
        chat = client.get(f"/live/matches/{match['id']}?include=chat").json()["chat"]
        assert len(chat) == 2


def test_players_answer_the_stands():
    with TestClient(app) as client:
        match = _create(client)
        with client.websocket_connect(f"/ws/live/{match['id']}?role=player&name=Leo") as leo, \
             client.websocket_connect(f"/ws/live/{match['id']}?role=spectator&name=Bob") as bob:
            leo.receive_json(), bob.receive_json()  # STATE
            leo.receive_json()  # SPECTATORS

            # One shared phone: Theo answers through Leo's connection.
            leo.send_json({"event": "CHAT_MESSAGE", "player": "Theo", "message": "C'était voulu"})
            reply = bob.receive_json()
            assert (reply["sender_id"], reply["from_player"]) == ("Theo", True)
            assert leo.receive_json()["event"] == "CHAT_MESSAGE"

            # A spectator cannot pass for a player.
            bob.send_json({"event": "CHAT_MESSAGE", "player": "Leo", "from_player": True, "message": "Je suis nul"})
            fake = leo.receive_json()
            assert (fake["sender_id"], fake["from_player"]) == ("Bob", False)

        # A player who reloads finds the crowd and the history again.
        with client.websocket_connect(f"/ws/live/{match['id']}?role=player&name=Leo") as leo:
            state = leo.receive_json()["match"]
            assert [m["message"] for m in state["chat"]] == ["C'était voulu", "Je suis nul"]
            assert "Bob" in state["fans"]


def test_spectator_cannot_emit_game_events():
    with TestClient(app) as client:
        match = _create(client)
        with client.websocket_connect(f"/ws/live/{match['id']}?role=spectator&name=Bob") as bob:
            bob.receive_json()  # STATE
            bob.send_json({"event": "SCORE_UPDATED", "scores": {"Leo": 999}})
            bob.send_json({"event": "EMOTE", "emote": "🍅"})
            assert bob.receive_json()["event"] == "EMOTE"  # emote passed, score dropped
        assert client.get(f"/live/matches/{match['id']}").json()["scores"]["Leo"] == 0


def test_dnd_blocks_emotes_for_that_player():
    with TestClient(app) as client:
        match = _create(client)
        with client.websocket_connect(f"/ws/live/{match['id']}?role=player&name=Leo") as leo, \
             client.websocket_connect(f"/ws/live/{match['id']}?role=spectator&name=Bob") as bob:
            leo.receive_json()
            bob.receive_json()
            leo.receive_json()  # SPECTATORS

            leo.send_json({"event": "DND", "enabled": True})
            bob.send_json({"event": "EMOTE", "emote": "🍅"})
            assert bob.receive_json()["event"] == "EMOTE"  # spectator still sees it

            # Leo (focus mode) must NOT have received the tomato: send a
            # delta and check his next frame is that delta echo.
            leo.send_json({"event": "DART_THROWN", "dart_index": 0, "score_hit": {"multiplier": 1, "zone": 1}})
            assert leo.receive_json()["event"] == "DART_THROWN"


# --- À distance : des places par téléphone, une seule table -------------------


def _phone(client, match, *names):
    seats = "".join(f"&name={n}" for n in names)
    return client.websocket_connect(f"/ws/live/{match['id']}?role=player&v=2{seats}")


def _next(ws, event):
    """Le prochain message de ce type ; les autres (qui arrive, qui regarde) passent."""
    while (got := ws.receive_json())["event"] != event:
        pass
    return got


def test_remote_match_starts_when_every_seat_is_taken():
    options = {"mode": "killer", "numbers": [12, 3, 7], "lives": 3, "isCasual": True}
    with TestClient(app) as client:
        match = _create(client, remote=True, players=("Leo", "Theo", "Ana"), mode="Killer", options=options)
        assert match["started"] is False
        with _phone(client, match) as home, _phone(client, match) as away:
            assert home.receive_json()["match"]["options"] == options  # le rejoignant reçoit tout
            home.send_json({"event": "SEATS", "names": ["Leo", "Theo", "Inconnu"]})
            while (seats := _next(home, "SEATS"))["mine"] != ["Leo", "Theo"]:
                pass
            while (seats := _next(away, "SEATS"))["here"] != ["Leo", "Theo"]:
                pass
            assert seats["mine"] == []

            # Une place prise ailleurs le reste ; se tromper se rattrape.
            away.send_json({"event": "SEATS", "names": ["Leo", "Ana"]})
            assert _next(away, "SEATS")["mine"] == ["Ana"]
            assert _next(home, "MATCH_STARTED")["started_at"]
            _next(away, "MATCH_STARTED")
        assert client.get(f"/live/matches/{match['id']}").json()["started"] is True


def test_seats_can_be_changed_before_the_start():
    with TestClient(app) as client:
        match = _create(client, remote=True)
        with _phone(client, match) as phone:
            phone.send_json({"event": "SEATS", "names": ["Theo"]})
            phone.send_json({"event": "SEATS", "names": ["Leo"]})
            while (seats := _next(phone, "SEATS"))["mine"] != ["Leo"]:
                pass
            assert seats["here"] == ["Leo"]


def test_two_phones_share_one_table_and_anyone_can_undo():
    with TestClient(app) as client:
        match = _create(client, remote=True)
        with _phone(client, match, "Leo") as leo, _phone(client, match, "Theo") as theo:
            assert _next(leo, "STATE")["table"] == {"id": None, "steps": []}
            leo.send_json({"event": "TABLE", "id": "a", "base": None, "depth": 0, "state": {"n": 0}})
            leo.send_json({"event": "TABLE", "id": "b", "base": "a", "depth": 1, "state": {"n": 1}})
            _next(theo, "TABLE")
            got = _next(theo, "TABLE")
            assert (got["state"], got["depth"], got["by"]) == ({"n": 1}, 1, ["Leo"])

            # Theo annule la fléchette de Leo : une étape de moins chez tout le monde.
            theo.send_json({"event": "TABLE", "id": "c", "base": "b", "depth": 0, "state": {"n": 0}})
            assert _next(leo, "TABLE")["depth"] == 0

            # Leo a joué sans avoir vu ce retour : il repart de la table commune.
            leo.send_json({"event": "TABLE", "id": "d", "base": "b", "depth": 2, "state": {"n": 2}})
            got = _next(leo, "TABLE")
            assert got["reset"] is True and (got["id"], got["steps"]) == ("c", [{"n": 0}])

            # Un téléphone qui doute de son réseau demande si la ligne tient.
            leo.send_json({"event": "PING"})
            assert _next(leo, "PING")


def test_a_phone_that_comes_back_finds_its_seat_and_the_table():
    with TestClient(app) as client:
        match = _create(client, remote=True, players=("Leo", "Theo", "Ana"))
        with _phone(client, match, "Ana") as ana:
            with _phone(client, match, "Leo", "Theo") as home:
                _next(home, "MATCH_STARTED")
                home.send_json({"event": "TABLE", "id": "a", "base": None, "depth": 0, "state": [1]})
                _next(ana, "TABLE")
            assert _next(ana, "SEATS")["here"] == ["Ana"]  # plus de réseau chez Leo et Theo
            # L'ancienne connexion peut encore sembler vivante : la nouvelle l'emporte.
            with _phone(client, match, "Leo", "Theo") as ghost, _phone(client, match, "Leo", "Theo") as back:
                assert _next(back, "STATE")["table"] == {"id": "a", "steps": [[1]]}
                assert _next(back, "SEATS")["mine"] == ["Leo", "Theo"]
                while _next(ghost, "SEATS")["mine"]:
                    pass


def test_table_stays_between_players():
    with TestClient(app) as client:
        match = _create(client, remote=True)
        with _phone(client, match, "Leo", "Theo") as phone, \
             client.websocket_connect(f"/ws/live/{match['id']}?role=spectator&name=Bob") as bob:
            assert "table" not in bob.receive_json()
            phone.send_json({"event": "TABLE", "id": "a", "base": None, "depth": 0, "state": {}})
            phone.send_json({"event": "DART_THROWN", "player": "Theo", "dart_index": 0, "score_hit": {}})
            seen = bob.receive_json()
            assert (seen["event"], seen["player_id"]) == ("DART_THROWN", "Theo")


def test_an_absent_minded_match_revives_on_play():
    match = live.create_match("FiftyOne", ["Leo", "Theo"], remote=True)
    match.finished = match.aborted = True
    assert live.lay_table(match, {"id": "a", "base": None, "depth": 0, "state": {}})
    assert match.finished is False


def test_remote_phone_answers_only_for_its_players():
    with TestClient(app) as client:
        match = _create(client, remote=True, players=("Leo", "Theo", "Ana"))
        with _phone(client, match, "Leo", "Theo") as phone:
            phone.send_json({"event": "CHAT_MESSAGE", "player": "Theo", "message": "Coucou"})
            assert _next(phone, "CHAT_MESSAGE")["sender_id"] == "Theo"
            phone.send_json({"event": "CHAT_MESSAGE", "player": "Ana", "message": "Coucou"})
            assert _next(phone, "CHAT_MESSAGE")["sender_id"] == "Leo"


def _follow(client, previous, **overrides):
    body = {"mode": "Shanghai", "players": ["Leo", "Theo"], "remote": True, "follows": previous["id"], **overrides}
    return client.post("/live/matches", json=body).json()


def _finish(client, match):
    with _phone(client, match, *match["players"]) as phone:
        phone.send_json({"event": "MATCH_FINISHED"})
        _next(phone, "MATCH_FINISHED")


def test_one_link_for_the_whole_evening():
    with TestClient(app) as client:
        first = _create(client, remote=True)
        _finish(client, first)
        with _phone(client, first, "Leo") as leo:
            # Un autre jeu, avec un joueur de plus.
            second = _follow(client, first, mode="Killer", players=["Leo", "Theo", "Ana"])
            assert _next(leo, "NEXT")["match_id"] == second["id"]
        assert client.get(f"/live/matches/{first['id']}").json()["next"] == second["id"]
        assert client.get(f"/live/matches/{second['id']}").json()["next"] is None

        # Le même geste sur deux téléphones : une seule partie, personne n'est déplacé.
        assert _follow(client, first, mode="Cricket")["id"] == second["id"]

        # La troisième : le tout premier lien y mène, même pour un téléphone qui dormait.
        _finish(client, second)
        third = _follow(client, second, mode="Cricket")
        assert client.get(f"/live/matches/{first['id']}").json()["next"] == third["id"]
        with _phone(client, first, "Theo") as asleep:
            assert asleep.receive_json() == {"event": "NEXT", "match_id": third["id"]}


def test_remade_match_keeps_the_link_already_sent():
    """Mauvais réglage, on relance : le lien déjà envoyé mène à la nouvelle partie."""
    with TestClient(app) as client:
        first = _create(client, remote=True)
        with _phone(client, first, "Theo") as theo:
            again = _create(client, remote=True, players=("Theo", "Leo"), mode="Cricket")
            assert _next(theo, "NEXT")["match_id"] == again["id"]
        assert client.get(f"/live/matches/{first['id']}").json()["next"] == again["id"]
        assert first["id"] not in [m["id"] for m in client.get("/live/matches").json()]
        _create(client, remote=True, players=("Leo", "Ana"))  # une autre tablée : rien ne bouge
        assert client.get(f"/live/matches/{first['id']}").json()["next"] == again["id"]


def test_call_link_shows_in_the_waiting_room_until_the_table_is_full(monkeypatch):
    meet = {"url": "https://meet.google.com/abc-defg-hij"}

    async def call_of(names):
        return meet

    monkeypatch.setattr("app.routers.live.call_of", call_of)
    with TestClient(app) as client:
        match = _create(client, remote=True)
        assert "call" not in client.get(f"/live/matches/{match['id']}").json()
        with _phone(client, match) as phone:
            while (seats := _next(phone, "SEATS"))["call"] != meet:  # avant d'avoir dit qui joue ici
                pass
            assert seats["mine"] == []
            phone.send_json({"event": "SEATS", "names": match["players"]})
            while (seats := _next(phone, "SEATS"))["mine"] != sorted(match["players"]):
                pass
            assert seats["call"] == meet
            with _phone(client, match) as late:  # complet : il n'est pas de la partie
                assert "call" not in _next(late, "SEATS")


def test_waiting_game_survives_a_trip_to_the_meet(monkeypatch):
    """Passer sur l'appli Meet coupe le compteur : la partie attend, et si elle
    a fini par fermer, revenir s'y asseoir la rouvre."""
    delays = []

    async def finish(match, grace_seconds):
        delays.append(grace_seconds)
        match.finished = match.aborted = True

    async def no_leagues(names):
        return {}

    monkeypatch.setattr("app.routers.live._finish_if_abandoned", finish)
    monkeypatch.setattr("app.routers.live.leagues_by_player", no_leagues)
    with TestClient(app) as client:
        waiting = lambda: [m["seated"] for m in client.get("/live/waiting").json()]  # noqa: E731
        match = _create(client, remote=True)
        with _phone(client, match, "Leo") as phone:
            _next(phone, "SEATS")
            assert waiting() == [["Leo"]]
        while not delays:
            time.sleep(0.01)
        assert (delays, waiting()) == ([600], [])
        with _phone(client, match, "Leo") as phone:
            _next(phone, "SEATS")
            assert waiting() == [["Leo"]]
            with _phone(client, match, "Theo") as other:
                _next(other, "MATCH_STARTED")
                assert waiting() == []


def test_outdated_counter_is_told_the_match_is_gone():
    with TestClient(app) as client:
        match = _create(client, remote=True)
        with client.websocket_connect(f"/ws/live/{match['id']}?role=player&name=Leo") as old:
            assert old.receive()["code"] == 4404


def test_stale_match_auto_closes_then_revives_on_play():
    import asyncio

    match = live.create_match("FiftyOne", ["Leo", "Theo"])
    match.last_activity = time.time() - 16 * 60
    assert [m.id for m in asyncio.run(live.close_stale_matches())] == [match.id]
    assert match.finished is True and match.aborted is True
    # Sortie du carousel, mais toujours consultable.
    assert live.list_matches() == []

    # Pause café terminée : une reprise du jeu ressuscite le match.
    live.apply_player_event(match, "Leo", {"event": "SCORE_UPDATED", "scores": {"Leo": 4}})
    assert match.finished is False and match.aborted is False
    assert [m.id for m in live.list_matches()] == [match.id]

    # Une VRAIE fin de partie reste définitive, même si un delta traîne.
    live.apply_player_event(match, "Leo", {"event": "MATCH_FINISHED", "winner": "Leo"})
    live.apply_player_event(match, "Leo", {"event": "SCORE_UPDATED", "scores": {"Leo": 9}})
    assert match.finished is True


def test_purge_expired():
    match = live.create_match("FiftyOne", ["Leo", "Theo"])
    match.last_activity = time.time() - 3 * 3600
    assert live.purge_expired() == 1
    assert live.get_match(match.id) is None


# --- Gradins : hype, journal du match, écharpes et paris ----------------------


def test_emote_rate_limited_per_sender():
    """Le délai du client (1 s) est contournable : le serveur tranche."""
    match = live.create_match("FiftyOne", ["Leo", "Theo"])
    assert live.check_emote(match, "Bob") is True
    assert live.check_emote(match, "Bob") is False
    assert live.check_emote(match, "Carl") is True  # par expéditeur, pas global


def test_crowd_hype_fires_at_threshold_then_cools_down():
    match = live.create_match("FiftyOne", ["Leo", "Theo"])
    for _ in range(live.HYPE_THRESHOLD - 1):
        assert live.register_emote(match) is False
    assert live.register_emote(match) is True
    assert live.register_emote(match) is False  # même vague : refroidissement


def test_crowd_hype_window_slides():
    match = live.create_match("FiftyOne", ["Leo", "Theo"])
    old = time.time() - live.HYPE_WINDOW_SECONDS - 1
    for _ in range(live.HYPE_THRESHOLD):
        match._emote_times.append(old)
    assert live.register_emote(match) is False
    assert len(match._emote_times) == 1


def test_crowd_hype_reaches_spectators_only(monkeypatch):
    monkeypatch.setattr(live, "HYPE_THRESHOLD", 1)
    with TestClient(app) as client:
        match = _create(client)
        with client.websocket_connect(f"/ws/live/{match['id']}?role=player&name=Leo") as leo, \
             client.websocket_connect(f"/ws/live/{match['id']}?role=spectator&name=Bob") as bob:
            leo.receive_json(), bob.receive_json()  # STATE
            assert leo.receive_json()["event"] == "SPECTATORS"
            bob.send_json({"event": "EMOTE", "emote": "👏"})
            assert [bob.receive_json()["event"] for _ in range(2)] == ["EMOTE", "CROWD_HYPE"]
            assert leo.receive_json()["event"] == "EMOTE"
            bob.send_json({"event": "CHAT_MESSAGE", "message": "allez"})
            assert leo.receive_json()["event"] == "CHAT_MESSAGE"  # pas de CROWD_HYPE entre les deux


def test_late_spectator_gets_the_whole_story():
    """Le journal permet à un retardataire de tout savoir du match."""
    with TestClient(app) as client:
        match = _create(client)
        url = f"/ws/live/{match['id']}"
        with client.websocket_connect(f"{url}?role=player&name=Leo") as leo:
            leo.receive_json()
            leo.send_json({"event": "SCORE_UPDATED", "scores": {"Leo": 3}, "hit": {"label": "20", "n": 3}})
            leo.send_json({"event": "MOMENT", "kind": "miss", "player": "Leo"})
            leo.send_json({"event": "DND", "enabled": False})  # réglage privé, hors journal
            leo.send_json({"event": "TURN_CHANGED", "player": "Theo"})
            assert [leo.receive_json()["event"] for _ in range(3)] == ["SCORE_UPDATED", "MOMENT", "TURN_CHANGED"]
            with client.websocket_connect(f"{url}?role=spectator&name=Bob") as bob:
                state = bob.receive_json()["match"]
        assert [e["event"] for e in state["log"]] == ["SCORE_UPDATED", "MOMENT", "TURN_CHANGED"]
        assert state["log"][0]["hit"] == {"label": "20", "n": 3}
        assert all("t" in e for e in state["log"])
        # Le journal est lourd : absent des listes et du snapshot par défaut.
        assert "log" not in client.get("/live/matches").json()[0]
        assert "log" in client.get(f"/live/matches/{match['id']}?include=chat").json()


def test_finished_match_link_says_so():
    """The browser only sees the 4404 code once the handshake is accepted."""
    with TestClient(app) as client, client.websocket_connect("/ws/live/nope?name=Bob") as bob:
        assert bob.receive()["code"] == 4404


def test_fan_picks_a_side_and_leaves():
    with TestClient(app) as client:
        match = _create(client)
        url = f"/ws/live/{match['id']}?role=spectator"
        with client.websocket_connect(f"{url}&name=Bob") as bob:
            bob.receive_json()
            with client.websocket_connect(f"{url}&name=Carl") as carl:
                carl.receive_json()
                carl.send_json({"event": "FAN", "avatar": "cactus", "side": "Leo"})
                assert bob.receive_json()["event"] == "SIDE"
                fan = bob.receive_json()
                assert (fan["name"], fan["avatar"], fan["side"], fan["online"]) == ("Carl", "cactus", "Leo", True)
                # Un joueur inconnu ne change pas de camp, le même camp non plus.
                carl.send_json({"event": "FAN", "avatar": "pizza", "side": "Personne"})
                carl.send_json({"event": "FAN", "avatar": "pizza", "side": "Leo"})
                for _ in range(2):
                    fan = bob.receive_json()
                    assert (fan["event"], fan["side"]) == ("FAN", "Leo")
            assert bob.receive_json()["online"] is False
        # Il garde sa place au classement même après son départ.
        snap = client.get(f"/live/matches/{match['id']}?include=chat").json()
        assert snap["fans"]["Carl"]["side"] == "Leo"
        assert [e["event"] for e in snap["log"]] == ["SIDE"]


def test_two_bets_per_turn_at_most():
    match = live.create_match("FiftyOne", ["Leo", "Theo"])
    assert live.place_bet(match, "Bob") is True  # le tour qui commence
    assert live.place_bet(match, "Bob") is True  # le suivant
    assert live.place_bet(match, "Bob") is False
    live.apply_player_event(match, "Leo", {"event": "TURN_CHANGED", "player": "Theo"})
    assert live.place_bet(match, "Bob") is True
    live.apply_player_event(match, "Leo", {"event": "TURN_CHANGED", "player": "Leo"})
    live.apply_player_event(match, "Leo", {"event": "MATCH_FINISHED", "winner": "Leo"})
    assert live.place_bet(match, "Bob") is False


def test_the_link_outlives_a_break():
    old = live.create_match("Cricket", ["Leo", "Theo"], remote=True)
    old.finished = True
    match = live.create_match("Cricket", ["Leo", "Theo"], remote=True)
    live.follow(old, match)
    old.last_activity -= 20 * 3600
    match.last_activity -= 5 * 3600  # le dîner
    assert live.purge_expired() == 0
    match.last_activity -= 8 * 3600
    assert live.purge_expired() == 2


def test_a_table_is_announced_once(monkeypatch):
    """Autre jeu, un joueur de plus ou de moins : le lien du salon reste bon, rien ne repart."""
    announced = []

    async def invite(match):
        announced.append(match.players)
        return "friendly" if (match.options or {}).get("isCasual") else "sent"

    monkeypatch.setattr("app.routers.live.dispatch_remote_invite", invite)
    with TestClient(app) as client:
        first = _create(client, remote=True, options={"isCasual": True})
        second = _follow(client, first)  # finalement classée : cette fois, on l'annonce
        third = _follow(client, second, players=["Leo", "Theo", "Ana"])
        with _phone(client, third, "Leo") as leo:
            assert _next(leo, "SEATS")["told"] == "sent"
        _follow(client, third, players=["Leo", "Ana"], mode="Killer")
        assert client.get(f"/live/matches/{first['id']}").json()["next"] is not None
    assert announced == [["Leo", "Theo"]] * 2


def test_changing_players_mid_game_moves_everyone():
    with TestClient(app) as client:
        first = _create(client, remote=True)
        with _phone(client, first, "Leo", "Theo") as phone, \
             client.websocket_connect(f"/ws/live/{first['id']}?role=spectator&name=Bob") as fan:
            _next(phone, "MATCH_STARTED")
            second = _follow(client, first, players=["Leo", "Theo", "Ana"])
            assert _next(phone, "NEXT")["match_id"] == _next(fan, "NEXT")["match_id"] == second["id"]
        gone = client.get(f"/live/matches/{first['id']}").json()
        assert (gone["finished"], gone["next"]) == (True, second["id"])
