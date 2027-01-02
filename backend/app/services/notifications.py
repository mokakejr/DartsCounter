"""Ce qui part dans le salon d'une ligue, et quand.

- 9 h : les nouvelles (challenge lancé, dernier jour, podium, champion du mois) ;
- la première partie du jour ouvre le fil : « Ça joue » ;
- une partie à distance s'annonce toujours, une fois par tablée, avec ses liens ;
- dans le fil : chaque partie finie, « Qui joue ? », « Revanche ? », les arrivées ;
- 18 h 30 : le bilan, dernier message du jour (il attend les parties en cours) ;
- vendredi 16 h : le récap de la semaine, seul message hors du fil.

Rien en dehors de 9 h - 18 h 30, rien les jours sans partie ni nouvelle, et
jamais de partie amicale, solo ou jouée avec quelqu'un d'extérieur à la ligue.
"""

import asyncio
import functools
import logging
import time as clock
from datetime import datetime, time, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.core.db import async_session
from app.models import Game, GamePlayer, League, LeagueMember, Player, Season, Tournament, TournamentEntry
from app.models.game import SOLO_MODES
from app.models.season import SeasonStanding
from app.schemas.game import GameRead
from app.services import achievements as achievements_service
from app.services import games as games_service
from app.services import live as live_service
from app.services import recap, rooms
from app.services.elo import rank_for_rating
from app.services.elo_config import get_engine_config
from app.services.once import DAY, claim, claimed
from app.services.posters import draw, publish
from app.services.posters.kit import Who, of, rank_name, signed
from app.services.recap import mode_label
from app.services.rooms import CLOSES, PARIS, Room
from app.services.targets import NotificationTarget, load_targets, target_for_url
from app.services.targets.base import GameEvent

logger = logging.getLogger(__name__)


def _in_background(task):
    """Un message raté (salon injoignable, Redis en panne) se lit dans les logs, jamais au compteur."""

    @functools.wraps(task)
    async def run(*args, **kwargs):
        try:
            return await task(*args, **kwargs)
        except Exception:
            logger.exception("%s failed", task.__name__)

    return run


# Une partie lancée par erreur et quittée dans la foulée ne doit jamais
# atterrir dans le salon : on laisse passer ce délai avant d'annoncer, puis on
# vérifie que la partie tourne toujours.
ANNOUNCE_DELAY_SECONDS = 30
# Une invitation à distance ne se répète pas avant ce délai, pour les mêmes joueurs (en secondes).
INVITE_EVERY = 5 * 60
# Le temps qu'une partie qui vient de finir soit enregistrée avant le bilan.
SAVE_MARGIN_SECONDS = 60
# Le bilan n'attend pas une partie au-delà de cette heure.
LAST_CALL = time(20, 30)
RECAP_AT = time(16, 0)

# Le front envoie au registre live le LIBELLÉ du mode (PlaySetup.jsx), pas la
# clé stockée en base — il faut couvrir les deux pour filtrer le solo.
_SOLO_MODE_NAMES = SOLO_MODES | {mode_label(m) for m in SOLO_MODES}
MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
          "septembre", "octobre", "novembre", "décembre"]  # fmt: skip


def _site(path: str = "/") -> str:
    return f"{get_settings().dashboard_url}/#{path}"


def _and(names: list[str]) -> str:
    return names[0] if len(names) == 1 else f"{', '.join(names[:-1])} et {names[-1]}"


def who_in(room: Room, name: str) -> Who:
    """Un joueur de la ligue, prêt à dessiner."""
    return Who.of(room.members[name])


# ═══ La première partie du jour ═══
def should_announce_start(match) -> bool:
    return (
        len(match.players) > 1
        and match.mode not in _SOLO_MODE_NAMES
        and not (match.options or {}).get("isCasual")
    )


@_in_background
async def dispatch_game_started(match, delay: float | None = None) -> None:
    """« Ça joue » : une fois par jour et par ligue. Tourne en tâche de fond.
    `delay` est résolu à l'appel pour que les tests puissent s'en passer."""
    if not should_announce_start(match):
        return
    await asyncio.sleep(ANNOUNCE_DELAY_SECONDS if delay is None else delay)
    now = rooms.now_paris()
    if match.finished or match.aborted or not rooms.is_open(now):
        return
    try:
        async with async_session() as session:
            for room in await rooms.rooms_of(session, match.players):
                if not await claim(room.key(f"play:{now.date()}")):
                    continue
                players = [who_in(room, n) for n in match.players]
                await room.send(
                    f"{_and([w.name for w in players])} lancent la journée. Les gradins sont ouverts.",
                    await publish(draw.playing, players),
                    ("Monter dans les gradins", f"{get_settings().counter_url}/watch/{match.id}"),
                    day=now.date(),
                )
    except Exception:
        # Une annonce ratée ne doit jamais casser la partie en cours.
        logger.exception("Game-start announcement failed for live match %s", match.id)


