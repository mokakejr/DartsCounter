"""La rétro : l'année d'un joueur, racontée en quelques chiffres."""

from collections import Counter, defaultdict
from collections.abc import Callable

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Game, GamePlayer, Player
from app.models.elo import GLOBAL_SCOPE
from app.schemas.year import (
    BestGame, Bets, Clutch, Comeback, DayCount, Exploit, Fan, GameOfYear, Nemesis, Peak, RecordRead, Rhythm, Standing,
    StreakOfYear, StyleRead, Victim, YearRead,
)  # fmt: skip
from app.services.elo import lower_is_better_for
from app.services.elo_config import get_engine_config, get_score_direction_map
from app.services.overview import _elo_rows, _games, _Played, rank_progress
from app.services.progression import PARIS, paris_date

CURVE = 24
MIN_LOSSES = 2  # battu une seule fois : ce n'est pas encore une bête noire
MIN_GAMES = 5  # en dessous, un pourcentage ne veut rien dire
MIN_RIVALS = 3  # à deux, un classement n'apprend rien
MIN_SECONDS = 60  # plus court : une partie saisie après coup
# Les jeux où l'écart de points dit si c'était serré.
POINTS = {"Cricket", "SuperCricket", "Shanghai", "ShanghaiBull", "ShanghaiRandom", "ShanghaiCrazy", "HalveIt"}


def outline(points: list[int], size: int = CURVE) -> list[int]:
    """La courbe en `size` points : le sommet et le dernier point y sont toujours."""
    if len(points) <= size:
        return points
    top = max(points)
    cuts = [round(i * len(points) / size) for i in range(size + 1)]
    parts = [points[a:b] for a, b in zip(cuts, cuts[1:])]
    kept = [top if top in part else part[-1] for part in parts]
    return kept if kept[-1] == points[-1] else [*kept, points[-1]]


def best_streak(games: list[_Played], me) -> tuple[list[_Played], _Played | None]:
    """Les parties de la plus longue série, et celle qui l'a arrêtée."""
    best, run, ended = [], [], None
    for g in games:
        if g.winner == me:
            run.append(g)
            if len(run) > len(best):
                best, ended = list(run), None
        else:
            if run and run[-1] is (best[-1] if best else None):
                ended = g
            run = []
    return best, ended


def finish(g: _Played, me, scores: dict, lower: bool) -> int:
    """Sa vraie place : en base, tous les perdants sont deuxièmes."""
    if g.winner == me:
        return 1
    mine = scores[me]
    ahead = sum(scores[p] < mine if lower else scores[p] > mine for p in g.players if p not in (me, g.winner))
    return 1 + ahead + (g.winner is not None)


def _hour(g: _Played) -> int:
    return g.date.astimezone(PARIS).hour


# Un trait : sa clé, son nom, sa mesure sur les parties classées, et le minimum pour le mériter.
# À place égale, le premier de la liste l'emporte.
Trait = tuple[str, str, Callable[[list[_Played], list[int], object], float], float]
TRAITS: list[Trait] = [
    ("boss", "Patron", lambda games, places, me: places.count(1) / len(games), 0.3),
    ("second", "Poulidor", lambda games, places, me: sum(at == 2 and len(g.players) > 2 for g, at in zip(games, places)) / len(games), 0.3),
    ("early", "Réveil-matin", lambda games, places, me: sum(_hour(g) < 11 for g in games) / len(games), 0.3),
    ("late", "Noctambule", lambda games, places, me: sum(_hour(g) >= 18 or _hour(g) < 5 for g in games) / len(games), 0.3),
    ("loyal", "Une seule passion", lambda games, places, me: Counter(g.mode for g in games).most_common(1)[0][1] / len(games), 0.7),
    ("curious", "Touche-à-tout", lambda games, places, me: len({g.mode for g in games}), 4),
    ("slow", "Marathon", lambda games, places, me: sum(g.duration for g in games) / len(games), 900),
    ("busy", "Pilier de la cible", lambda games, places, me: len(games), 10),
]


# ── Le tour par tour (extra.turns) : [[rang du joueur, score de chacun après son tour…], …]


def _reachable() -> dict[bool, set[int]]:
    """Ce qui se finit en trois fléchettes, avec ou sans double pour sortir."""
    doubles = {2 * n for n in range(1, 21)} | {50}
    darts = {0, 25, *range(1, 21), *(3 * n for n in range(1, 21))} | doubles
    setups = {a + b for a in darts for b in darts}
    return {True: {s + d for s in setups for d in doubles}, False: {s + d for s in setups for d in darts if d}}


