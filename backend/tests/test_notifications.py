"""Les messages du salon : ce qui part, où, quand, et surtout ce qui ne part pas."""

import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qsl, urlsplit

import pytest

from app.core.db import async_session
from app.services import live, notifications, recap, rooms
from app.services.rooms import PARIS

ROOM = "https://chat.example/ligue"
# La toute première victoire fait toujours changer de rang : on part juste sous un palier.
WON = "Alice gagne et passe Or I."


async def _auth(client, name):
    resp = await client.post("/auth/signup", json={"name": name, "password": "hunter22"})
    assert resp.status_code == 201
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


async def _league(client, headers, members=(), name="Ligue", url=ROOM):
    league = (await client.post("/leagues", json={"name": name}, headers=headers)).json()
    for member in members:
        resp = await client.post("/leagues/join", json={"code": league["invite_code"]}, headers=member)
        assert resp.status_code == 200
    if url:
        await client.patch(f"/leagues/{league['id']}/webhook", json={"webhook_url": url}, headers=headers)
    return league


@pytest.fixture
async def team(client):
    """Alice, Bob et Chloé dans une ligue avec un salon ; Zoé n'en est pas."""
    who = {n: await _auth(client, n) for n in ("Alice", "Bob", "Chloé", "Zoé")}
    who["league"] = await _league(client, who["Alice"], [who["Bob"], who["Chloé"]])
    return who


@pytest.fixture
def play(client, clock):
    """Enregistre une partie lancée `ago` minutes plus tôt."""

    async def _play(players=("Alice", "Bob"), scores=None, winner="first", at=None, **extra):
        start = at or clock.now - timedelta(minutes=12)
        body = {
            "date": start.isoformat(), "mode": "Cricket", "duration": 600, "players": list(players),
            "scores": scores or [100 - 10 * i for i in range(len(players))],
            "winner": players[0] if winner == "first" else winner, **extra,
        }  # fmt: skip
        resp = await client.post("/games", json=body)
        assert resp.status_code == 201
        return resp.json()

    return _play


def _match(players=("Alice", "Bob"), mode="Cricket", options=None):
    return live.create_match(mode, list(players), options=options)


def _texts(fake):
    return [body.get("text") for _, body in fake.calls]


async def _run(job):
    async with async_session() as session:
        return await job(session)


# ─── Une partie finie ────────────────────────────────────────────────────────


async def test_result_lands_in_the_thread_of_the_day_with_its_poster(client, team, play, fake_httpx, clock, tmp_path):
    await play()

    [(url, body)] = fake_httpx.calls
    assert url.startswith(ROOM)
    assert body["text"] == WON
    assert body["thread"]["threadKey"] == f"dc-{team['league']['id']}-2026-06-16"
    image = body["cardsV2"][0]["card"]["sections"][0]["widgets"][0]["image"]["imageUrl"]
    svg = (tmp_path / "uploads" / "affiches" / image.rsplit("/", 1)[1]).read_text()
    assert "ALICE GAGNE" in svg and "Bob" in svg


@pytest.mark.parametrize(
    "game",
    [
        {"players": ("Alice", "Zoé")},  # un compte d'ailleurs
        {"players": ("Alice", "Bob", "Invité")},  # un invité sans compte
        {"players": ("Zoé", "Alice"), "winner": None},
        {"is_casual": True},
        {"players": ("Alice",), "mode": "Bob27"},
    ],
)
async def test_what_never_reaches_the_room(client, team, play, fake_httpx, game):
    await play(**game)
    assert fake_httpx.calls == []


async def test_a_member_who_left_is_an_outsider(client, team, play, fake_httpx):
    me = (await client.get("/players/me", headers=team["Bob"])).json()
    await client.delete(f"/leagues/{team['league']['id']}/members/{me['id']}", headers=team["Bob"])
    await play()
    assert fake_httpx.calls == []


async def test_a_retry_of_the_same_game_is_silent(client, team, play, fake_httpx):
    game_id = str(uuid.uuid4())
    await play(id=game_id)
    await play(id=game_id)
    assert len(fake_httpx.calls) == 1


async def test_tie(client, team, play, fake_httpx):
    await play(winner=None, scores=[50, 50])
    assert _texts(fake_httpx) == ["Égalité entre Alice et Bob."]


async def test_pseudo_is_shown_and_escaped(client, team, play, fake_httpx, tmp_path):
    await client.patch("/players/me", json={"display_name": "L&O <3"}, headers=team["Alice"])
    await play()
    assert _texts(fake_httpx) == ["L&O <3 gagne et passe Or I."]
    [poster] = (tmp_path / "uploads" / "affiches").glob("*.jpg")
    assert "L&amp;O &lt;3 GAGNE" in poster.read_text()