@_in_background
async def dispatch_remote_invite(match) -> str | None:
    """Une partie à distance attend ses joueurs : le lien pour la rejoindre,
    celui de l'appel si la ligue en a un, et les gradins pour les autres. Une
    fois par tablée : tout ce qu'elle joue ensuite est au bout du même lien.

    Retourne ce que la salle d'attente en dit : `sent`, ou pourquoi rien n'est
    parti (`friendly`, `closed`, `outsider`) ; None s'il n'y a rien à dire."""
    now = rooms.now_paris()
    told = None
    async with async_session() as session:
        every = await rooms.list_rooms(session)
        mine = rooms.once_each(r for r in every if r.covers(match.players))
        if not mine:
            return "outsider" if any(r.members.keys() & set(match.players) for r in every) else None
        if not should_announce_start(match):
            return "friendly"
        if not rooms.is_open(now):
            return "closed"
        for room in mine:
            if not await claim(room.key(f"remote:{'|'.join(sorted(match.players))}"), days=INVITE_EVERY / DAY):
                told = "sent"  # à l'instant, et ce lien-là mène aussi à cette partie
                continue
            await claim(room.key(f"play:{now.date()}"))  # elle vaut aussi « la première du jour »
            players = [who_in(room, n) for n in match.players]
            url, call = get_settings().counter_url, room.call_url
            buttons = [("Rejoindre la partie", f"{url}/lobby/{match.id}")]
            if call:
                buttons.append(("Rejoindre le Meet" if "//meet.google.com/" in call else "Rejoindre l’appel", call))
            sent = await room.send(
                f"{_and([w.name for w in players])} jouent à distance. Les gradins sont ouverts.",
                await publish(draw.playing, players, "À distance"),
                *buttons,
                ("Monter dans les gradins", f"{url}/watch/{match.id}"),
                day=now.date(),
            )
            told = "sent" if sent else told
    return told


# ═══ Une partie finie ═══
def should_announce_finish(game: GameRead) -> bool:
    return len(game.players) > 1 and game.mode not in SOLO_MODES and not game.is_casual


@_in_background
async def dispatch_game_finished(game: GameRead) -> None:
    """Runs as a FastAPI BackgroundTask, after the response is already sent —
    opens its own session since the request's (Depends(get_db)) is closed by
    then."""
    if not should_announce_finish(game):
        return
    async with async_session() as session:
        all_games = await games_service.list_all_games_raw(session)
        await _write_league_log(session, game, all_games)
        names = [p.name for p in game.players]
        now, start = rooms.now_paris(), game.date.astimezone(PARIS)
        # Le bilan clôt la journée : une partie lancée après l'heure, ou un
        # résultat remonté le lendemain par la file hors ligne, reste muet.
        if start.date() != now.date() or now.time() < rooms.OPENS or start.time() >= CLOSES:
            return
        for room in await rooms.rooms_of(session, names):
            if await claimed(room.key(f"day:{now.date()}")):
                continue
            await claim(room.key(f"play:{now.date()}"))  # le fil est ouvert : plus de « Ça joue » aujourd'hui
            await _send_result(session, room, game, all_games, now)


async def _write_league_log(session: AsyncSession, game: GameRead, all_games: list[dict]) -> None:
    """Le journal de la ligue sur le site. Un raté n'empêche pas le message."""
    try:
        from app.services.league_events import generate_events_for_game

        names = [p.name for p in game.players]
        players = {p.name: p for p in (await session.execute(select(Player).where(Player.name.in_(names)))).scalars()}
        await generate_events_for_game(session, game, all_games, await _elo_of(session, game), players)
    except Exception:
        logger.exception("League feed event generation failed for game %s", game.id)


async def _elo_of(session: AsyncSession, game: GameRead) -> dict[str, dict]:
    from app.models import EloHistory
    from app.models.elo import GLOBAL_SCOPE

    rows = await session.execute(
        select(Player.name, EloHistory.elo_before, EloHistory.elo_after, EloHistory.delta)
        .join(Player, Player.id == EloHistory.player_id)
        .where(EloHistory.game_id == game.id, EloHistory.scope == GLOBAL_SCOPE)
    )
    return {name: {"before": before, "after": after, "delta": delta} for name, before, after, delta in rows}


