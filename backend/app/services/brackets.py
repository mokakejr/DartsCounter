"""Le tournoi de soirée : tirage, avancement, forfait.

Un match : {round, slot, sides: [id, id], wins: [0, 0], next, games, winner, forfeit}.
Le vainqueur du match (tour r, place s) prend le côté s % 2 du match (r + 1, s // 2).
`next` : l'id de la prochaine partie, posé dès que les deux joueurs sont connus."""

import copy
import random
import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Bracket, Game, Player, PlayerRating
from app.models.elo import GLOBAL_SCOPE
from app.services import capsules, live

MIN_PLAYERS, MAX_PLAYERS = 3, 16
DRAW_RANDOM, DRAW_ELO = "random", "elo"
# Les jeux qui se jouent à deux, par leur id dans le compteur.
MODES = ("x301", "x501", "cricket", "superCricket", "fiftyOne", "shanghai", "golf", "handicap", "mexicain")


def _places(size: int) -> list[int]:
    """L'ordre du tableau : le 1er et le 2e ne se croisent qu'en finale."""
    order = [0]
    while len(order) < size:
        last = len(order) * 2 - 1
        order = [seed for s in order for seed in (s, last - s)]
    return order


def _advance(matches: list[dict], match: dict, winner: str) -> None:
    match["winner"], match["next"] = winner, None
    after = next(
        (m for m in matches if m["round"] == match["round"] + 1 and m["slot"] == match["slot"] // 2), None
    )
    if after is None:
        return
    after["sides"][match["slot"] % 2] = winner
    if all(after["sides"]):
        after["next"] = str(uuid.uuid4())


def draw(seeds: list[str]) -> list[dict]:
    """Le tableau, du mieux au moins bien classé. Les places vides vont en face des
    premiers : ils passent le premier tour sans jouer."""
    size = 2
    while size < len(seeds):
        size *= 2
    matches, count, turn = [], size // 2, 0
    while count:
        for slot in range(count):
            matches.append({
                "round": turn, "slot": slot, "sides": [None, None], "wins": [0, 0],
                "next": None, "games": [], "winner": None, "forfeit": False,
            })  # fmt: skip
        count, turn = count // 2, turn + 1
    order = _places(size)
    for slot in range(size // 2):
        match = matches[slot]
        match["sides"] = [seeds[s] if s < len(seeds) else None for s in order[2 * slot : 2 * slot + 2]]
        alone = [s for s in match["sides"] if s]
        if len(alone) == 1:
            _advance(matches, match, alone[0])
        else:
            match["next"] = str(uuid.uuid4())
    return matches


async def create(
    session: AsyncSession, league_id: uuid.UUID, title: str, mode: str, variant: str | None,
    legs: int, how: str, players: list[Player], created_by: uuid.UUID,
) -> Bracket:  # fmt: skip
    seeds = list(players)
    random.shuffle(seeds)
    if how == DRAW_ELO:
        rows = await session.execute(
            select(PlayerRating.player_id, PlayerRating.rating).where(
                PlayerRating.scope == GLOBAL_SCOPE, PlayerRating.player_id.in_([p.id for p in seeds])
            )
        )
        elo = {r.player_id: r.rating for r in rows}
        seeds.sort(key=lambda p: -elo.get(p.id, 0))  # jamais joué : en bas ; à égalité, au hasard
    bracket = Bracket(
        league_id=league_id, title=title, mode=mode, variant=variant, legs=legs, draw=how,
        matches=draw([str(p.id) for p in seeds]), created_by=created_by,
    )  # fmt: skip
    session.add(bracket)
    await session.commit()
    return bracket


async def running(session: AsyncSession, league_id: uuid.UUID) -> Bracket | None:
    query = select(Bracket).where(Bracket.league_id == league_id, Bracket.finished_at.is_(None)).limit(1)
    return (await session.execute(query)).scalar_one_or_none()


async def latest(session: AsyncSession, league_ids: list[uuid.UUID]) -> list[Bracket]:
    """Le tournoi de chaque ligue : celui en cours, sinon le dernier fini. En cours d'abord."""
    query = (
        select(Bracket)
        .where(Bracket.league_id.in_(league_ids))
        .distinct(Bracket.league_id)
        .order_by(Bracket.league_id, Bracket.finished_at.is_not(None), Bracket.created_at.desc())
    )
    rows = (await session.execute(query)).scalars().all()
    return sorted(rows, key=lambda b: (b.finished_at is not None, -b.created_at.timestamp()))


def _shown_scores(raw: dict) -> dict[str, int]:
    """Au 301, ce qu'il restait : c'est ce qu'on regarde, et ce que montre le direct."""
    scores = dict(zip(raw["players"], raw["scores"], strict=True))
    mode, starts = raw["mode"], (raw.get("extra") or {}).get("starts")
    if mode in ("301", "501"):
        return {n: max(0, int(mode) - s) for n, s in scores.items()}
    if mode == "Handicap" and starts:
        return {n: max(0, start - scores[n]) for n, start in zip(raw["players"], starts, strict=True)}
    return scores


async def _lock(session: AsyncSession, *where) -> Bracket | None:
    return (await session.execute(select(Bracket).where(*where).with_for_update())).scalar_one_or_none()


async def _save(session: AsyncSession, bracket: Bracket, matches: list[dict]) -> None:
    bracket.matches = matches
    if matches[-1]["winner"]:
        bracket.finished_at = datetime.now(timezone.utc)
        entered = await _players(session, {s for m in matches for s in m["sides"]})
        await capsules.award_cup(session, bracket, {str(p.id): p for p in entered})


async def record(session: AsyncSession, game_id: uuid.UUID) -> bool:
    """Une partie vient d'être enregistrée : si c'est celle d'un match, il avance.
    Rejouable : une fois comptée, son id n'est plus attendu nulle part."""
    bracket = await _lock(session, Bracket.matches.contains([{"next": str(game_id)}]))
    if bracket is None:
        await session.commit()  # ne rien laisser ouvert pendant l'envoi des annonces
        return False
    matches = copy.deepcopy(bracket.matches)
    match = next(m for m in matches if m["next"] == str(game_id))
    game = await session.get(Game, game_id)
    winner = str(game.winner_id) if game.winner_id else None
    if winner in match["sides"]:
        side = match["sides"].index(winner)
        names = {str(p.id): p.name for p in await _players(session, match["sides"])}
        scores = _shown_scores(game.raw_data)
        match["wins"][side] += 1
        match["games"].append({
            "id": str(game_id), "winner": winner, "scores": [scores.get(names.get(s)) for s in match["sides"]],
        })  # fmt: skip
        if match["wins"][side] >= bracket.legs:
            _advance(matches, match, winner)
    if not match["winner"]:
        match["next"] = str(uuid.uuid4())  # manche suivante, ou égalité à rejouer
    await _save(session, bracket, matches)
    await session.commit()
    return True


async def forfeit(session: AsyncSession, bracket_id: uuid.UUID, number: int, winner: Player) -> Bracket | None:
    """L'adversaire est parti : `winner` passe. None si ce match n'est pas à jouer."""
    bracket = await _lock(session, Bracket.id == bracket_id)
    matches = copy.deepcopy(bracket.matches) if bracket else []
    if number >= len(matches) or not matches[number]["next"] or str(winner.id) not in matches[number]["sides"]:
        await session.rollback()
        return None
    matches[number]["forfeit"] = True
    _advance(matches, matches[number], str(winner.id))
    await _save(session, bracket, matches)
    await session.commit()
    return bracket


async def _players(session: AsyncSession, ids) -> list[Player]:
    wanted = {uuid.UUID(i) for i in ids if i}
    return list((await session.execute(select(Player).where(Player.id.in_(wanted)))).scalars().all())


def _playing(bracket: Bracket) -> dict[int, dict]:
    """Les matchs joués en ce moment, d'après les parties en direct."""
    found = {}
    for m in live.list_matches():
        options = m.options or {}
        if options.get("bracket") == str(bracket.id) and isinstance(options.get("match"), int):
            # Avant le premier tour, un 301 annoncerait zéro.
            scores = m.scores if m.detail or any(m.scores.values()) else None
            found[options["match"]] = {"id": m.id, "scores": scores}
    return found


async def to_dict(session: AsyncSession, bracket: Bracket) -> dict:
    ids = {s for m in bracket.matches for s in m["sides"]} | {str(bracket.created_by or "") or None}
    people = {str(p.id): p for p in await _players(session, ids)}
    names = {i: p.name for i, p in people.items()}
    entered = {s for m in bracket.matches for s in m["sides"]} & people.keys()
    playing = _playing(bracket)

    def name(player_id: str | None) -> str | None:
        return names.get(player_id, "Parti") if player_id else None

    def match(number: int, m: dict) -> dict:
        on = playing.get(number) if m["next"] else None
        scores = on["scores"] if on else None
        return {
            "number": number, "round": m["round"], "slot": m["slot"],
            "players": [name(s) for s in m["sides"]], "wins": m["wins"], "winner": name(m["winner"]),
            "scores": [g["scores"] for g in m["games"]],
            "bye": bool(m["winner"]) and not all(m["sides"]), "forfeit": m["forfeit"], "game_id": m["next"],
            "live": on and {"id": on["id"], "scores": scores and [scores.get(name(s)) for s in m["sides"]]},
        }  # fmt: skip

    return {
        "id": str(bracket.id), "league_id": str(bracket.league_id), "title": bracket.title,
        "mode": bracket.mode, "variant": bracket.variant, "legs": bracket.legs, "draw": bracket.draw,
        "created_by": name(str(bracket.created_by)) if bracket.created_by else None,
        "created_at": bracket.created_at.isoformat(),
        "finished_at": bracket.finished_at.isoformat() if bracket.finished_at else None,
        "champion": name(bracket.matches[-1]["winner"]),
        # Ce qu'il rapporte en capsules : au vainqueur et au finaliste ; fini, ce que chacun a eu.
        "stake": capsules.CUP if capsules.cup_pays([people[i] for i in entered]) else None,
        "prizes": await capsules.cup_prizes(session, bracket) if bracket.finished_at else {},
        "matches": [match(i, m) for i, m in enumerate(bracket.matches)],
    }  # fmt: skip