@pytest.mark.parametrize(
    ("now", "start"),
    [
        ((2026, 6, 16, 8, 50), (2026, 6, 16, 8, 30)),  # avant l'ouverture
        ((2026, 6, 16, 18, 45), (2026, 6, 16, 18, 31)),  # lancée après 18 h 30
        ((2026, 6, 17, 9, 30), (2026, 6, 16, 17, 0)),  # la veille, remontée par la file hors ligne
    ],
)
async def test_out_of_hours_is_silent(client, team, play, fake_httpx, clock, now, start):
    clock.at(*now)
    await play(at=datetime(*start, tzinfo=PARIS))
    assert fake_httpx.calls == []


async def test_only_one_highlight_streak(client, team, play, fake_httpx, tmp_path):
    for _ in range(3):
        await play(("Alice", "Bob", "Chloé"))
    shown = [p.read_text() for p in (tmp_path / "uploads" / "affiches").glob("*.jpg")]
    assert sum("3 VICTOIRES D’AFFILÉE" in s for s in shown) <= 1
    assert len(fake_httpx.calls) == 3


async def test_streak_ignores_games_played_outside_the_league(client, team, play):
    await play()
    await play(("Bob", "Zoé"))
    await play(("Zoé", "Alice"))
    await play()
    async with async_session() as session:
        [room] = await rooms.list_rooms(session)
        games = await recap.room_games(session, room)
    assert [set(g.names) for g in games] == [{"Alice", "Bob"}] * 2
    assert recap.streak(games, "Alice") == 2


async def test_new_number_one(client, team, play, fake_httpx):
    await play(("Bob", "Chloé"))
    await play(("Bob", "Alice"))
    fake_httpx.calls.clear()
    for _ in range(4):
        await play(("Alice", "Bob"))
    assert "Alice gagne et devient numéro 1." in _texts(fake_httpx)


# ─── La première partie du jour ──────────────────────────────────────────────


async def test_first_game_opens_the_day_once(client, team, play, fake_httpx, clock):
    match = _match()
    await notifications.dispatch_game_started(match, delay=0)
    await notifications.dispatch_game_started(_match(("Bob", "Chloé")), delay=0)
    await play()

    assert _texts(fake_httpx) == ["Alice et Bob lancent la journée. Les gradins sont ouverts.", WON]
    first, second = (body for _, body in fake_httpx.calls)
    assert first["thread"] == second["thread"]
    button = first["cardsV2"][0]["card"]["sections"][0]["widgets"][1]["buttonList"]["buttons"][0]
    assert button["onClick"]["openLink"]["url"].endswith(f"/watch/{match.id}")

    clock.now += timedelta(days=1)
    await notifications.dispatch_game_started(_match(), delay=0)
    assert len(fake_httpx.calls) == 3


async def test_remote_invite_carries_the_call_link(client, team, fake_httpx, clock):
    from app.services.leagues import call_of

    invite = notifications.dispatch_remote_invite
    def buttons(call):
        found = call[1]["cardsV2"][0]["card"]["sections"][0]["widgets"][1]["buttonList"]["buttons"]
        return {b["text"]: b["onClick"]["openLink"]["url"] for b in found}

    # Sans lien d'appel réglé, la partie s'annonce quand même.
    match = live.create_match("Cricket", ["Bob", "Chloé"], remote=True)
    assert await call_of(match.players) == {"url": None}  # la salle d'attente propose d'en ajouter un
    assert await invite(match) == "sent"
    assert [*buttons(fake_httpx.calls.pop())] == ["Rejoindre la partie", "Monter dans les gradins"]

    url, meet = f"/leagues/{team['league']['id']}/webhook", "https://meet.google.com/abc-defg-hij"
    saved = await client.patch(url, json={"call_url": meet}, headers=team["Alice"])
    assert (saved.json()["call_url"], saved.json()["webhook_url"]) == (meet, ROOM)
    assert await call_of(match.players) == {"url": meet}

    # Rien ne part, et on sait pourquoi.
    match = live.create_match("Cricket", ["Alice", "Bob"], remote=True)
    outsider = live.create_match("Cricket", ["Alice", "Zoé"], remote=True)
    assert (await invite(outsider), await call_of(outsider.players)) == ("outsider", None)
    friendly = live.create_match("Cricket", ["Alice", "Bob"], remote=True, options={"isCasual": True})
    assert await invite(friendly) == "friendly"
    now, clock.now = clock.now, clock.now.replace(hour=20)
    assert await invite(match) == "closed"
    clock.now = now
    assert fake_httpx.calls == []

    assert await invite(match) == "sent"
    assert await invite(match) == "sent"  # refaite dans la foulée : un seul message
    await notifications.dispatch_game_started(match, delay=0)  # et la partie qui commence
    assert _texts(fake_httpx) == ["Alice et Bob jouent à distance. Les gradins sont ouverts."]
    found = buttons(fake_httpx.calls[0])
    assert [*found] == ["Rejoindre la partie", "Rejoindre le Meet", "Monter dans les gradins"]
    assert found["Rejoindre la partie"].endswith(f"/lobby/{match.id}")
    assert found["Monter dans les gradins"].endswith(f"/watch/{match.id}")


