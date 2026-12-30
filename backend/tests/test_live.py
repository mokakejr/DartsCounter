"""Live rooms: role segregation, deltas, chat rate limit (Epics 11/12/14).

The WS tests use starlette's sync TestClient (its own event loop) — no
Postgres needed, the live registry is pure memory.
"""

import time

import pytest
from starlette.testclient import TestClient

from app.main import app
from app.services import live


@pytest.fixture(autouse=True)
def _clean_registry():
    live.MATCHES.clear()
    yield
    live.MATCHES.clear()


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


def test_remote_flow_non_fifty_one():
    """Toute la tuyauterie remote est agnostique du mode : sas READY,
    snapshot STATE avec options, garde de tour, detail par mode."""
    options = {"mode": "killer", "numbers": [12, 3], "lives": 3, "isCasual": True}
    with TestClient(app) as client:
        match = _create(client, remote=True, mode="Killer", options=options)
        assert match["started"] is False
        client.post(f"/live/matches/{match['id']}/ready", json={"name": "Leo"})
        client.post(f"/live/matches/{match['id']}/ready", json={"name": "Theo"})
        with client.websocket_connect(f"/ws/live/{match['id']}?role=player&name=Theo") as theo, \
             client.websocket_connect(f"/ws/live/{match['id']}?role=spectator&name=Bob") as bob:
            state = theo.receive_json()
            assert state["event"] == "STATE"
            assert state["match"]["options"] == options  # le rejoignant reçoit tout
            assert state["match"]["started"] is True
            bob.receive_json()
            theo.receive_json()  # SPECTATORS

            # Garde de tour générique : c'est à Leo (players[0]), pas à Theo.
            theo.send_json({"event": "DART_THROWN", "dart_index": 0, "score_hit": {"multiplier": 1, "zone": 12}})
            theo.send_json({"event": "TURN_CHANGED", "player": "Theo"})
            assert bob.receive_json()["event"] == "TURN_CHANGED"
            theo.send_json({"event": "DART_THROWN", "dart_index": 0, "score_hit": {"multiplier": 1, "zone": 12}})
            assert bob.receive_json()["event"] == "DART_THROWN"

            # Le blob detail d'un mode non-51 est miroité tel quel.
            theo.send_json({
                "event": "SCORE_UPDATED",
                "scores": {"Leo": 2, "Theo": 3},
                "detail": {"kind": "killer", "currentPlayer": 0, "dartsThisTurn": 1},
            })
            assert bob.receive_json()["event"] == "SCORE_UPDATED"
        snap = client.get(f"/live/matches/{match['id']}").json()
        assert snap["detail"] == {"kind": "killer", "currentPlayer": 0, "dartsThisTurn": 1}
        assert snap["scores"] == {"Leo": 2, "Theo": 3}


def test_remote_match_waits_for_ready():
    with TestClient(app) as client:
        match = _create(client, remote=True)
        assert match["started"] is False
        with client.websocket_connect(f"/ws/live/{match['id']}?role=player&name=Theo") as theo:
            theo.receive_json()  # STATE
            client.post(f"/live/matches/{match['id']}/ready", json={"name": "Leo"})
            # L'adversaire voit le "Prêt" arriver en direct dans le sas.
            assert theo.receive_json() == {"event": "READY", "match_id": match["id"], "player_id": "Leo"}
            state = client.post(f"/live/matches/{match['id']}/ready", json={"name": "Theo"}).json()
            assert state["started"] is True
            assert state["connected"] == ["Theo"]  # identités déjà prises, pour le lobby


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


def test_remote_player_answers_under_their_own_name():
    with TestClient(app) as client:
        match = _create(client, remote=True)
        with client.websocket_connect(f"/ws/live/{match['id']}?role=player&name=Leo") as leo:
            leo.receive_json()  # STATE
            leo.send_json({"event": "CHAT_MESSAGE", "player": "Theo", "message": "Coucou"})
            assert leo.receive_json()["sender_id"] == "Leo"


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


def test_remote_turn_guard():
    with TestClient(app) as client:
        match = _create(client, remote=True)
        client.post(f"/live/matches/{match['id']}/ready", json={"name": "Leo"})
        client.post(f"/live/matches/{match['id']}/ready", json={"name": "Theo"})
        with client.websocket_connect(f"/ws/live/{match['id']}?role=player&name=Theo") as theo, \
             client.websocket_connect(f"/ws/live/{match['id']}?role=spectator&name=Bob") as bob:
            theo.receive_json()
            bob.receive_json()
            theo.receive_json()  # SPECTATORS

            # Turn player is Leo (players[0]) — Theo's dart is dropped.
            theo.send_json({"event": "DART_THROWN", "dart_index": 0, "score_hit": {"multiplier": 1, "zone": 20}})
            # Handover then throws fine.
            theo.send_json({"event": "TURN_CHANGED", "player": "Theo", "round": 2})
            assert bob.receive_json()["event"] == "TURN_CHANGED"
            theo.send_json({"event": "DART_THROWN", "dart_index": 0, "score_hit": {"multiplier": 1, "zone": 20}})
            assert bob.receive_json()["event"] == "DART_THROWN"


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