async def _send_result(session: AsyncSession, room: Room, game: GameRead, all_games: list[dict], now: datetime) -> None:
    history = await recap.room_games(session, room)
    played = next((g for g in history if g.id == str(game.id)), None)
    if played is None:
        return

    def delta(name: str) -> int | None:
        return played.delta(name) if played.elo else None

    others = sorted((n for n in played.names if n != played.winner), key=lambda n: -played.delta(n))
    if played.winner is None:
        await room.send(
            f"Égalité entre {_and([who_in(room, n).name for n in others])}.",
            await publish(draw.tie, game.mode, [(who_in(room, n), delta(n)) for n in others]),
            day=now.date(),
        )
        return
    fact = await _highlight(session, room, played, history, achievements_service.newly_unlocked_per_player(all_games, played.id))
    winner = who_in(room, played.winner)
    text = f"{winner.name} bat {_and([who_in(room, n).name for n in others])}."
    if fact and fact["kind"] in ("rank", "first"):
        text = f"{winner.name} gagne et {'passe ' + fact['value'] if fact['kind'] == 'rank' else 'devient numéro 1'}."
    await room.send(
        text,
        await publish(draw.result, game.mode, winner, delta(played.winner), [(who_in(room, n), delta(n)) for n in others], fact),
        day=now.date(),
    )


async def _highlight(
    session: AsyncSession, room: Room, game: recap.Played, history: list[recap.Played], trophies: dict[str, list[dict]]
) -> dict | None:
    """Un seul fait marquant : numéro 1, puis rang, puis série, puis trophée."""
    from app.services.stats import get_leaderboard

    if game.winner in game.elo:
        board = [r for r in await get_leaderboard(session, league_id=room.league_id) if r.is_active and r.games > 0]
        if len(board) > 1 and board[0].name == game.winner:
            before = max(board, key=lambda r: r.elo - game.delta(r.name))
            if before.name != game.winner and len(board) > 2:
                return {"kind": "first", "value": 1, "title": "Nouveau numéro 1", "sub": f"Devant {who_in(room, before.name).name}"}
        was, now, _ = game.elo[game.winner]
        config = await get_engine_config(session)
        if (rank := rank_for_rating(now, config)) != rank_for_rating(was, config) and now > was:
            return {"kind": "rank", "value": rank_name(rank), "title": f"Passe {rank_name(rank)}"}
    if (n := recap.streak(history, game.winner)) >= 3:
        return {"kind": "streak", "value": n, "title": f"{n} victoires d’affilée"}
    for name in [game.winner, *(n for n in game.names if n != game.winner)]:
        if won := trophies.get(name):
            sub = won[0]["desc"] if name == game.winner else f"Pour {who_in(room, name).name}"
            return {"kind": "trophy", "value": won[0]["id"], "title": won[0]["name"], "sub": sub}
    return None


# ═══ Le bilan du jour ═══
def _still_playing(room: Room, now: datetime) -> bool:
    """Une partie de la ligue lancée avant l'heure tourne encore, ou vient de finir."""
    closing = datetime.combine(now.date(), CLOSES, PARIS).timestamp()
    return any(
        should_announce_start(m)
        and room.covers(m.players)
        and m.created_at < closing
        and not m.aborted
        and (not m.finished or clock.time() - m.last_activity < SAVE_MARGIN_SECONDS)
        for m in live_service.MATCHES.values()
    )


async def send_day_summaries(session: AsyncSession) -> int:
    """Toutes les deux minutes à partir de 18 h 30, jusqu'à ce que chaque ligue ait son bilan."""
    now = rooms.now_paris()
    if not CLOSES <= now.time() < time(21, 0):
        return 0
    sent = 0
    for room in await rooms.list_rooms(session):
        if now.time() < LAST_CALL and _still_playing(room, now):
            continue
        if not await claim(room.key(f"day:{now.date()}")):
            continue
        midnight = datetime.combine(now.date(), time(0), PARIS)
        games = await recap.room_games(session, room, midnight, midnight + timedelta(days=1))
        # Le vendredi, le récap est déjà passé : un bilan seulement si on a rejoué depuis.
        if now.weekday() == 4 and not any(g.start.time() >= RECAP_AT for g in games):
            continue
        if games:
            await _send_day(session, room, games, now)
            sent += 1
    return sent