async def test_remote_games_are_announced_even_late_in_the_day(client, team, play, fake_httpx):
    """La première du jour est déjà passée : une partie à distance a quand même ses gradins."""
    await play()
    fake_httpx.calls.clear()
    assert await notifications.dispatch_remote_invite(live.create_match("Cricket", ["Alice", "Bob"], remote=True)) == "sent"
    assert len(fake_httpx.calls) == 1


async def test_a_result_already_opened_the_day(client, team, play, fake_httpx):
    await play()
    await notifications.dispatch_game_started(_match(), delay=0)
    assert _texts(fake_httpx) == [WON]


async def test_starts_that_stay_silent(client, team, fake_httpx, clock):
    gone = _match()
    gone.aborted = gone.finished = True
    for match in (
        gone, _match(("Alice", "Zoé")), _match(("Alice",)), _match(mode="Bob's 27"), _match(options={"isCasual": True}),
    ):  # fmt: skip
        await notifications.dispatch_game_started(match, delay=0)
    clock.at(2026, 6, 16, 18, 30)
    await notifications.dispatch_game_started(_match(), delay=0)
    assert fake_httpx.calls == []


async def test_every_player_is_named(client, team, fake_httpx):
    await notifications.dispatch_game_started(_match(("Alice", "Bob", "Chloé")), delay=0)
    assert _texts(fake_httpx) == ["Alice, Bob et Chloé lancent la journée. Les gradins sont ouverts."]


# ─── Le bilan de 18 h 30 ─────────────────────────────────────────────────────


async def test_day_summary_is_the_last_message(client, team, play, fake_httpx, clock):
    await play()
    await play(("Bob", "Chloé"))
    await play(("Zoé", "Alice"))
    assert await _run(notifications.send_day_summaries) == 0  # il est 11 h
    clock.at(2026, 6, 16, 18, 30)
    assert await _run(notifications.send_day_summaries) == 1
    assert await _run(notifications.send_day_summaries) == 0
    assert _texts(fake_httpx)[-1].startswith("2 parties, et la journée d")
    assert "Zoé" not in str(fake_httpx.calls)

    await play(at=datetime(2026, 6, 16, 18, 10, tzinfo=PARIS))
    assert len(fake_httpx.calls) == 3


async def test_day_summary_waits_for_the_game_in_progress(client, team, play, fake_httpx, clock):
    await play()
    match, stranger, late = _match(), _match(("Alice", "Zoé")), _match(("Bob", "Chloé"))
    match.created_at = stranger.created_at = datetime(2026, 6, 16, 18, 20, tzinfo=PARIS).timestamp()
    late.created_at = datetime(2026, 6, 16, 18, 31, tzinfo=PARIS).timestamp()
    clock.at(2026, 6, 16, 18, 32)
    assert await _run(notifications.send_day_summaries) == 0
    await play(at=datetime(2026, 6, 16, 18, 20, tzinfo=PARIS))
    match.finished = True
    assert await _run(notifications.send_day_summaries) == 0  # le temps de l'enregistrer
    match.last_activity -= 120
    assert await _run(notifications.send_day_summaries) == 1
    assert _texts(fake_httpx) == [WON, "Alice gagne et passe Or II.", "2 parties, et la journée d’Alice."]


async def test_no_game_no_summary(client, team, fake_httpx, clock):
    clock.at(2026, 6, 16, 18, 30)
    await _run(notifications.send_day_summaries)
    assert fake_httpx.calls == []


# ─── Le vendredi ─────────────────────────────────────────────────────────────


