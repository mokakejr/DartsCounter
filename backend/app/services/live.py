"""Live match registry + WebSocket rooms (Epics 11 / 12 / 14).

Matches here are EPHEMERAL: they exist only while people play/watch, the
durable record stays `POST /games` at the end. Everything lives in process
memory.
# ponytail: in-memory rooms — uvicorn runs a single worker (Dockerfile);
# move to Redis pub/sub only if we ever scale out.
"""

import time
import uuid
from collections import Counter, deque
from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket

ROLE_PLAYER = "player"
ROLE_SPECTATOR = "spectator"

# Events players may emit / spectators may emit.
PLAYER_EVENTS = {"DART_THROWN", "TURN_CHANGED", "SCORE_UPDATED", "MATCH_FINISHED", "MOMENT", "DND"}
SPECTATOR_EVENTS = {"EMOTE", "FAN", "BET"}  # CHAT_MESSAGE: both roles

# Le journal du match : ce qu'un spectateur doit rejouer pour tout savoir,
# même en arrivant en retard. Le serveur ne l'interprète pas.
LOGGED_EVENTS = {"DART_THROWN", "TURN_CHANGED", "SCORE_UPDATED", "MATCH_FINISHED", "MOMENT", "SIDE", "BET"}
LOG_MAX_EVENTS = 1500

CHAT_MAX_LEN = 60
CHAT_COOLDOWN_SECONDS = 3.0
# Le client attend déjà 1 s entre deux emotes : 0,8 s côté serveur ne gêne
# que les scripts qui contournent l'interface.
EMOTE_COOLDOWN_SECONDS = 0.8
# La jauge de hype : N emotes, tous spectateurs confondus, dans la fenêtre
# glissante -> la foule est en délire (CROWD_HYPE), puis un refroidissement.
HYPE_WINDOW_SECONDS = 10.0
HYPE_THRESHOLD = 8
HYPE_COOLDOWN_SECONDS = 30.0
MAX_FANS = 200
MATCH_TTL_SECONDS = 2 * 3600  # idle matches (suppression définitive)
STALE_AFTER_SECONDS = 15 * 60  # sans activité de JEU -> clôturé (réversible)
FINISHED_TTL_SECONDS = 3600  # keep the chat readable for the Vestiaire (14.3)
REMOTE_TTL_SECONDS = 12 * 3600  # à distance, le lien vaut pour toute la soirée


@dataclass
class LiveMatch:
    id: str
    mode: str
    players: list[str]
    remote: bool = False
    variant: str | None = None
    # Réglages de partie opaques (id de mode front, cibles Shanghai, numéros
    # Killer, vies, isCasual…) — posés à la création, relayés tels quels au
    # rejoignant via GET /live/matches/{id} et le snapshot STATE. Le serveur
    # ne les interprète jamais (même modèle que `detail`).
    options: dict | None = None
    created_at: float = field(default_factory=time.time)
    started_at: float | None = None
    # L'id de la partie une fois enregistrée : à distance, deux téléphones
    # peuvent l'envoyer, elle ne compte qu'une fois (POST /games est idempotent).
    game_id: str = field(default_factory=lambda: str(uuid.uuid4()))
    last_activity: float = field(default_factory=time.time)
    started: bool = False
    finished: bool = False
    # Clôture automatique (inactivité/abandon) — réversible : une reprise du
    # jeu ressuscite le match, contrairement à une vraie fin de partie.
    aborted: bool = False
    # Display state, fed by SCORE_UPDATED deltas — the server doesn't replay
    # game rules, clients are the source of truth (office trust model).
    scores: dict[str, int] = field(default_factory=dict)
    # Blob opaque par mode (ex: tableau des marques Cricket) — relayé tel
    # quel aux spectateurs, inclus dans le snapshot STATE des retardataires.
    detail: dict | None = None
    round: int = 1
    turn_player: str | None = None
    dart_index: int = 0
    dnd: set[str] = field(default_factory=set)
    chat: deque = field(default_factory=lambda: deque(maxlen=200))
    log: deque = field(default_factory=lambda: deque(maxlen=LOG_MAX_EVENTS))
    # Pseudo -> {avatar, side, online, messages, throws}. Reste après le
    # départ du spectateur : ses paris comptent toujours au classement.
    fans: dict[str, dict] = field(default_factory=dict)
    _last_chat: dict[str, float] = field(default_factory=dict)
    _last_emote: dict[str, float] = field(default_factory=dict)
    _emote_times: deque = field(default_factory=lambda: deque(maxlen=200))
    _last_hype: float = 0.0
    # Paris reçus depuis le dernier changement de tour, par spectateur.
    _bets: Counter = field(default_factory=Counter)
    # Un téléphone tient une ou plusieurs places (aucune : il choisit encore).
    phones: dict[WebSocket, set[str]] = field(default_factory=dict)
    spectator_sockets: set = field(default_factory=set)
    # À distance : l'appel de la ligue ({"url": None} si elle n'en a pas réglé), et
    # ce qu'est devenu le message au salon. Seuls les joueurs assis les reçoivent.
    call: dict | None = None
    told: str | None = None
    # À distance, la partie du moment quand la tablée a enchaîné (voir follow).
    next_id: str | None = None
    # À distance, la table telle que tous les téléphones l'affichent : l'état du
    # jeu à chaque étape, le dernier étant l'état présent. Le serveur ne le lit
    # pas ; il garantit seulement que tout le monde a le même (voir lay_table).
    steps: list[Any] = field(default_factory=list)
    table_id: str | None = None

    @property
    def seated(self) -> set[str]:
        return set().union(*self.phones.values())

    def touch(self) -> None:
        self.last_activity = time.time()


