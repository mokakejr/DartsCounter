"""Live matches: REST for the carousel/lobby + the WebSocket room itself.

No auth: the counter app is anonymous by design (players are picked by
name); leagues are an office trust circle. Spectator/player segregation is
role-based per connection (Epic 11.1 / 14.1).
"""

import asyncio
import logging
import time

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from app.services import live
from app.services.leagues import call_of, leagues_by_player
from app.services.notifications import dispatch_game_started, dispatch_remote_invite

logger = logging.getLogger(__name__)

router = APIRouter(tags=["live"])

WAITING_GRACE_SECONDS = 10 * 60


class LiveMatchCreate(BaseModel):
    mode: str = Field(min_length=1, max_length=40)
    players: list[str] = Field(min_length=1, max_length=8)
    variant: str | None = None
    remote: bool = False
    # Réglages opaques posés par le créateur (mode front, cibles Shanghai,
    # numéros Killer, vies, isCasual…) — le rejoignant les lit via GET.
    options: dict | None = None
    # La partie à distance d'avant : tout le monde suit dans la nouvelle, et le
    # lien déjà envoyé y mène.
    follows: str | None = None


@router.post("/live/matches", status_code=201)
async def create_live_match(payload: LiveMatchCreate) -> dict:
    previous = live.get_match(payload.follows or "") if payload.remote else None
    if previous and not (launched := live.current(previous)).finished and launched is not previous:
        return live.to_dict(launched)  # un autre téléphone vient de choisir la suite
    match = live.create_match(
        payload.mode, payload.players, payload.remote, payload.variant, payload.options
    )
    # Une partie locale est live dès sa création ; une partie à distance
    # attend que tout le monde soit là et sera annoncée au MATCH_STARTED.
    if match.started:
        asyncio.create_task(dispatch_game_started(match))
    else:
        previous = previous or live.waiting_like(match)
        if previous:
            live.follow(previous, match)
            await live.broadcast(previous, {"event": "NEXT", "match_id": match.id})
        # Une table déjà annoncée ne se réannonce pas, même si le jeu ou les
        # joueurs changent : le lien du salon mène toujours à la bonne partie.
        if previous and previous.told == "sent":
            match.told = "sent"
        asyncio.create_task(_invite(match))
    return live.to_dict(match)


async def _invite(match) -> None:
    """Le lien d'appel pour les joueurs, et le message au salon."""
    match.call = await call_of(match.players)
    if match.call:
        await live.tell_seats(match)
    if match.told is None:
        match.told = await dispatch_remote_invite(match)
        await live.tell_seats(match)


@router.get("/live/matches")
async def list_live_matches() -> list[dict]:
    # ponytail: no league filter server-side — 0-3 concurrent matches at
    # office scale, the dashboard intersects with its active league's players.
    return [live.to_dict(m) for m in live.list_matches()]


@router.get("/live/waiting")
async def list_waiting_matches(player: list[str] = Query(default=[], max_length=40)) -> list[dict]:  # noqa: B006, B008
    """Pour l'accueil du compteur : les parties à distance à rejoindre, avec
    l'appel de la ligue. `player` : ceux qui jouent sur cet appareil. Les parties
    d'une autre ligue que les leurs ne les regardent pas."""
    waiting = live.waiting_matches()
    if not waiting:
        return []  # presque toujours : l'accueil demande toutes les cinq secondes
    of = await leagues_by_player([*player, *(name for m in waiting for name in m.players)])

    def leagues(names: list[str]) -> set:
        return set().union(*(of.get(name, ()) for name in names))

    mine = leagues(player)
    return [
        {**live.to_dict(m), "call": m.call}
        for m in waiting
        if not mine or set(player) & set(m.players) or not (theirs := leagues(m.players)) or mine & theirs
    ]


@router.get("/live/matches/{match_id}")
async def get_live_match(match_id: str, include: str | None = Query(default=None)) -> dict:
    match = live.get_match(match_id)
    if match is None:
        raise HTTPException(404, "Live match not found (expired?)")
    return live.to_dict(match, include_chat=include == "chat")