async def _send_day(session: AsyncSession, room: Room, games: list[recap.Played], now: datetime) -> None:
    table = recap.totals(games)
    name, best = table[0]
    who = who_in(room, name)
    config = await get_engine_config(session)
    seen = [g.elo[name] for g in games if name in g.elo]
    rank = None
    if seen and seen[-1][1] > seen[0][0]:
        after = rank_for_rating(seen[-1][1], config)
        rank = rank_name(after) if after != rank_for_rating(seen[0][0], config) else None
    rows = [(who_in(room, n), t.wins, t.games, t.delta) for n, t in table]
    count = "1 partie" if len(games) == 1 else f"{len(games)} parties"
    await room.send(
        f"{count}, et la journée {of(who.name)}.",
        await publish(draw.day, recap.WEEKDAYS[now.weekday()], who, best.delta, rank, rows),
        ("Voir le classement", _site()),
        day=now.date(),
    )


# ═══ Le vendredi ═══
async def send_week_recaps(session: AsyncSession) -> int:
    """Vendredi 16 h : la semaine de la ligue, dans le salon."""
    now, sent = rooms.now_paris(), 0
    start, end = recap.week_bounds(now)
    for room in await rooms.list_rooms(session):
        history = await recap.room_games(session, room, end=end)
        data = recap.summarize_week([g for g in history if g.start >= start], history, start)
        if data is None or not await claim(room.key(f"week:{end.date()}"), days=8):
            continue
        star = who_in(room, data["star"])
        await room.send(
            f"La semaine {of(star.name)} : {signed(data['delta'])}.",
            await publish(draw.week, _drawable(room, data)),
            ("Voir la ligue", _site()),
        )
        sent += 1
    return sent


def _drawable(room: Room, data: dict) -> dict:
    """Les noms de comptes deviennent des persos et des pseudos."""
    out = {**data, "star": who_in(room, data["star"])}
    out["rows"] = [(who_in(room, n), t.seconds, t.wins, t.games, t.delta) for n, t in data["table"]]
    if duel := data.get("duel"):
        out["duel"] = (who_in(room, duel[0]), who_in(room, duel[1]), duel[2], duel[3])
    if coup := data.get("coup"):
        name, delta, losers = coup
        who = who_in(room, name)
        out["coup"] = (who, delta, f"{who.name} contre {_and([who_in(room, n).name for n in losers])}")
    if longest := data.get("longest"):
        seconds, winner, names = longest
        by = f"gagnée par {who_in(room, winner).name}" if winner else _and([who_in(room, n).name for n in names])
        out["longest"] = (seconds, by)
    return out


# ═══ Les nouvelles du matin ═══
async def send_morning_news(session: AsyncSession) -> None:
    """Passe régulièrement tant que le salon est ouvert ; chaque nouvelle ne part qu'une fois."""
    now = rooms.now_paris()
    if not rooms.is_open(now):
        return
    for room in await rooms.list_rooms(session):
        await _champion_news(session, room, now)
        await _challenge_news(session, room, now)
        await _late_arrivals(session, room, now)
        await _year_news(session, room, now)


async def _year_news(session: AsyncSession, room: Room, now: datetime) -> None:
    """Les rétros sont prêtes : une fois par an, tant que la page Ligue les met en avant
    (mêmes dates que pwa-dashboard/src/lib/year.js)."""
    if not (now.month == 1 or (now.month == 12 and now.day > 14)):
        return
    year = now.year - (now.month == 1)
    start, end = datetime(year, 1, 1, tzinfo=PARIS), datetime(year + 1, 1, 1, tzinfo=PARIS)
    rows = await session.execute(
        select(Player.name)
        .join(GamePlayer, GamePlayer.player_id == Player.id)
        .join(Game, Game.id == GamePlayer.game_id)
        .where(Game.date >= start, Game.date < end)
        .group_by(Player.name)
        .order_by(func.count().desc(), Player.name)
    )
    played = [name for name in rows.scalars() if name in room.members]
    if not played or not await claim(room.key(f"year:{year}"), days=60):
        return
    await room.send(
        f"Vos rétros {year} sont là. Chacun la sienne, à regarder et à partager.",
        await publish(draw.years, year, [who_in(room, n) for n in played]),
        ("Voir ma rétro", _site()),
    )