async def test_week_recap(client, team, play, fake_httpx, clock, tmp_path):
    await play(at=datetime(2026, 6, 12, 15, 0, tzinfo=PARIS))  # avant le dernier vendredi 16 h
    await play(at=datetime(2026, 6, 12, 17, 0, tzinfo=PARIS))
    await play(("Bob", "Chloé"), at=datetime(2026, 6, 14, 15, 0, tzinfo=PARIS), duration=3900)
    await play(("Zoé", "Alice"), at=datetime(2026, 6, 15, 12, 0, tzinfo=PARIS), duration=9000)
    clock.at(2026, 6, 19, 16, 0)
    fake_httpx.calls.clear()
    assert await _run(notifications.send_week_recaps) == 1
    assert await _run(notifications.send_week_recaps) == 0

    [(url, body)] = fake_httpx.calls
    assert url == ROOM and "thread" not in body
    assert body["text"].startswith("La semaine d")
    drawn = max((tmp_path / "uploads" / "affiches").glob("*.jpg"), key=lambda p: p.stat().st_mtime_ns).read_text()
    assert ">1 H 15<" in drawn and ">10 MIN<" in drawn and ">1 H 05<" in drawn  # Bob, Alice, Chloé
    assert "ZOÉ" not in drawn and "2 H 30" not in drawn


async def test_empty_week_is_silent(client, team, fake_httpx, clock):
    clock.at(2026, 6, 19, 16, 0)
    assert await _run(notifications.send_week_recaps) == 0
    assert fake_httpx.calls == []


@pytest.mark.parametrize(("hour", "sent"), [(15, 0), (16, 1)])
async def test_friday_summary_only_if_someone_played_after_the_recap(client, team, play, fake_httpx, clock, hour, sent):
    clock.at(2026, 6, 19, 18, 30)
    await play(at=datetime(2026, 6, 19, hour, 30, tzinfo=PARIS))
    assert await _run(notifications.send_day_summaries) == sent


def test_week_bounds_run_from_friday_to_friday():
    friday = datetime(2026, 6, 19, 16, 0, tzinfo=PARIS)
    assert recap.week_bounds(friday) == (friday - timedelta(days=7), friday)
    assert recap.week_bounds(friday + timedelta(minutes=50)) == (friday - timedelta(days=7), friday)
    assert recap.week_bounds(friday - timedelta(minutes=1))[1] == friday - timedelta(days=7)


def test_summarize_week():
    def game(day, names, winner, delta, duration=600, mode="Cricket"):
        elo = {n: (10000, 10000 + d, d) for n, d in zip(names, [delta] + [-delta] * (len(names) - 1))}
        return recap.Played(str(day), datetime(2026, 6, day, 12, tzinfo=PARIS), mode, names, winner, duration, elo)

    games = [
        game(15, ["A", "B"], "A", 20), game(16, ["B", "A"], "B", 30, 1800), game(16, ["A", "B", "C"], "A", 50, mode="Shanghai"),
        game(17, ["A", "C"], "A", 10, mode="Shanghai"),
    ]  # fmt: skip
    data = recap.summarize_week(games, games, datetime(2026, 6, 12, 16, tzinfo=PARIS))
    assert (data["star"], data["delta"], data["wins"], data["games"], data["streak"]) == ("A", 50, 3, 4, 2)
    assert data["days"] == [("L", 1), ("M", 2), ("M", 1), ("J", 0), ("V", 0)]  # week-end vide : il disparaît
    assert data["duel"] == ("A", "B", 2, 1)
    assert data["coup"] == ("A", 50, ["B", "C"])
    assert data["longest"] == (1800, "B", ["B", "A"])
    assert recap.summarize_week([], games, datetime(2026, 6, 12, 16, tzinfo=PARIS)) is None


# ─── Les boutons ─────────────────────────────────────────────────────────────


async def test_who_plays_every_fifteen_minutes(client, team, fake_httpx, fake_redis):
    assert (await client.post("/players/ping", headers=team["Alice"])).status_code == 202
    again = await client.post("/players/ping", headers=team["Alice"])
    assert again.status_code == 429 and 0 < again.json()["detail"]["retry_after_seconds"] <= 900
    fake_redis.store = {k: v for k, v in fake_redis.store.items() if "ping" not in k}  # un quart d'heure plus tard
    assert (await client.post("/players/ping", headers=team["Alice"])).status_code == 202
    assert _texts(fake_httpx) == ["Alice cherche un adversaire."] * 2


async def test_who_plays_only_in_my_leagues(client, team, fake_httpx):
    await client.post("/players/ping", headers=team["Zoé"])
    assert fake_httpx.calls == []


@pytest.mark.parametrize(("when", "wait"), [((2026, 6, 16, 18, 30), 14.5), ((2026, 6, 17, 8, 0), 1)])
async def test_who_plays_waits_for_the_morning(client, team, fake_httpx, clock, when, wait):
    clock.at(*when)
    resp = await client.post("/players/ping", headers=team["Alice"])
    assert resp.status_code == 429
    assert resp.json()["detail"] == {"retry_after_seconds": int(wait * 3600), "closed": True}
    assert fake_httpx.calls == []