@router.websocket("/ws/live/{match_id}")
async def live_room(
    websocket: WebSocket,
    match_id: str,
    role: str = Query(default=live.ROLE_SPECTATOR),
    # Répétable côté joueurs : plusieurs peuvent partager un téléphone.
    names: list[str] = Query(default=[], alias="name"),  # noqa: B008
    v: int = Query(default=1),
) -> None:
    match = live.get_match(match_id)
    # Un compteur gardé en cache d'avant la table partagée jouerait dans son
    # coin : pour lui la partie n'existe pas. Il est à jour à l'ouverture suivante.
    outdated = match is not None and match.remote and role == live.ROLE_PLAYER and v < 2
    if match is None or outdated:
        # Accept first: a refused handshake reaches the browser as a bare 1006.
        await websocket.accept()
        await websocket.close(code=4404)
        return
    if role not in (live.ROLE_PLAYER, live.ROLE_SPECTATOR):
        role = live.ROLE_SPECTATOR
    # Only listed players get the PLAYER role — everyone else watches. À distance,
    # un téléphone sans nom est dans la salle d'attente : il va choisir sa place.
    choosing = match.remote and not names
    if role == live.ROLE_PLAYER and not choosing and not set(names) & set(match.players):
        role = live.ROLE_SPECTATOR
    name = names[0] if names else "anonyme"

    await websocket.accept()
    if role == live.ROLE_PLAYER and match.next_id:
        # Un téléphone en veille quand les autres ont enchaîné : il les rejoint.
        await websocket.send_json({"event": "NEXT", "match_id": match.next_id})
        await websocket.close()
        return
    if role == live.ROLE_PLAYER:
        live.take_seats(match, websocket, names, force=True)
    else:
        match.spectator_sockets.add(websocket)
        fan = live.seat_fan(match, name)
        if fan is not None:
            fan["online"] = True
        # Players only ("3 personnes aux gradins") — keeps the joining
        # spectator's frame order deterministic: STATE first.
        await live.broadcast(
            match,
            {"event": "SPECTATORS", "match_id": match.id, "count": len(match.spectator_sockets)},
            to_spectators=False,
            respect_dnd=True,
        )

    # Snapshot so late joiners render immediately.
    state = live.to_dict(match, include_chat=role == live.ROLE_SPECTATOR)
    snapshot = {"event": "STATE", "match": {**state, "fans": match.fans, "chat": list(match.chat)}}
    if role == live.ROLE_PLAYER and match.remote:
        snapshot["table"] = _table(match)
    await websocket.send_json(snapshot)
    if role == live.ROLE_PLAYER and match.remote:
        await _seats_changed(match)

    try:
        while True:
            data = await websocket.receive_json()
            etype = data.get("event")

            if etype == "PING":  # a phone checking that the line still holds
                await websocket.send_json({"event": "PING"})

            elif etype == "CHAT_MESSAGE":
                await _relay_chat(match, websocket, role, name, data)

            elif role == live.ROLE_PLAYER and match.remote and etype == "SEATS":
                live.take_seats(match, websocket, data.get("names") or [])
                await _seats_changed(match)

            elif role == live.ROLE_PLAYER and match.remote and etype == "TABLE":
                if live.lay_table(match, data):
                    by = sorted(match.phones.get(websocket, ()))
                    await _to_other_phones(match, websocket, {**data, "match_id": match.id, "by": by})
                else:
                    await websocket.send_json({"event": "TABLE", "match_id": match.id, "reset": True, **_table(match)})

            elif role == live.ROLE_PLAYER and etype in live.PLAYER_EVENTS:
                sender = min(match.phones.get(websocket) or {name})
                live.apply_player_event(match, sender, data)
                # One phone can hold several players: the event may name the
                # actual thrower; fall back to the connection's identity.
                payload = {**data, "match_id": match.id, "player_id": data.get("player") or sender}
                if etype != "DND":  # private toggle, nothing to broadcast
                    # Game deltas go to everyone (players need the handover,
                    # spectators the show).
                    live.record(match, payload)
                    await live.broadcast(match, payload)

            elif role == live.ROLE_SPECTATOR and etype in live.SPECTATOR_EVENTS:
                if etype == "EMOTE":
                    if not live.check_emote(match, name):
                        continue
                    if name in match.fans:
                        match.fans[name]["throws"] += 1
                    emote = str(data.get("emote", ""))[:8]
                    # Players in Focus mode (DND) are skipped (12.2).
                    await live.broadcast(
                        match,
                        {"event": "EMOTE", "match_id": match.id, "sender_id": name, "emote": emote},
                        respect_dnd=True,
                    )
                    if live.register_emote(match):
                        await live.broadcast(
                            match, {"event": "CROWD_HYPE", "match_id": match.id}, to_players=False
                        )
                elif etype == "FAN":
                    fan = live.seat_fan(match, name)
                    if fan is None:
                        continue
                    fan["avatar"] = str(data.get("avatar") or "")[:16] or None
                    side = data.get("side")
                    if side in match.players and side != fan["side"] and not match.finished:
                        fan["side"] = side
                        payload = {"event": "SIDE", "match_id": match.id, "sender_id": name, "side": side}
                        live.record(match, payload)
                        await live.broadcast(match, payload, to_players=False)
                    await _broadcast_fan(match, name)
                elif etype == "BET":
                    if not live.place_bet(match, name):
                        continue
                    payload = {
                        "event": "BET",
                        "match_id": match.id,
                        "sender_id": name,
                        "choice": str(data.get("choice", ""))[:16],
                    }
                    live.record(match, payload)
                    await live.broadcast(match, payload, to_players=False)
            # Anything else: silently dropped (role segregation, 11.1).
    except WebSocketDisconnect:
        pass
    finally:
        if role == live.ROLE_PLAYER:
            match.phones.pop(websocket, None)
            if match.remote:
                await live.tell_seats(match)
            # Partie quittée sans fin de match : plus aucun joueur connecté
            # pendant 60 s (grâce pour les coupures réseau) -> on clôt, le
            # LiveCarousel ne doit pas afficher un match fantôme 2 h. Avant de
            # commencer, on attend plus : celui qui est passé sur le Meet revient.
            if not match.finished and not match.seated:
                waiting = match.remote and not match.started
                asyncio.create_task(_finish_if_abandoned(match, WAITING_GRACE_SECONDS if waiting else 60))
        else:
            match.spectator_sockets.discard(websocket)
            if name in match.fans:
                match.fans[name]["online"] = False
                await _broadcast_fan(match, name)