MATCHES: dict[str, LiveMatch] = {}


def create_match(
    mode: str,
    players: list[str],
    remote: bool = False,
    variant: str | None = None,
    options: dict | None = None,
) -> LiveMatch:
    match = LiveMatch(
        id=uuid.uuid4().hex[:12],
        mode=mode,
        variant=variant,
        options=options,
        players=players,
        remote=remote,
        started=not remote,  # local matches are live immediately; remote waits for everyone
        scores={p: 0 for p in players},
        turn_player=players[0] if players else None,
    )
    MATCHES[match.id] = match
    return match


def follow(old: LiveMatch, match: LiveMatch) -> None:
    """La même tablée enchaîne : `match` suit `old`. Un lien vaut pour toute la
    soirée, donc toutes les parties d'avant mènent désormais à celle-ci."""
    for m in MATCHES.values():
        if m is old or m.next_id == old.id:
            m.next_id = match.id
    if not old.finished:  # refaite avant d'avoir commencé
        old.finished = old.aborted = True


def waiting_like(match: LiveMatch) -> LiveMatch | None:
    """La partie à distance que celle-ci remplace : les mêmes joueurs, et pas
    encore commencée (mauvais réglage, on relance)."""
    same = (
        m for m in list_matches()
        if m is not match and m.remote and not m.started and set(m.players) == set(match.players)
    )  # fmt: skip
    return next(same, None)


def current(match: LiveMatch) -> LiveMatch:
    """La partie du moment pour cette tablée."""
    return MATCHES.get(match.next_id or "", match)


def get_match(match_id: str) -> LiveMatch | None:
    return MATCHES.get(match_id)


def list_matches() -> list[LiveMatch]:
    return [m for m in MATCHES.values() if not m.finished]


def waiting_matches() -> list[LiveMatch]:
    """Les parties à distance pas encore commencées, où il reste une place."""
    return [m for m in list_matches() if m.remote and not m.started and len(m.seated) < len(m.players)]


async def close_stale_matches() -> list[LiveMatch]:
    """Une partie qui ne bouge plus depuis 15 min est clôturée (elle sort
    du LiveCarousel, rien n'est enregistré — seul POST /games compte une
    partie). Le chat/emotes des spectateurs ne maintiennent PAS en vie :
    seule l'activité de jeu touche last_activity. Retourne les matchs clôturés."""
    closed: list[LiveMatch] = []
    now = time.time()
    for match in list(MATCHES.values()):
        if not match.finished and now - match.last_activity > STALE_AFTER_SECONDS:
            match.finished = True
            match.aborted = True
            await broadcast(
                match,
                {"event": "MATCH_FINISHED", "match_id": match.id, "aborted": True, "reason": "inactivity"},
            )
            closed.append(match)
    return closed