async def _event(client, team):
    """Alice écrase Bob : un événement dans le journal, visant Bob."""
    feed = (await client.get(f"/leagues/{team['league']['id']}/events", headers=team["Bob"])).json()
    return f"/leagues/{team['league']['id']}/events/{feed[0]['id']}"


async def test_provoke_once_a_day_face_to_face(client, team, play, fake_httpx, clock):
    await play(scores=[40, 0])
    event = await _event(client, team)
    fake_httpx.calls.clear()
    assert (await client.post(f"{event}/provoke", headers=team["Bob"])).status_code == 202
    assert (await client.post(f"{event}/provoke", headers=team["Bob"])).status_code == 429
    assert (await client.post(f"{event}/provoke", headers=team["Chloé"])).status_code == 202
    assert _texts(fake_httpx) == ["Bob veut sa revanche contre Alice.", "Chloé défie Bob."]
    clock.at(2026, 6, 16, 19)
    assert (await client.post(f"{event}/provoke", headers=team["Alice"])).json()["detail"]["closed"] is True


async def test_one_respect_per_person(client, team, play):
    await play(scores=[40, 0])
    event = await _event(client, team)
    for headers, count in ((team["Bob"], 1), (team["Bob"], 1), (team["Chloé"], 2)):
        assert (await client.post(f"{event}/respect", headers=headers)).json() == {"respect_count": count}


# ─── Les nouvelles du matin ──────────────────────────────────────────────────


async def test_challenge_from_launch_to_podium(client, team, fake_httpx, clock):
    clock.at(2026, 6, 15, 8, 0)
    created = await client.post(
        "/tournaments",
        json={
            "league_id": team["league"]["id"], "title": "Sprint 51",
            "starts_at": "2026-06-15T00:00:00+02:00", "ends_at": "2026-06-17T20:00:00+02:00",
        },
        headers=team["Alice"],
    )  # fmt: skip
    assert created.status_code == 201
    from app.models import TournamentEntry

    async with async_session() as session:
        for name, used, best in (("Alice", 3, 14), ("Bob", 1, 17), ("Zoé", 1, 9)):
            me = (await client.get("/players/me", headers=team[name])).json()
            session.add(
                TournamentEntry(
                    tournament_id=uuid.UUID(created.json()["id"]), player_id=uuid.UUID(me["id"]),
                    tickets_used=used, best_value=best, best_at=datetime.now(timezone.utc),
                )
            )  # fmt: skip
        await session.commit()
    async with async_session() as session:  # les arrivées dans la ligue ne sont pas le sujet ici
        [room] = await rooms.list_rooms(session)
        for p in room.members.values():
            await notifications.claim(room.key(f"welcome:{p.id}"))

    for when in ((15, 8, 50), (15, 9, 0), (15, 9, 10), (16, 9, 0), (17, 9, 0), (17, 9, 10), (17, 18, 40), (18, 9, 0), (19, 9, 0)):
        clock.at(2026, 6, *when)
        await _run(notifications.send_morning_news)
    assert _texts(fake_httpx) == [
        "Nouveau challenge : Sprint 51.",
        "Dernier jour pour Sprint 51.",
        "Sprint 51 est fini. Alice gagne avec 14 fléchettes.",  # Zoé a fait mieux, mais n'est pas de la ligue
    ]


async def test_champion_of_the_month(client, team, play, fake_httpx, clock):
    from datetime import date

    from app.models import Season
    from app.models.season import SeasonStanding

    async with async_session() as session:
        [room] = await rooms.list_rooms(session)
        season = Season(name="Août 2026", start_date=date(2026, 8, 1), end_date=date(2026, 8, 31), is_active=False)
        session.add(season)
        await session.flush()
        for i, name in enumerate(("Alice", "Bob"), 1):
            session.add(
                SeasonStanding(
                    season_id=season.id, league_id=room.league_id, player_id=room.members[name].id, position=i,
                    rating=11000 - i, games=12, wins=6, rank_label="Or III", is_champion=i == 1,
                )
            )  # fmt: skip
        await session.commit()
        for p in room.members.values():
            await notifications.claim(room.key(f"welcome:{p.id}"))
    for when in ((2026, 9, 1, 9, 0), (2026, 9, 1, 9, 10), (2026, 9, 2, 9, 0)):
        clock.at(*when)
        await _run(notifications.send_morning_news)
    assert _texts(fake_httpx) == ["Alice remporte le titre d’août."]