async def _relay_chat(match, websocket: WebSocket, role: str, name: str, data: dict) -> None:
    """Spectators heckle, players answer back: one chat, everyone reads it.
    A player in Focus mode still gets it: their screen stays quiet, but the
    history they open later is complete."""
    from_player = role == live.ROLE_PLAYER
    sender = name
    if from_player:
        # One phone can hold several players: the event says which one answers.
        # À distance, seulement parmi ceux qui jouent sur ce téléphone.
        seats = match.phones.get(websocket, set()) if match.remote else set(match.players)
        sender = data["player"] if data.get("player") in seats else min(seats, default=name)
    message = live.check_chat(match, sender, str(data.get("message", "")))
    if message is None:
        await websocket.send_json({"event": "CHAT_REJECTED", "reason": "rate_limit"})
        return
    fan = {} if from_player else match.fans.get(name, {})
    if fan:
        fan["messages"] += 1
    entry = {
        "sender_id": sender,
        "from_player": from_player,
        "avatar": fan.get("avatar"),
        "message": message,
        "timestamp": int(time.time()),
    }
    match.chat.append(entry)
    await live.broadcast(match, {"event": "CHAT_MESSAGE", "match_id": match.id, **entry})


def _table(match) -> dict:
    return {"id": match.table_id, "steps": match.steps}


async def _to_other_phones(match, phone: WebSocket, payload: dict) -> None:
    for other in list(match.phones):
        if other is not phone:
            await live._send(other, payload)


async def _seats_changed(match) -> None:
    """Tout le monde sait qui est là ; quand la table est pleine, ça commence."""
    if match.seated and not match.started:
        live.revive(match)  # fermée faute de monde, et quelqu'un revient l'attendre
    just_started = live.start_if_full(match)
    await live.tell_seats(match)
    if just_started:
        await live.broadcast(
            match, {"event": "MATCH_STARTED", "match_id": match.id, "started_at": match.started_at}
        )
        asyncio.create_task(dispatch_game_started(match))


async def _broadcast_fan(match, name: str) -> None:
    await live.broadcast(
        match,
        {"event": "FAN", "match_id": match.id, "name": name, **match.fans[name]},
    )


async def _finish_if_abandoned(match, grace_seconds: int) -> None:
    await asyncio.sleep(grace_seconds)
    if not match.finished and not match.seated:
        match.finished = True
        match.aborted = True
        match.touch()
        await live.broadcast(match, {"event": "MATCH_FINISHED", "match_id": match.id, "aborted": True})
        # Pas de message de clôture ici : perdre les sockets 60 s arrive pour
        # un téléphone en veille alors que la partie continue sur la table.
        # Le fil sera refermé par l'abandon explicite ou par l'inactivité de
        # 15 min, deux signaux qui, eux, ne trompent pas.