def purge_expired() -> int:
    now = time.time()

    def expired(m: LiveMatch) -> bool:
        ttl = REMOTE_TTL_SECONDS if m.remote else FINISHED_TTL_SECONDS if m.finished else MATCH_TTL_SECONDS
        return now - m.last_activity > ttl

    stale = [mid for mid, m in MATCHES.items() if expired(current(m))]
    for mid in stale:
        MATCHES.pop(mid, None)
    return len(stale)


def to_dict(match: LiveMatch, include_chat: bool = False) -> dict[str, Any]:
    data = {
        "id": match.id,
        "mode": match.mode,
        "variant": match.variant,
        "options": match.options,
        "players": match.players,
        "remote": match.remote,
        "started": match.started,
        "finished": match.finished,
        "aborted": match.aborted,
        "scores": match.scores,
        "round": match.round,
        "turn_player": match.turn_player,
        "dart_index": match.dart_index,
        "detail": match.detail,
        "seated": sorted(match.seated),
        "spectators": len(match.spectator_sockets),
        "created_at": match.created_at,
        "started_at": match.started_at,
        "game_id": match.game_id,
        "next": match.next_id,
    }
    if include_chat:
        data["chat"] = list(match.chat)
        data["fans"] = match.fans
        data["log"] = list(match.log)
    return data


def take_seats(match: LiveMatch, phone: WebSocket, names: Iterable[str], force: bool = False) -> None:
    """Qui joue sur ce téléphone. Une place prise ailleurs le reste, sauf quand
    un téléphone revient (`force`) : l'ancienne connexion peut être morte sans
    que le serveur le sache encore."""
    wanted = set(names) & set(match.players)
    for other, seats in match.phones.items():
        if other is phone:
            continue
        if force:
            seats -= wanted
        else:
            wanted -= seats
    match.phones[phone] = wanted


def start_if_full(match: LiveMatch) -> bool:
    """Everyone is seated: the remote match starts. True only the first time."""
    if match.started or not set(match.players) <= match.seated:
        return False
    match.started = True
    match.started_at = time.time()
    match.touch()
    return True


def lay_table(match: LiveMatch, event: dict) -> bool:
    """Un téléphone a joué, ou annulé. Sa table remplace la nôtre s'il est parti
    de la dernière ; sinon quelqu'un d'autre a joué entre-temps, et c'est à lui
    de repartir de l'état présent. `depth` : le nombre d'étapes avant celle-ci,
    plus petit après un retour en arrière."""
    if "state" not in event or not event.get("id") or event.get("base") != match.table_id:
        return False
    match.steps[max(int(event.get("depth", 0)), 0) :] = [event["state"]]
    match.table_id = event["id"]
    match.touch()
    revive(match)
    return True


def revive(match: LiveMatch) -> None:
    """Pause café > 15 min : le match auto-clôturé revit dès qu'on rejoue.
    (Une VRAIE fin de partie — aborted=False — reste définitive.)"""
    if match.finished and match.aborted:
        match.finished = False
        match.aborted = False


def check_chat(match: LiveMatch, sender: str, message: str) -> str | None:
    """Rate limit (1 msg / 3 s / sender) + length cap (14.4). Returns the
    sanitized message, or None if rejected."""
    now = time.time()
    if now - match._last_chat.get(sender, 0) < CHAT_COOLDOWN_SECONDS:
        return None
    message = message.strip()[:CHAT_MAX_LEN]
    if not message:
        return None
    match._last_chat[sender] = now
    return message


def check_emote(match: LiveMatch, sender: str) -> bool:
    """Rate limit par expéditeur. Les emotes ne touchent pas last_activity :
    seule l'activité de jeu maintient un match en vie."""
    now = time.time()
    if now - match._last_emote.get(sender, 0) < EMOTE_COOLDOWN_SECONDS:
        return False
    match._last_emote[sender] = now
    return True