async def test_year_in_review_is_announced_once(client, team, play, fake_httpx, clock):
    # Décembre aussi : les parties sont d'après l'arrivée des membres, leur accueil est déjà parti.
    clock.at(2026, 12, 14, 9, 0)
    await play(at=datetime(2026, 6, 15, 12, 0, tzinfo=PARIS))
    fake_httpx.calls.clear()
    for when in ((2026, 12, 14, 9, 0), (2026, 12, 15, 8, 50), (2026, 12, 15, 9, 0), (2026, 12, 15, 9, 10), (2027, 1, 4, 9, 0), (2027, 2, 1, 9, 0)):
        clock.at(*when)
        await _run(notifications.send_morning_news)
    about = [body for _, body in fake_httpx.calls if "rétros" in body["text"]]
    assert [b["text"] for b in about] == ["Vos rétros 2026 sont là. Chacun la sienne, à regarder et à partager."]
    assert "thread" not in about[0]


async def test_year_in_review_needs_games(client, team, fake_httpx, clock):
    clock.at(2027, 1, 4, 9, 0)
    await _run(notifications.send_morning_news)
    assert not any("rétros" in body["text"] for _, body in fake_httpx.calls)


async def test_new_member_is_welcomed_once(client, team, fake_httpx, clock):
    clock.now = datetime.now(PARIS).replace(hour=12)
    async with async_session() as session:
        [room] = await rooms.list_rooms(session)
        for p in room.members.values():
            await notifications.claim(room.key(f"welcome:{p.id}"))
    await client.post("/leagues/join", json={"code": team["league"]["invite_code"]}, headers=team["Zoé"])
    await _run(notifications.send_morning_news)
    await _run(notifications.send_morning_news)
    assert _texts(fake_httpx) == ["Bienvenue à Zoé."]


# ─── Les salons ──────────────────────────────────────────────────────────────


async def test_global_address_serves_the_only_league(client, play, fake_httpx):
    await client.post("/webhooks", json={"target": "google_chat", "url": "https://chat.example/global"})
    alice, bob, zoe = [await _auth(client, n) for n in ("Alice", "Bob", "Zoé")]
    await _league(client, alice, [bob], url=None)
    await play()
    await play(("Alice", "Zoé"))
    assert _texts(fake_httpx) == [WON]

    await _league(client, zoe, [alice], name="Autre", url=None)  # deux ligues : on ne devine plus
    await play()
    assert len(fake_httpx.calls) == 1


async def test_two_leagues_sharing_an_address_get_one_copy(client, team, play, fake_httpx):
    await _league(client, team["Alice"], [team["Bob"]], name="Bis")
    await play()
    assert len(fake_httpx.calls) == 1


async def test_each_league_gets_its_own_games(client, team, play, fake_httpx):
    await _league(client, team["Zoé"], [team["Alice"]], name="Bis", url="https://chat.example/bis")
    await play(("Alice", "Zoé"))
    await play(("Alice", "Bob"))
    assert [(u.split("?")[0], t) for (u, _), t in zip(fake_httpx.calls, _texts(fake_httpx))] == [
        ("https://chat.example/bis", WON), (ROOM, "Alice gagne et passe Or II."),
    ]  # fmt: skip


async def test_a_broken_address_never_breaks_the_game(client, team, play, fake_httpx):
    fake_httpx.fail = True
    await play()


async def test_redis_down_means_silence_not_a_lost_game(client, team, play, fake_httpx, monkeypatch):
    class Down:
        def __getattr__(self, _):
            raise ConnectionError("redis")

    monkeypatch.setattr("app.services.once.redis_client", Down())
    await play()
    await notifications.dispatch_game_started(_match(), delay=0)
    assert fake_httpx.calls == []


async def test_a_poster_that_cannot_be_drawn_leaves_the_text(client, team, play, fake_httpx, monkeypatch):
    monkeypatch.setattr("app.services.posters.render", lambda *a: 1 / 0)
    await play()
    [(_, body)] = fake_httpx.calls
    assert body["text"] == WON and "cardsV2" not in body


async def test_discord_gets_the_same_poster(client, play, fake_httpx):
    alice, bob = [await _auth(client, n) for n in ("Alice", "Bob")]
    await _league(client, alice, [bob], url="https://discord.com/api/webhooks/1")
    await play()
    [(_, body)] = fake_httpx.calls
    assert body["content"] == WON and body["embeds"][0]["image"]["url"].endswith(".jpg")


async def test_league_test_button(client, team, fake_httpx):
    assert (await client.post(f"/leagues/{team['league']['id']}/webhook/test", headers=team["Alice"])).status_code == 202
    assert _texts(fake_httpx) == ["C’est branché. Les messages de Ligue arriveront ici."]