FINISHES = _reachable()
TURN_POINTS = {"301": 1, "501": 1, "Shanghai": 1, "ShanghaiBull": 1, "ShanghaiRandom": 1, "ShanghaiCrazy": 1, "HalveIt": 1, "FiftyOne": 5}


def my_turns(turns: list[list[int]], seat: int) -> list[tuple[int, int]]:
    """Ses tours : (score avant, score après)."""
    out, before = [], 0
    for who, *scores in turns:
        if who == seat:
            out.append((before, scores[seat]))
        before = scores[seat]
    return out


def leads(turns: list[list[int]], seat: int, lower: bool) -> list[tuple[int, int]]:
    """Son avance sur le meilleur des autres, après chacun de SES tours : mesurée
    là, elle ne doit rien à celui qui a un tour d'avance. Avec le rang de ce rival."""
    sign = -1 if lower else 1
    out = []
    for who, *scores in turns:
        if who == seat:
            best = max((i for i in range(len(scores)) if i != seat), key=lambda i: sign * scores[i])
            out.append((sign * (scores[seat] - scores[best]), best))
    return out


def _comeback(told: list, me, lower: Callable[[_Played], bool]) -> Comeback | None:
    """told : (partie, noms dans l'ordre de jeu, son rang, tours)."""
    best = None
    for g, order, seat, turns in told:
        if g.winner != me or len(order) < 2:
            continue
        line = leads(turns, seat, lower(g))
        gap, rival = min(line, default=(0, 0))
        if gap < 0 and (best is None or -gap > best.gap):
            best = Comeback(gap=-gap, rival=order[rival], mode=g.mode, date=paris_date(g.date), curve=outline([0, *(n for n, _ in line)]))
    return best


def _clutch(told: list) -> Clutch | None:
    chances = hits = 0
    for g, _, seat, turns in told:
        if g.mode not in ("301", "501"):
            continue
        start = int(g.mode)
        for before, after in my_turns(turns, seat):
            chances += start - before in FINISHES[g.variant != "Straight Out"]
            hits += after == start
    return Clutch(chances=chances, hits=hits) if chances >= MIN_GAMES else None


async def _who(session: AsyncSession) -> dict[str, str]:
    """Dans les gradins on tape son nom à la main : « théo » ou son pseudo, c'est Théo."""
    rows = (await session.execute(select(Player.name, Player.display_name))).all()
    return {d.casefold(): n for n, d in rows if d} | {n.casefold(): n for n, _ in rows}


def _fan(crowds: list[list[dict]], name: str) -> Fan | None:
    """crowds : le public de ses parties."""
    games, messages = Counter(), Counter()
    for crowd in crowds:
        for fan in crowd:
            if fan["side"] == name:
                games[fan["name"]] += 1
                messages[fan["name"]] += fan["messages"]
    best = max(games, key=lambda n: (games[n], messages[n]), default=None)
    return Fan(name=best, games=games[best], messages=messages[best]) if best and games[best] > 1 else None


def _bets(crowds: list[list[dict]], name: str) -> Bets | None:
    """crowds : le public des parties qu'il a jouées ou regardées."""
    total: dict[str, list[int]] = defaultdict(lambda: [0, 0, 0])
    for crowd in crowds:
        for fan in crowd:
            if fan["won"] or fan["lost"]:
                for i, key in enumerate(("won", "lost", "jetons")):
                    total[fan["name"]][i] += fan[key]
    won, lost, jetons = total.get(name, (0, 0, 0))
    if won + lost < MIN_GAMES:
        return None
    return Bets(won=won, lost=lost, jetons=jetons, rank=1 + sum(t[0] > won for t in total.values()), among=len(total))


def _standings(games: dict, peaks: dict, me) -> list[Standing]:
    """games : joueur → ses parties classées de l'année."""
    enough = {p: gs for p, gs in games.items() if len(gs) >= MIN_GAMES}
    boards = {
        "games": {p: len(gs) for p, gs in games.items()},
        "wins": {p: sum(g.winner == p for g in gs) for p, gs in games.items()},
        "rate": {p: round(100 * sum(g.winner == p for g in gs) / len(gs)) for p, gs in enough.items()},
        "seconds": {p: sum(g.duration for g in gs) for p, gs in games.items()},
        "streak": {p: len(best_streak(gs, p)[0]) for p, gs in games.items()},
        "peak": {p: v for p, v in peaks.items() if p in games},
    }
    return [
        Standing(kind=kind, value=board[me], rank=1 + sum(v > board[me] for v in board.values()))
        for kind, board in boards.items() if board.get(me) and len(board) >= MIN_RIVALS
    ]  # fmt: skip


