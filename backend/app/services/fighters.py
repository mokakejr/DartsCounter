"""Les persos : chaque joueur en a un, le même dans le compteur et sur le site."""

import io
import json
from functools import lru_cache
from math import exp
from pathlib import Path

from PIL import Image, ImageChops
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models import Player
from app.models.player import FIGHTERS


async def next_fighter(session: AsyncSession) -> str:
    """Le perso le moins porté : deux joueurs ne se ressemblent que si tous sont pris."""
    fighter = func.split_part(Player.fighter, ".", 1)  # sans le look ni la pose
    worn = dict((await session.execute(select(fighter, func.count()).group_by(fighter))).all())
    return min(FIGHTERS, key=lambda f: worn.get(f, 0))


# ── les couleurs choisies
# « knight.23~FF0000--00FF00 » : une couleur par partie de shared/fighters/zones.json,
# dans l'ordre, rien quand la partie garde celle du look. Tout le reste du site
# transporte ce code sans le lire : seule l'image change.
_GREY = 0.62  # le gris des rendus de teinte/, voir tools/avatars/modele.py


@lru_cache(maxsize=1)
def parts() -> dict[str, list[dict]]:
    """Les parties à colorier de chaque perso."""
    zones = json.loads((Path(get_settings().fighters_dir) / "zones.json").read_text())
    return {fighter: z["parties"] for fighter, z in zones.items()}


def _lit(grey: int, channel: int) -> int:
    """Un niveau de gris du rendu, à la couleur choisie. Le haut s'adoucit : un blanc garde ses ombres."""
    value = grey * channel / 255 / 255 / _GREY
    return round(255 * (value if value < 0.7 else 0.7 + 0.3 * (1 - exp((0.7 - value) / 0.3))))


def glow(image: Image.Image, eyes: Image.Image, color: str) -> None:
    """Allume les yeux d'un squelette : à plat, sans ombre, et leur couleur poussée à fond
    pour que même une teinte sombre éclaire (même règle que fighter3d.js)."""
    levels = bytes.fromhex(color)
    low = min(levels) / 2
    vivid = ((c - low) / max(max(levels) - low, 1) for c in levels)
    image.paste(tuple(round(255 * (c * 0.6 + 0.4)) for c in vivid), mask=eyes)


@lru_cache(maxsize=256)
def tinted(fighter: str, duel: bool = False) -> bytes:
    """L'image du perso dans les couleurs choisies. Le rendu gris de chaque partie
    est multiplié par sa couleur : les ombres et les reflets restent ceux du rendu."""
    folder = Path(get_settings().fighters_dir)
    base, _, rest = fighter.partition(".")
    worn, _, colors = rest.partition("~")
    if duel:
        names, view = (f"{base}.{worn[0]}@duel", f"{base}@duel"), "duel"
    else:
        names, view = (f"{base}.{worn}", base), worn[1]
    image = Image.open(next(p for n in names if (p := folder / f"{n}.webp").exists())).convert(
        "RGBA"
    )
    grey = Image.open(folder / f"teinte/{base}.{view}.webp").convert("RGB")
    zones = Image.open(folder / f"teinte/{base}.{view}.png").convert("L")
    alpha, out = image.getchannel("A"), image.convert("RGB")
    # Le reflet, plus clair que le gris, reste blanc quelle que soit la couleur.
    levels = grey.split()
    shine = grey.convert("L").point([max(0, round((v - 215) * 0.8)) for v in range(256)])
    for i, (part, color) in enumerate(zip(parts()[base], colors.split("-")), start=1):
        glows = part.get("lueur")
        if not color and not glows:
            continue
        mask = zones.point([255 if v == i * 16 else 0 for v in range(256)]).reduce(2)
        if glows:
            glow(out, mask, color or part["looks"][0][1:])
            continue
        bands = [
            band.point([_lit(v, channel) for v in range(256)])
            for channel, band in zip(bytes.fromhex(color), levels)
        ]
        bands = [ImageChops.add(band, shine) for band in bands]
        out.paste(Image.merge("RGB", bands), mask=mask)
    out.putalpha(alpha)
    buffer = io.BytesIO()
    out.save(buffer, "WEBP", quality=86, method=2)
    return buffer.getvalue()