async def _challenge_news(session: AsyncSession, room: Room, now: datetime) -> None:
    recent = timedelta(hours=36)
    challenges = (
        await session.execute(
            select(Tournament)
            .where(Tournament.league_id == room.league_id, Tournament.starts_at <= now, Tournament.ends_at > now - recent)
            .options(selectinload(Tournament.entries).selectinload(TournamentEntry.player))
        )
    ).scalars().all()
    from app.services.tournaments import _leaderboard, rules_of, worth

    for t in challenges:
        entries = [e for e in t.entries if e.player.name in room.members]
        ranked = [e for e in _leaderboard(t) if e in entries]
        if t.ends_at <= now:
            if ranked and await claim(f"challenge:{t.id}:podium", days=60):
                first = who_in(room, ranked[0].player.name)
                await room.send(
                    f"{t.title} est fini. {first.name} gagne avec {worth(t, ranked[0].best_value)}.",
                    await publish(draw.podium, f"{first.name} gagne", [(who_in(room, e.player.name), e.best_value) for e in ranked[:3]]),
                    ("Voir le classement", _site("/tournois")), day=now.date(),
                )  # fmt: skip
            continue
        closing = datetime.combine(now.date() + timedelta(days=1), rooms.OPENS, PARIS)
        if t.ends_at <= closing and t.starts_at.astimezone(PARIS).date() < now.date():
            if await claim(f"challenge:{t.id}:last", days=60):
                lead = f"{who_in(room, ranked[0].player.name).name} mène avec {worth(t, ranked[0].best_value)}." if ranked else None
                waiting = [who_in(room, e.player.name) for e in entries if e.tickets_used < t.max_tickets]
                await room.send(
                    f"Dernier jour pour {t.title}.", await publish(draw.challenge_last_day, t.title, lead, waiting),
                    ("Voir le challenge", _site("/tournois")), day=now.date(),
                )  # fmt: skip
        elif t.starts_at > now - recent and await claim(f"challenge:{t.id}:open", days=60):
            days = max(1, round((t.ends_at - t.starts_at) / timedelta(days=1)))
            await room.send(
                f"Nouveau challenge : {t.title}.",
                await publish(draw.challenge_open, t.title, rules_of(t)["text"], f"{days} jour{'s' * (days > 1)}", t.max_tickets),
                ("Voir le challenge", _site("/tournois")), day=now.date(),
            )  # fmt: skip


async def _champion_news(session: AsyncSession, room: Room, now: datetime) -> None:
    """Le champion du mois écoulé, dans les trois premiers jours du suivant."""
    rows = (
        await session.execute(
            select(SeasonStanding, Season)
            .join(Season, Season.id == SeasonStanding.season_id)
            .where(
                SeasonStanding.league_id == room.league_id,
                Season.is_active.is_(False),
                Season.end_date < now.date(),
                Season.end_date >= now.date() - timedelta(days=3),
            )
            .options(selectinload(SeasonStanding.player))
            .order_by(SeasonStanding.position)
        )
    ).all()
    rows = [(s, season) for s, season in rows if s.player.name in room.members]
    champion = next((s for s, _ in rows if s.is_champion), None)
    if champion is None or not await claim(room.key(f"champion:{rows[0][1].id}"), days=60):
        return
    month = MONTHS[rows[0][1].end_date.month - 1]
    of_month = of(month)
    who = who_in(room, champion.player.name)
    others = [(who_in(room, s.player.name), s.rating) for s, _ in rows if s is not champion][:2]
    await room.send(
        f"{who.name} remporte le titre {of_month}.",
        await publish(draw.champion, of_month, who, champion.rating, rank_name(champion.rank_label), others),
        ("Voir les saisons", _site("/palmares")), day=now.date(),
    )  # fmt: skip


# ═══ Les joueurs ═══
async def _late_arrivals(session: AsyncSession, room: Room, now: datetime) -> None:
    """Ceux qui viennent de rejoindre la ligue, y compris pendant que le salon dormait."""
    since = now - timedelta(hours=16)
    rows = await session.execute(
        select(Player)
        .join(LeagueMember, LeagueMember.player_id == Player.id)
        .where(LeagueMember.league_id == room.league_id, LeagueMember.is_active.is_(True), LeagueMember.joined_at >= since)
    )
    for player in rows.scalars():
        await welcome(session, room, player)


async def welcome(session: AsyncSession, room: Room, player: Player) -> None:
    from app.models.elo import GLOBAL_SCOPE, PlayerRating

    if player.name not in room.members or not await claim(room.key(f"welcome:{player.id}"), days=365):
        return
    rating = await session.scalar(
        select(PlayerRating.rating).where(PlayerRating.player_id == player.id, PlayerRating.scope == GLOBAL_SCOPE)
    )
    start = round(rating if rating is not None else (await get_engine_config(session)).starting_rating)
    who = Who.of(player)
    label = "Elo de départ" if rating is None else "Elo"
    await room.send(f"Bienvenue à {who.name}.", await publish(draw.welcome, who, start, label), day=rooms.now_paris().date())


