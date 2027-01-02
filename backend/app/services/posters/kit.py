"""Les pinceaux des affiches : couleurs du site, texte ajusté, persos, têtes.

Une affiche est un SVG de 400 de large que resvg transforme en image : pas de
navigateur sur le serveur. Les couleurs sont celles de shared/design/tokens.css,
les décors (art/) sont des captures des composants du site.
"""

import base64
import re
import unicodedata
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import ImageFont

from app.core.config import get_settings
from app.services.fighters import tinted

ART = Path(__file__).parent / "art"
FONTS = {"anton": ART / "Anton.ttf", "inter": ART / "Inter-Regular.ttf", "semi": ART / "Inter-SemiBold.ttf"}
WIDTH = 400

BG, TEXT, MUTED, ACCENT = "#0A0A0B", "#F4F3EF", "#B6B6BB", "#EDE4CF"
CK = ["#D6F95A", "#AEF17A", "#80E992", "#3FE0A5", "#32D4BD", "#27C6D3", "#1FB8E6", "#45AFEE", "#5CA5F7", "#6C9BFF"]
CK_INK, CK_TEXT, CK_SOFT, CK_GLOW = "#04242C", "#F1FFF8", "#9CC9C2", "#0B5C66"
VIOLET, PINK, ORANGE, NIGHT, PAPER = "#B14BFF", "#FF2E88", "#FF9F1C", "#1D0B2E", "#F7EAD2"
ICE, NEON = "#5CC3F0", "#FF2D3F"
TIERS = {
    "Bronze": "#C77F3C", "Argent": "#AEB6C2", "Or": "#E0B23C", "Platine": "#7FE0CC",
    "Diamant": "#3FA9F5", "Champion": "#14C38E", "Grand Champion": "#A855F7",
}  # fmt: skip

# Même table que pwa-dashboard/src/lib/usePlayers.jsx et ui/fighters.js.
FIGHTER_COLOR = {
    "knight": PINK, "ranger": ORANGE, "engineer": CK[4], "barbarian": VIOLET, "mage": ICE,
    "skeleton-mage": CK[0], "rogue": NEON, "skeleton-minion": CK[2], "rogue-hooded": CK[8],
    "skeleton-rogue": PINK, "skeleton-warrior": VIOLET, "druid": CK[0], "bull": NEON,
    "chat": CK[8],
}  # fmt: skip
HEAD = {
    "engineer": (0.51, 0.39), "mage": (0.48, 0.4), "skeleton-warrior": (0.47, 0.43),
    "rogue-hooded": (0.5, 0.41), "barbarian": (0.49, 0.36), "druid": (0.5, 0.43),
    "ranger": (0.52, 0.38), "knight": (0.46, 0.41), "skeleton-mage": (0.51, 0.42),
    "rogue": (0.52, 0.41), "skeleton-rogue": (0.48, 0.42), "skeleton-minion": (0.53, 0.42),
    "bull": (0.51, 0.42), "chat": (0.53, 0.4),
}  # fmt: skip
OLD_DEFAULT = "#e61e2a"  # l'ancien site l'enregistrait sans qu'on l'ait choisie


def _rgb(color: str) -> list[int]:
    return [int(color[i : i + 2], 16) for i in (1, 3, 5)]


def mix(a: str, share: float, b: str) -> str:
    """color-mix(in srgb, a share, b)."""
    return "#" + "".join(f"{round(x * share + y * (1 - share)):02x}" for x, y in zip(_rgb(a), _rgb(b)))


def _readable(color: str) -> bool:
    r, g, b = (c / 12.92 if (c := v / 255) <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for v in _rgb(color))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.16


@dataclass(frozen=True)
class Who:
    """Un joueur tel qu'on le dessine : son pseudo, son perso, sa couleur."""

    name: str
    fighter: str
    color: str

    @classmethod
    def of(cls, player) -> "Who":
        chosen = player.accent_color
        ok = chosen and re.fullmatch(r"#[0-9a-fA-F]{6}", chosen) and chosen.lower() != OLD_DEFAULT
        color = chosen if ok and _readable(chosen) else FIGHTER_COLOR.get(player.fighter.split(".")[0], ACCENT)
        return cls(player.display_name or player.name, player.fighter, color)

    @property
    def ground(self) -> str:
        return mix(self.color, 0.34, BG)

    @property
    def light(self) -> str:
        return mix(self.color, 0.84, BG)


# ── les images
@lru_cache(maxsize=160)
def _data(source: Path | bytes) -> str:
    return "data:image/webp;base64," + base64.b64encode(source if isinstance(source, bytes) else source.read_bytes()).decode()


def image(path: Path | bytes, x: float, y: float, w: float, h: float | None = None, extra: str = "") -> str:
    return f'<image href="{_data(path)}" x="{x}" y="{y}" width="{w}" height="{h or w}" {extra}/>'


def art(name: str, x: float, y: float, w: float, h: float, extra: str = "") -> str:
    return image(ART / f"{name}.webp", x, y, w, h, extra)