def test_threaded_url_preserves_existing_query_params():
    from app.services.targets.google_chat import _threaded_url

    url = _threaded_url("https://chat.googleapis.com/v1/spaces/AAA/messages?key=k1&token=t1")
    parsed = dict(parse_qsl(urlsplit(url).query))
    assert parsed["key"] == "k1"
    assert parsed["token"] == "t1"
    assert parsed["messageReplyOption"] == "REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD"


# ─── Les affiches ────────────────────────────────────────────────────────────


@pytest.mark.posters
async def test_posters_are_real_images(client, team, play, fake_httpx, tmp_path):
    from PIL import Image

    await play()
    [poster] = (tmp_path / "uploads" / "affiches").glob("*.jpg")
    assert Image.open(poster).size[0] == 1000


@pytest.mark.parametrize("count", [1, 3, 12, 14, 25])
def test_new_site_poster_forgets_nobody(count):
    from app.services.posters import draw
    from app.services.posters.kit import Who

    drawn = draw.new_site([Who(f"Pseudo{i:02d}", "knight", "#FF2D8A") for i in range(count)])
    assert all(f"PSEUDO{i:02d}" in drawn for i in range(count))


def test_every_opponent_is_on_the_result():
    from app.services.posters import draw
    from app.services.posters.kit import Who

    others = [(Who(f"Rival{i}", "mage", "#FF2D8A"), -i) for i in range(1, 8)]
    drawn = draw.result("Cricket", Who("Alice", "knight", "#FF2D8A"), 28, others)
    assert all(f">Rival{i}<" in drawn for i in range(1, 8))


# ─── Les annonces ────────────────────────────────────────────────────────────


async def test_new_site_goes_to_one_league_with_its_players_only(client, team, fake_httpx, tmp_path, monkeypatch):
    from app.core.config import get_settings

    # Zoé et Bob ont une autre ligue, avec son propre salon : elle ne reçoit rien, et Zoé n'apparaît pas.
    await _league(client, team["Zoé"], [team["Bob"]], name="Bis", url="https://chat.example/bis")
    await client.patch("/players/me", json={"display_name": "Lilou"}, headers=team["Chloé"])
    async with async_session() as session:
        with pytest.raises(RuntimeError):  # une adresse de développement, que Google ne pourrait pas ouvrir
            await notifications.send_new_site(session, "Ligue")
        monkeypatch.setattr(get_settings(), "public_api_url", "https://api.example")
        monkeypatch.setattr(get_settings(), "dashboard_url", "https://site.example")
        assert await notifications.send_new_site(session, "Inconnue") is None
        assert (await notifications.send_new_site(session, "Ligue", dry_run=True))[1:] == (3, False)
        assert fake_httpx.calls == []
        poster, count, sent = await notifications.send_new_site(session, " ligue ")
        assert (count, sent) == (3, True)

    [(url, body)] = fake_httpx.calls
    assert url == ROOM and "thread" not in body
    image, buttons = body["cardsV2"][0]["card"]["sections"][0]["widgets"]
    assert image["image"]["imageUrl"] == poster
    assert buttons["buttonList"]["buttons"][0]["onClick"]["openLink"]["url"] == "https://site.example/#/profile"
    drawn = (tmp_path / "uploads" / "affiches" / poster.rsplit("/", 1)[1]).read_text()
    assert all(n in drawn for n in ("ALICE", "BOB", "LILOU"))
    assert "CHLOÉ" not in drawn and "ZOÉ" not in drawn


def _announcement(**extra):
    from app.scripts.announce import build_event

    return build_event({"title": "🌵 Nouveau jeu : le Mexicain", "text": "Ligne 1\\nLigne 2", **extra})


async def test_announcement_reaches_global_and_every_league_once(client, fake_httpx):
    from app.core.db import async_session
    from app.services import notifications

    await client.post("/webhooks", json={"target": "google_chat", "url": "https://chat.example/global"})
    alice = await _auth(client, "Alice")
    for name, url in (
        ("Ligue A", "https://chat.example/global"),  # même espace que le global
        ("Ligue B", "https://chat.example/b"),
        ("Ligue C", "https://discord.com/api/webhooks/c"),
    ):
        league = (await client.post("/leagues", json={"name": name}, headers=alice)).json()
        await client.patch(f"/leagues/{league['id']}/webhook", json={"webhook_url": url}, headers=alice)

    async with async_session() as session:
        results = await notifications.announce(session, _announcement())

    assert results == {"google_chat": True, "ligue Ligue B": True, "ligue Ligue C": True}
    assert [u for u, _ in fake_httpx.calls] == [
        "https://chat.example/global",
        "https://chat.example/b",
        "https://discord.com/api/webhooks/c",
    ]