def _style(games: dict, places: Callable, me) -> StyleRead | None:
    """Ce qui le distingue le plus de ceux qu'il a croisés."""
    enough = {p: (gs, places(gs, p)) for p, gs in games.items() if len(gs) >= MIN_GAMES}
    if me not in enough or len(enough) < MIN_RIVALS:
        return None
    found = []
    for key, title, measure, least in TRAITS:
        board = {p: measure(gs, at, p) for p, (gs, at) in enough.items()}
        if board[me] >= least:
            # À égalité, personne ne se distingue : un trait partagé recule d'autant.
            rank = sum(v >= board[me] for v in board.values())
            found.append(StyleRead(key=key, title=title, value=board[me], rank=rank))
    return min(found, key=lambda s: s.rank, default=None)


def _records(played: list[_Played], scores: dict, extras: dict, told: list, player: Player, names: dict) -> list[RecordRead]:
    me = player.id
    out = []

    def add(kind: str, value: float, g: _Played, rival=None) -> None:
        out.append(RecordRead(kind=kind, value=value, mode=g.mode, date=paris_date(g.date), rival=names.get(rival)))

    counted = [g for g in played if g.counts]
    won = [g for g in counted if g.winner == me]
    if counted and (g := max(counted, key=lambda g: g.duration)).duration >= MIN_SECONDS:
        add("longest", g.duration, g)
    if timed := [g for g in won if g.duration >= MIN_SECONDS]:
        g = min(timed, key=lambda g: g.duration)
        add("fastest", g.duration, g)
    tight = [
        (abs(scores[g.id][p] - scores[g.id][me]), g, p)
        for g in won if g.mode in POINTS for p in g.players if p != me
    ]  # fmt: skip
    if tight := [t for t in tight if t[0]]:
        gap, g, rival = min(tight, key=lambda t: t[0])
        add("tightest", gap, g, rival)
    visits = [
        ((after - before) * TURN_POINTS[g.mode], g)
        for g, _, seat, turns in told if g.mode in TURN_POINTS for before, after in my_turns(turns, seat)
    ]  # fmt: skip
    if visits and (top := max(visits, key=lambda t: t[0]))[0] > 0:
        add("turn", *top)
    averages = [(a, g) for g in played if (a := (extras[g.id].get("averages") or {}).get(player.name))]
    if averages:
        add("average", *max(averages, key=lambda t: t[0]))
    outs = [(c, g) for g in played if g.winner in (me, None) and g.mode in ("301", "501") and (c := extras[g.id].get("checkout"))]
    if outs:
        add("checkout", *max(outs, key=lambda t: t[0]))
    return out


def _exploit(won: list[_Played], elo: dict, me, names: dict) -> Exploit | None:
    """elo : (partie, joueur) → (sa cote avant la partie, ce qu'elle lui a rapporté)."""
    gaps = [
        (elo[g.id, p][0] - elo[g.id, me][0], g, p)
        for g in won if (g.id, me) in elo for p in g.players if p != me and (g.id, p) in elo
    ]  # fmt: skip
    gap, g, rival = max(gaps, key=lambda t: t[0], default=(0, None, None))
    if gap <= 0:
        return None
    return Exploit(name=names[rival], gap=gap, gain=elo[g.id, me][1], date=paris_date(g.date), mode=g.mode)