def register_emote(match: LiveMatch) -> bool:
    """Ajoute une emote à la fenêtre glissante. True quand la foule vient de
    passer en délire (il faut alors diffuser CROWD_HYPE)."""
    now = time.time()
    match._emote_times.append(now)
    while match._emote_times and now - match._emote_times[0] > HYPE_WINDOW_SECONDS:
        match._emote_times.popleft()
    if len(match._emote_times) >= HYPE_THRESHOLD and now - match._last_hype > HYPE_COOLDOWN_SECONDS:
        match._last_hype = now
        return True
    return False


def record(match: LiveMatch, event: dict) -> None:
    """Ajoute un événement au journal rejoué par les spectateurs."""
    if event.get("event") in LOGGED_EVENTS:
        match.log.append({**event, "t": int(time.time())})


def seat_fan(match: LiveMatch, name: str) -> dict | None:
    """La place d'un spectateur dans les gradins, créée à son arrivée."""
    if name not in match.fans:
        if len(match.fans) >= MAX_FANS:
            return None
        match.fans[name] = {"avatar": None, "side": None, "online": True, "messages": 0, "throws": 0}
    return match.fans[name]


def place_bet(match: LiveMatch, name: str) -> bool:
    """Deux paris au plus par spectateur entre deux changements de tour : un sur
    le tour qui commence, un sur le suivant. Les clients rejouent le journal et
    tranchent eux-mêmes lequel compte."""
    if not match.started or match.finished or match._bets[name] >= 2:
        return False
    match._bets[name] += 1
    return True


def apply_player_event(match: LiveMatch, sender: str, event: dict) -> None:
    """Updates the display state from a player delta."""
    etype = event.get("event")
    match.touch()
    if etype in ("DART_THROWN", "SCORE_UPDATED", "TURN_CHANGED"):
        revive(match)
    if etype == "DART_THROWN":
        # One phone can hold several players: the event names the thrower.
        match.turn_player = event.get("player") or sender
        match.dart_index = int(event.get("dart_index", match.dart_index))
    elif etype == "TURN_CHANGED":
        match.turn_player = event.get("player") or match.turn_player
        match.dart_index = 0
        match.round = int(event.get("round", match.round))
        match._bets.clear()
    elif etype == "SCORE_UPDATED":
        scores = event.get("scores") or {}
        match.scores.update({str(k): int(v) for k, v in scores.items()})
        if "round" in event:
            match.round = int(event["round"])
        if "detail" in event:
            match.detail = event["detail"]
    elif etype == "MATCH_FINISHED":
        match.finished = True
        match.aborted = bool(event.get("aborted"))
        match.turn_player = None
    elif etype == "DND":
        if event.get("enabled"):
            match.dnd.add(sender)
        else:
            match.dnd.discard(sender)


# --- broadcasting -----------------------------------------------------------


async def _send(socket: WebSocket, payload: dict) -> None:
    try:
        await socket.send_json(payload)
    except Exception:
        pass  # dead socket — cleaned up on its own disconnect


async def broadcast(
    match: LiveMatch,
    payload: dict,
    to_players: bool = True,
    to_spectators: bool = True,
    respect_dnd: bool = False,
) -> None:
    if to_players:
        for phone, seats in list(match.phones.items()):
            if respect_dnd and seats & match.dnd:
                continue
            await _send(phone, payload)
    if to_spectators:
        for socket in list(match.spectator_sockets):
            await _send(socket, payload)


async def tell_seats(match: LiveMatch) -> None:
    """Chaque téléphone apprend quelles places il tient, et qui est là. Le lien
    d'appel est donné dès la salle d'attente, tant qu'il reste une place à prendre."""
    here = sorted(match.seated)
    waiting = len(here) < len(match.players)
    for phone, seats in list(match.phones.items()):
        seen = {"call": match.call, "told": match.told} if seats or waiting else {}
        await _send(phone, {"event": "SEATS", "match_id": match.id, "mine": sorted(seats), "here": here, **seen})