async def send_who_plays(session: AsyncSession, player: Player) -> None:
    who = Who.of(player)
    image = await publish(draw.who_plays, who)
    for room in await rooms.rooms_of(session, [player.name]):
        await room.send(
            f"{who.name} cherche un adversaire.", image, ("Ouvrir le compteur", get_settings().counter_url),
            day=rooms.now_paris().date(),
        )  # fmt: skip


async def send_provocation(session: AsyncSession, room: Room, player: Player, rival: Player | None) -> None:
    who = Who.of(player)
    button = ("Ouvrir le compteur", get_settings().counter_url)
    if rival is None or rival.name not in room.members:
        await room.send(f"{who.name} défie la ligue.", await publish(draw.challenge_player, who), button, day=rooms.now_paris().date())
        return
    other = Who.of(rival)
    wins = recap.face_to_face(await recap.room_games(session, room), player.name, rival.name)
    await room.send(
        f"{who.name} veut sa revanche contre {other.name}." if wins[0] < wins[1] else f"{who.name} défie {other.name}.",
        await publish(draw.rematch, who, other, *wins), button, day=rooms.now_paris().date(),
    )  # fmt: skip


# ═══ Les annonces ═══
async def send_new_site(session: AsyncSession, league: str, dry_run: bool = False) -> tuple[str, int, bool] | None:
    """L'annonce du nouveau site, dans le salon d'UNE ligue, avec ses joueurs et personne d'autre.

    Rend (adresse de l'affiche, nombre de joueurs, envoyée ?), ou None si cette ligue n'a pas de salon."""
    wanted = league.strip().casefold()
    found = [r for r in await rooms.list_rooms(session) if r.name.strip().casefold() == wanted]
    if len(found) != 1:
        return None
    [room] = found
    people = [Who.of(p) for p in sorted(room.members.values(), key=lambda p: (p.display_name or p.name).lower())]
    poster = await publish(draw.new_site, people)
    if poster is None or "localhost" in poster + _site(""):
        raise RuntimeError("Affiche impossible à dessiner, ou PUBLIC_API_URL / DASHBOARD_URL à régler.")
    sent = not dry_run and await room.send(
        "Le site a fait peau neuve. Tout le monde a son perso : à toi de choisir le tien.",
        poster,
        ("Choisir mon perso", _site("/profile")),
    )
    return poster, len(people), sent


async def announcement_targets(session: AsyncSession) -> dict[str, NotificationTarget]:
    """Tous les canaux de l'appli, pour une annonce qui concerne tout le
    monde (nouveau jeu...) : les cibles globales puis le webhook de chaque
    ligue, dédoublonnés par URL (une ligue qui partage l'espace Chat global
    ne reçoit pas l'annonce deux fois). Clé = nom lisible, pour les logs."""
    targets = await load_targets(session)
    seen_urls = {t.url for t in targets.values()}
    leagues = (
        await session.execute(select(League).where(League.webhook_url.is_not(None)).order_by(League.name))
    ).scalars().all()
    for league in leagues:
        if league.webhook_url and league.webhook_url not in seen_urls:
            seen_urls.add(league.webhook_url)
            targets[f"ligue {league.name}"] = target_for_url(league.webhook_url)
    return targets


async def announce(session: AsyncSession, event: GameEvent, dry_run: bool = False) -> dict[str, bool]:
    """Envoie une annonce sur tous les canaux ; un canal en échec n'empêche
    pas les autres. Renvoie {canal: envoyé ?}."""
    results: dict[str, bool] = {}
    for name, target in (await announcement_targets(session)).items():
        results[name] = False
        if dry_run:
            continue
        try:
            await target.send(event)
            results[name] = True
        except Exception:
            logger.exception("Announcement to %s failed", name)
    return results


async def test_event(player: Player | None = None, league_name: str = "l’appli") -> GameEvent:
    """Le bouton « Tester » : un vrai message, sans inventer de partie."""
    image = await publish(draw.connected, Who.of(player), league_name) if player else None
    return GameEvent(
        type="poster",
        data={"text": f"C’est branché. Les messages de {league_name} arriveront ici.", "image_url": image, "buttons": [("Voir le site", _site())]},
    )