async def player_year(session: AsyncSession, player: Player, year: int) -> YearRead:
    me = player.id
    everyone = [g for g in await _games(session) if paris_date(g.date).year == year]
    played = [g for g in everyone if me in g.players]
    counted = [g for g in played if g.counts]
    won = [g for g in counted if g.winner == me]
    names = dict((await session.execute(select(Player.id, Player.name))).all())
    out = YearRead(
        player=player.name, year=year, games=len(played), seconds=sum(g.duration for g in played),
        counted=len(counted), wins=len(won), expected=round(sum(1 / len(g.players) for g in counted), 1),
    )
    watched = await session.execute(
        select(Game.id, Game.raw_data["crowd"]).where(Game.raw_data.has_key("crowd"), Game.id.in_([g.id for g in everyone]))
    )
    who = await _who(session)
    crowds = {
        game_id: [{**f, "name": who.get(f["name"].strip().casefold(), f["name"])} for f in crowd]
        for game_id, crowd in watched if crowd
    }  # fmt: skip
    at_mine = {g.id for g in played}
    out.fan = _fan([c for i, c in crowds.items() if i in at_mine], player.name)
    out.bets = _bets([c for i, c in crowds.items() if i in at_mine or any(f["name"] == player.name for f in c)], player.name)
    if not played:
        return out

    scores: dict = defaultdict(dict)
    for game_id, pid, score in await session.execute(select(GamePlayer.game_id, GamePlayer.player_id, GamePlayer.score)):
        scores[game_id][pid] = score
    raw = await session.execute(
        select(Game.id, Game.raw_data["extra"], Game.raw_data["players"]).where(Game.id.in_([g.id for g in played]))
    )
    extras, orders = {}, {}
    for game_id, extra, order in raw:
        extras[game_id], orders[game_id] = extra or {}, order or []
    told = [
        (g, orders[g.id], orders[g.id].index(player.name), turns)
        for g in played if (turns := extras[g.id].get("turns")) and player.name in orders[g.id]
    ]  # fmt: skip
    directions = await get_score_direction_map(session)
    out.comeback = _comeback(
        [t for t in told if t[0].counts], me, lambda g: lower_is_better_for(g.mode, g.variant, directions)
    )
    out.clutch = _clutch(told)

    def places(games: list[_Played], who) -> list[int]:
        return [finish(g, who, scores[g.id], lower_is_better_for(g.mode, g.variant, directions)) for g in games]

    out.darts = sum(int((e.get("darts") or {}).get(player.name) or 0) for e in extras.values())
    hours, days = Counter(_hour(g) for g in played), Counter(paris_date(g.date).weekday() for g in played)
    weekday, n = days.most_common(1)[0]
    out.rhythm = Rhythm(
        hours=[hours[h] for h in range(24)], hour=hours.most_common(1)[0][0], weekday=weekday, weekday_games=n
    )
    mine = places(counted, me)
    out.places = [mine.count(k) for k in range(1, max(mine, default=0) + 1)]
    out.last = sum(at == len(g.players) for at, g in zip(mine, counted) if len(g.players) > 2)
    out.records = _records(played, scores, extras, told, player, names)

    day, n = Counter(paris_date(g.date) for g in played).most_common(1)[0]
    out.busiest = DayCount(date=day, games=n)
    if won:
        out.best_month = Counter(paris_date(g.date).strftime("%Y-%m") for g in won).most_common(1)[0][0]

    modes = Counter(g.mode for g in played if g.mode != "Challenge")
    if modes:
        mode, n = modes.most_common(1)[0]
        out.favourite = GameOfYear(mode=mode, games=n, wins=sum(g.mode == mode and g.winner == me for g in played))

    often = [(m, n) for m, n in Counter(g.mode for g in counted).items() if n >= MIN_GAMES]
    tried = [BestGame(mode=m, games=n, wins=sum(g.mode == m for g in won)) for m, n in often]
    if len(tried) > 1 and (best := max(tried, key=lambda b: b.wins / b.games)).wins:
        out.best_game = best

    beaten = Counter(p for g in won for p in g.players if p != me)
    if beaten:
        rival, n = beaten.most_common(1)[0]
        out.victim = Victim(name=names[rival], wins=n, games=sum(rival in g.players for g in counted))

    lost_to = Counter(g.winner for g in counted if g.winner not in (me, None))
    if lost_to:
        foe, losses = lost_to.most_common(1)[0]
        if losses >= MIN_LOSSES:
            out.nemesis = Nemesis(name=names[foe], losses=losses, revenge=sum(foe in g.players for g in won))

    streak, ended = best_streak(counted, me)
    if streak:
        out.streak = StreakOfYear(
            wins=len(streak), start=paris_date(streak[0].date), end=paris_date(streak[-1].date),
            ended_by=names.get(ended.winner) if ended else None,
        )

    ratings = [r for r in await _elo_rows(session, GLOBAL_SCOPE) if paris_date(r.date).year == year]
    out.exploit = _exploit(won, {(r.game_id, r.player_id): (r.elo_after - r.delta, r.delta) for r in ratings}, me, names)

    met = {p for g in counted for p in g.players}
    theirs = {p: [g for g in everyone if g.counts and p in g.players] for p in met}
    peaks: dict = {}
    for r in ratings:
        peaks[r.player_id] = max(peaks.get(r.player_id, r.elo_after), r.elo_after)
    out.rivals, out.standings, out.style = len(met), _standings(theirs, peaks, me), _style(theirs, places, me)

    rows = [r for r in ratings if r.player_id == me]
    if rows:
        top = max(rows, key=lambda r: r.elo_after)
        out.peak = Peak(
            elo=top.elo_after, date=paris_date(top.date), last=rows[-1].elo_after,
            rank=rank_progress(top.elo_after, await get_engine_config(session)),
        )
        out.curve = outline([r.elo_after for r in rows])
    return out
