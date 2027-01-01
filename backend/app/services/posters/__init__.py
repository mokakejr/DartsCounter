"""Les affiches des messages : un SVG dessiné par draw.py, rendu en image et servi sous /uploads/affiches.

Google Chat et Discord vont chercher l'image par son adresse. Une image ratée
ne bloque jamais le message : il part alors avec son seul texte.
"""

import asyncio
import io
import logging
import time
import uuid
from functools import lru_cache
from pathlib import Path

import resvg_py
from PIL import Image

from app.core.config import get_settings
from app.services.posters.kit import FONTS

logger = logging.getLogger(__name__)

SCALE = 2.5  # 400 points de large → 1000 pixels
KEEP_SECONDS = 90 * 24 * 3600


def folder() -> Path:
    return Path(get_settings().upload_dir) / "affiches"


def render(svg: str, scale: float = SCALE) -> bytes:
    png = resvg_py.svg_to_bytes(
        svg_string=svg, zoom=scale, skip_system_fonts=True, font_files=[str(p) for p in FONTS.values()]
    )
    out = io.BytesIO()
    Image.open(io.BytesIO(bytes(png))).convert("RGB").save(out, "JPEG", quality=88, optimize=True)
    return out.getvalue()


@lru_cache(maxsize=32)
def render_cached(svg: str) -> bytes:
    """Pour une image redemandée telle quelle : on ne la dessine qu'une fois."""
    return render(svg)


def _write(svg: str) -> str:
    folder().mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}.jpg"
    (folder() / name).write_bytes(render(svg))
    return f"{get_settings().public_api_url}/uploads/affiches/{name}"


async def publish(draw, *args) -> str | None:
    """Dessine, enregistre, et rend l'adresse publique de l'image (None si le dessin échoue)."""
    try:
        return await asyncio.to_thread(lambda: _write(draw(*args)))
    except Exception:
        logger.exception("Poster %s could not be drawn", getattr(draw, "__name__", draw))
        return None


def purge() -> int:
    """Une affiche de plus de trois mois n'est plus regardée par personne."""
    limit, n = time.time() - KEEP_SECONDS, 0
    for path in folder().glob("*.jpg"):
        if path.stat().st_mtime < limit:
            path.unlink(missing_ok=True)
            n += 1
    return n