def trophy(trophy_id: str, x: float, y: float, size: float, extra: str = "") -> str:
    folder = Path(get_settings().trophies_dir)
    path = folder / f"{trophy_id}.webp"
    return image(path if path.exists() else folder / "first_blood.webp", x, y, size, extra=extra)


def _fighter(who: Who) -> Path | bytes:
    if "~" in who.fighter:
        return tinted(who.fighter)
    folder = Path(get_settings().fighters_dir)
    names = [who.fighter, who.fighter.partition(".")[0]]
    return next((p for n in names if (p := folder / f"{n}.webp").exists()), folder / "engineer.webp")


def fighter(who: Who, x: float, y: float, w: float) -> str:
    return image(_fighter(who), x, y, w)


def head_at(who: Who) -> tuple[float, float]:
    """Le centre de la tête dans l'image, en fractions. Dans les autres poses, la caméra est centrée dessus."""
    base, _, worn = who.fighter.partition(".")
    return HEAD.get(base, (0.5, 0.41)) if worn[1:2] in ("", "1") else (0.5, 0.41)


# Les poses où il regarde vers la droite de l'image. Même table que shared/ui/fighters.js.
RIGHT = {
    "engineer": "134", "rogue": "12", "skeleton-warrior": "2", "rogue-hooded": "1", "barbarian": "2", "druid": "134",
    "ranger": "12", "knight": "2", "skeleton-mage": "134", "mage": "34", "skeleton-rogue": "2", "skeleton-minion": "134",
    "bull": "134", "chat": "4",
}  # fmt: skip


def facing(who: Who, x: float, y: float, w: float, right: bool) -> str:
    """Le perso, la tête en (x, y), tourné du côté demandé : l'image se retourne s'il le faut."""
    base, _, worn = who.fighter.partition(".")
    fx, fy = head_at(who)
    if ((worn[1:2] or "1") in RIGHT.get(base, "")) == right:
        return fighter(who, x - w * fx, y - w * fy, w)
    return f'<g transform="translate({2 * x:.1f} 0) scale(-1 1)">{fighter(who, x - w * fx, y - w * fy, w)}</g>'


# ── le texte
@lru_cache(maxsize=64)
def _font(kind: str) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS[kind]), 200)


def width_of(text: str, size: float, kind: str = "anton") -> float:
    return _font(kind).getlength(text) * size / 200


def text(value, x: float, y: float, size: float, *, kind: str = "anton", fill: str = TEXT,
         anchor: str = "start", fit: float | None = None) -> str:  # fmt: skip
    """`y` est la ligne de base. `fit` : la largeur à ne pas dépasser."""
    value = str(value).upper() if kind == "anton" else str(value)
    if fit and (wide := width_of(value, size, kind)) > fit:
        size *= fit / wide
    family, weight = ("Anton", 400) if kind == "anton" else ("Inter", 600 if kind == "semi" else 400)
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" font-family="{family}" font-weight="{weight}" font-size="{size:.2f}" '
        f'fill="{fill}" text-anchor="{anchor}">{escape(value)}</text>'
    )


def wrap(value: str, size: float, fit: float, kind: str = "inter") -> list[str]:
    """Le texte sur plusieurs lignes, sans dépasser `fit` de large."""
    lines = [""]
    for word in value.split():
        longer = f"{lines[-1]} {word}".strip()
        if lines[-1] and width_of(longer, size, kind) > fit:
            lines.append(word)
        else:
            lines[-1] = longer
    return lines


def number(n: int) -> str:
    return f"{n:,}".replace(",", "\u202f")


def of(name: str) -> str:
    """« de Léo », « d’Alice »."""
    first = unicodedata.normalize("NFD", name[:1]).lower()[:1]
    return f"d’{name}" if first and first in "aeiouy" else f"de {name}"


FRENCH = {"Silver": "Argent", "Gold": "Or", "Platinum": "Platine", "Diamond": "Diamant"}


def rank_name(rank: str) -> str:
    """« Gold II », tel que le serveur le calcule, devient « Or II », comme sur le site."""
    tier, _, division = rank.partition(" ")
    return f"{FRENCH[tier]} {division}" if tier in FRENCH else rank


def signed(n: int) -> str:
    return f"+{number(n)}" if n >= 0 else f"−{number(-n)}"


def duration(seconds: int) -> str:
    minutes = max(1, round(seconds / 60)) if seconds else 0
    return f"{minutes} min" if minutes < 60 else f"{minutes // 60} h {minutes % 60:02d}"


def flame(x: float, y: float, h: float) -> str:
    """La petite flamme d'une série, la même que sur les profils."""

    def tongue(cx: float, w: float, tall: float, fill: str) -> str:
        steps = [(-.72, .2, -.5, .4, -.36, .54), (-.24, .68, -.3, .84, -.08, 1), (-.06, .84, .16, .76, .2, .58),
                 (.23, .47, .18, .41, .24, .33), (.34, .4, .38, .5, .34, .62), (.6, .46, .68, .2, .42, 0)]  # fmt: skip
        k = h / 80

        def at(a: float, b: float) -> str:
            return f"{x + k * (cx + a * w):.2f} {y + k * (79 - b * tall):.2f}"

        curves = "".join(f"C{at(*c[0:2])} {at(*c[2:4])} {at(*c[4:6])}" for c in steps)
        return f'<path d="M{at(-.42, 0)}{curves}Z" fill="{fill}"/>'

    return tongue(29, 46, 76, "#FF5A1F") + tongue(30, 22, 36, "#FFC93C")