async def test_announcement_dry_run_sends_nothing(client, fake_httpx):
    from app.core.db import async_session
    from app.services import notifications

    await client.post("/webhooks", json={"target": "discord", "url": "https://discord.example/x"})
    async with async_session() as session:
        results = await notifications.announce(session, _announcement(), dry_run=True)

    assert results == {"discord": False}
    assert fake_httpx.calls == []


async def test_announcement_cards(fake_httpx):
    from app.services.targets.discord import DiscordTarget
    from app.services.targets.google_chat import GoogleChatTarget

    event = _announcement(subtitle="Classé + amical", button_url="https://counter.example")
    await GoogleChatTarget("https://chat.example/x").send(event)
    await DiscordTarget("https://discord.example/x").send(event)

    (_, chat), (_, discord) = fake_httpx.calls
    card = chat["cardsV2"][0]["card"]
    assert card["header"]["title"] == "🌵 Nouveau jeu : le Mexicain"
    assert card["header"]["subtitle"] == "Classé + amical"
    widgets = card["sections"][0]["widgets"]
    assert widgets[0]["textParagraph"]["text"] == "Ligne 1<br>Ligne 2"
    assert widgets[2]["buttonList"]["buttons"][0]["onClick"]["openLink"]["url"] == "https://counter.example"
    embed = discord["embeds"][0]
    assert embed["title"] == "🌵 Nouveau jeu : le Mexicain"
    assert "Ligne 1\nLigne 2" in embed["description"]
    assert "(https://counter.example)" in embed["description"]


def test_announce_script_decodes_the_workflow_payload():
    import base64
    import json

    from app.scripts.announce import _parse, build_event

    raw = {"title": "Titre", "subtitle": "", "text": "L'été\nà « Paris » 🎯", "button_text": "", "dry_run": True}
    payload, dry_run = _parse(["--b64", base64.b64encode(json.dumps(raw).encode()).decode()])
    event = build_event(payload)

    assert dry_run is True
    assert event.data["text"] == "L'été\nà « Paris » 🎯"
    assert "subtitle" not in event.data
    assert event.data["button"]["text"] == "OUVRIR L'APPLI"


def test_announce_script_requires_title_and_text():
    from app.scripts.announce import build_event

    with pytest.raises(ValueError):
        build_event({"title": "Titre", "text": "  "})


def test_announce_script_never_logs_webhook_urls(monkeypatch):
    """L'URL d'un webhook est un secret, et les logs du workflow Annonce sont
    publics : le logger de httpx (qui logue l'URL complète en INFO) est coupé."""
    import logging

    from app.scripts import announce

    async def fake_amain(payload, dry_run):
        return 0

    monkeypatch.setattr(announce, "_amain", fake_amain)
    with pytest.raises(SystemExit):
        announce.main(["--title", "T", "--text", "x", "--dry-run"])
    assert not logging.getLogger("httpx").isEnabledFor(logging.INFO)


SECRET_CHAT_URL = "https://chat.googleapis.com/v1/spaces/AAA/messages?key=KEY123&token=TOKEN456"


def test_announce_script_masks_webhook_urls_in_crash_traces(monkeypatch, capsys):
    import httpx

    from app.scripts import announce

    async def failing_amain(payload, dry_run):
        request = httpx.Request("POST", SECRET_CHAT_URL)
        response = httpx.Response(404, request=request)
        response.raise_for_status()

    monkeypatch.setattr(announce, "_amain", failing_amain)
    with pytest.raises(SystemExit) as exit_info:
        announce.main(["--title", "T", "--text", "x"])

    assert exit_info.value.code == 1
    err = capsys.readouterr().err
    assert "HTTPStatusError" in err and "<webhook masqué>" in err
    assert "TOKEN456" not in err and "KEY123" not in err


def test_announce_log_filter_masks_urls_in_messages_and_tracebacks():
    import logging
    import sys

    from app.scripts.announce import RedactWebhooks

    try:
        raise RuntimeError(f"Client error for url '{SECRET_CHAT_URL}'")
    except RuntimeError:
        exc_info = sys.exc_info()
    record = logging.LogRecord(
        "x", logging.ERROR, __file__, 1, "POST %s failed", ("https://discord.com/api/webhooks/1/DISCORDTOK",), exc_info
    )
    RedactWebhooks().filter(record)
    line = logging.Formatter().format(record)

    assert "DISCORDTOK" not in line and "TOKEN456" not in line
    assert line.count("<webhook masqué>") == 2
