"""Ce qui ne doit partir qu'une fois : un message par jour, un respect par personne.

Redis garde la trace (volume persistant), donc un redémarrage ne fait rien
repartir. S'il ne répond pas, l'erreur remonte et le message ne part pas :
mieux vaut un silence qu'une rafale.
"""

from app.core.redis import redis_client

DAY = 24 * 3600


async def claim(key: str, days: float = 2) -> bool:
    """True la première fois, False ensuite."""
    return bool(await redis_client.set(f"once:{key}", "1", nx=True, ex=int(days * DAY)))


async def claimed(key: str) -> bool:
    return await redis_client.ttl(f"once:{key}") > 0