# ── les formes
class Canvas:
    """Accumule le dessin ; donne des identifiants uniques aux dégradés et découpes."""

    def __init__(self, height: float, width: float = WIDTH) -> None:
        self.w, self.h, self._defs, self._body, self._n = width, height, [], [], 0

    def __iadd__(self, svg: str) -> "Canvas":
        self._body.append(svg)
        return self

    def _id(self) -> str:
        self._n += 1
        return f"i{self._n}"

    def ground(self, x, y, w, h, base: str, glow: str, rx=0.9, ry=1.0, stop=0.8, left=False, r=0) -> None:
        """Un aplat et sa lumière dans le coin du haut, comme les briques du site."""
        g = self._id()
        self._defs.append(
            f'<radialGradient id="{g}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" '
            f'gradientTransform="translate({x if left else x + w} {y}) scale({w * rx} {h * ry})">'
            f'<stop offset="0" stop-color="{glow}"/><stop offset="{stop}" stop-color="{glow}" stop-opacity="0"/></radialGradient>'
        )
        self += self.rect(x, y, w, h, base, r) + self.rect(x, y, w, h, f"url(#{g})", r)

    def fade(self, x, y, w, h, color: str, solid: float, clear: float) -> None:
        """Le dessin s'efface vers le bas : plein à `solid` du bas, absent à `clear`."""
        g = self._id()
        self._defs.append(
            f'<linearGradient id="{g}" x1="0" y1="1" x2="0" y2="0"><stop offset="{solid}" stop-color="{color}"/>'
            f'<stop offset="{clear}" stop-color="{color}" stop-opacity="0"/></linearGradient>'
        )
        self += self.rect(x, y, w, h, f"url(#{g})")

    def rect(self, x, y, w, h, fill: str, r: float = 0, opacity: float = 1) -> str:
        return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" fill-opacity="{opacity}"/>'

    def clip(self, x, y, w, h, r: float = 0) -> str:
        c = self._id()
        self._defs.append(f'<clipPath id="{c}"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/></clipPath>')
        return f'<g clip-path="url(#{c})">'

    def cut(self, points: list[tuple[float, float]]) -> str:
        """Comme `clip`, pour une forme à pans coupés."""
        c = self._id()
        self._defs.append(f'<clipPath id="{c}"><polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in points)}"/></clipPath>')
        return f'<g clip-path="url(#{c})">'

    def flames(self, streak: int, x: float, y: float, w: float, h: float) -> None:
        """La série en cours : flammes à 3, brasier à 5, flamme bleue à 8. Elles naissent du fond à gauche."""
        m = self._id()
        self._defs.append(
            f'<linearGradient id="{m}g"><stop offset="0.04" stop-color="#000"/><stop offset="0.36" stop-color="#fff"/></linearGradient>'
            f'<mask id="{m}" maskUnits="userSpaceOnUse" x="{x}" y="{y}" width="{w}" height="{h}">{self.rect(x, y, w, h, f"url(#{m}g)")}</mask>'
        )
        level = 3 if streak >= 8 else 2 if streak >= 5 else 1
        self += f'<g mask="url(#{m})">{art(f"flammes{level}", x, y, w, h)}</g>'

    def head(self, who: Who, x: float, y: float, size: float) -> None:
        """La tête du perso dans un carré à sa couleur."""
        fx, fy = head_at(who)
        w = size * 1.75
        self += self.clip(x, y, size, size, size * 0.3)
        self.ground(x, y, size, size, who.ground, who.light, 1.1, 0.9, 0.78)
        self += fighter(who, x + size / 2 - w * fx, y + size / 2 - w * fy, w) + "</g>"

    def ring(self, rank: str, x: float, y: float, size: float) -> None:
        """Le rang : trois parts d'anneau, allumées selon la division."""
        from math import cos, radians, sin

        tier, _, division = rank.rpartition(" ")
        lit = {"I": 1, "II": 2, "III": 3}.get(division, 3)
        color = TIERS.get(tier or rank, TIERS.get(rank, ACCENT))
        k = size / 100

        def at(a: float) -> str:
            return f"{x + k * (50 + 38 * cos(radians(a - 90))):.2f} {y + k * (50 + 38 * sin(radians(a - 90))):.2f}"

        for i, start in enumerate((0, 120, 240)):
            self += (
                f'<path d="M {at(start + 7)} A {38 * k} {38 * k} 0 0 1 {at(start + 113)}" fill="none" stroke="{color}" '
                f'stroke-width="{15 * k}" stroke-opacity="{1 if i < lit else 0.26}"/>'
            )

    def svg(self) -> str:
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" viewBox="0 0 {self.w} {self.h}">'
            f"<defs>{''.join(self._defs)}</defs>{''.join(self._body)}</svg>"
        )
