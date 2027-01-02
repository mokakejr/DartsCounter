"""Rejoue l'historique avec les règles des capsules, sans rien écrire : combien chacun aurait
gagné par semaine, et en combien de temps il s'offrirait un fond de chaque rareté.

  uv run python -m app.scripts.simulate_capsules                 # les parties de la base
  uv run python -m app.scripts.simulate_capsules ../docs/data/games.json
"""

import asyncio
import json
import sys
from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path

from app.models.game import is_solo
from app.services.capsules import SHORTEST, gains
from app.services.progression import paris_date
from app.services.shop import PRICES


def replay(games: list[dict]) -> dict[str, dict[str, float]]:
    """L'Elo d'alors n'est pas rejoué : battre quelqu'un qui gagne plus souvent en tient lieu."""
    total, played, won, today = defaultdict(int), defaultdict(int), defaultdict(int), defaultdict(int)
    first, last, met = {}, {}, {}
    for g in sorted(games, key=lambda g: g["date"]):
        names, at = g["players"], datetime.fromisoformat(g["date"])
        if is_solo(g["mode"], names) or (g["duration"] or 0) < SHORTEST:
            continue
        rate = {n: won[n] / played[n] if played[n] else 0 for n in names}
        for n in names:
            rivals = [r for r in names if r != n]
            key = n, paris_date(at)
            found = gains(
                won=g["winner"] == n,
                stronger=any(rate[r] > rate[n] for r in rivals),
                fresh=any(at - met.get((n, r), datetime.min.replace(tzinfo=at.tzinfo)) > timedelta(days=7) for r in rivals),
                today=today[key],
            )
            total[n] += sum(x.amount for x in found)
            today[key] += 1
        for n in names:
            played[n] += 1
            won[n] += g["winner"] == n
            first.setdefault(n, at)
            last[n] = at
            met.update({(n, r): at for r in names if r != n})
    return {
        n: {"games": played[n], "won": won[n], "total": total[n], "weeks": max(1, ((last[n] - first[n]).days + 1) / 7)}
        for n in sorted(total, key=lambda n: -total[n])
    }


async def _from_db() -> list[dict]:
    from app.core.db import async_session
    from app.services.games import list_all_games_raw

    async with async_session() as session:
        return await list_all_games_raw(session)


def main() -> None:
    games = json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv) > 1 else asyncio.run(_from_db())
    print(f"{len(games)} parties\n{'joueur':<14}{'parties':>8}{'gagnées':>9}{'semaines':>9}{'par partie':>11}{'par sem.':>9}" + "".join(f"{r:>12}" for r in PRICES))
    for name, r in replay(games).items():
        week = r["total"] / r["weeks"]
        print(
            f"{name:<14}{r['games']:>8}{r['won']:>9}{r['weeks']:>9.1f}{r['total'] / r['games']:>11.1f}{week:>9.0f}"
            + "".join(f"{price / week:>9.1f} s." for price in PRICES.values())
        )


if __name__ == "__main__":
    main()
