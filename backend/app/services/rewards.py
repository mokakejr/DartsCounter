"""Ce que les niveaux débloquent : un décor derrière le perso, un effet quand on gagne.

Persos, looks, couleurs, poses et fonds restent libres : on n'y ajoute que du neuf.
Les dessins sont côté applis (shared/ui/decors.js, pwa-counter/src/winEffects.js).
"""

from sqlalchemy.ext.asyncio import AsyncSession

from app.schemas.rewards import RewardRead
from app.services.achievements import compute_player_stats

DECOR, VICTORY = "decor", "victory"
REWARDS = [
    RewardRead(lv=lv, kind=kind, id=id_, name=name)
    for lv, kind, id_, name in (
        (2, DECOR, "rayons", "Rayons"),
        (3, VICTORY, "confettis", "Confettis"),
        (4, DECOR, "craie", "Craie"),
        (5, VICTORY, "flechettes", "Fléchettes"),
        (6, DECOR, "anneaux", "Anneaux"),
        (7, VICTORY, "bulles", "Bulles"),
        (8, DECOR, "vingt", "T20"),
        (9, DECOR, "damier", "Damier"),
        (10, VICTORY, "eclats", "Éclats"),
        (11, DECOR, "losanges", "Losanges"),
        (12, VICTORY, "centquatrevingt", "180"),
        (13, DECOR, "etoiles", "Étoiles"),
        (14, DECOR, "or", "Cible d’or"),
    )
]
LEVEL_OF = {(r.kind, r.id): r.lv for r in REWARDS}


def gift(lv: int) -> str | None:
    """Ce qu'ouvre ce niveau, en toutes lettres."""
    found = next((r for r in REWARDS if r.lv == lv), None)
    return found and f"{'le décor' if found.kind == DECOR else 'l’effet'} {found.name}"


async def level_of(session: AsyncSession, name: str) -> int:
    from app.services.games import list_all_games_raw  # games.py lit déjà players.py, qui nous lit

    stats = compute_player_stats(await list_all_games_raw(session)).get(name)
    return stats["level"]["lv"] if stats else 1
