import asyncio

import httpx

BUSY = {429, 500, 502, 503}


async def post(url: str, body: dict) -> None:
    """Un webhook accepte environ un message par seconde : quand il dit d'attendre, on repasse."""
    async with httpx.AsyncClient(timeout=10) as client:
        for wait in (1.5, 4, None):
            try:
                (await client.post(url, json=body)).raise_for_status()
                return
            except httpx.HTTPStatusError as exc:
                if wait is None or exc.response.status_code not in BUSY:
                    raise
            await asyncio.sleep(wait)
