"""Les affiches des messages. Chaque fonction reçoit des données déjà calculées et rend un SVG.

Tout est placé en points sur 400 de large ; les tailles viennent des maquettes validées.
"""

from app.services.posters.kit import (
    ACCENT, BG, CK, CK_GLOW, CK_INK, CK_SOFT, CK_TEXT, MUTED, NEON, NIGHT, PAPER, PINK, TEXT, Canvas, Who,
    art, duration, fighter, flame, head_at, mix, number, of, signed, text, trophy, width_of, wrap,
)  # fmt: skip

STAND = mix(CK[0], 0.34, CK_GLOW)
# mode → (décor art/jeu-*.webp, nom affiché). Mêmes noms que pwa-dashboard/src/lib/modes.js.
MODES = {
    "Cricket": ("cricket", "Cricket"), "SuperCricket": ("superCricket", "Super Cricket"),
    "Mexicain": ("mexicain", "Mexicain"), "Shanghai": ("shanghai", "Shanghai"),
    "ShanghaiBull": ("shanghai", "Shanghai Bull"), "ShanghaiRandom": ("shanghai", "Shanghai Random"),
    "ShanghaiCrazy": ("shanghai", "Shanghai Crazy"), "FiftyOne": ("fiftyOne", "51"),
    "301": ("x501", "301"), "501": ("x501", "501"), "Killer": ("killer", "Killer"),
    "Golf": ("golf", "Golf"), "Handicap": ("handicap", "Handicap"),
    "PatateChaude": ("patate", "Patate chaude"), "RoiDeLaCible": ("roi", "Roi de la cible"),
    "HalveIt": ("halveIt", "Halve It"), "Bob27": ("bob27", "Bob’s 27"),
    "RoundTheClock": ("roundTheClock", "Le tour"),
}  # fmt: skip


def mode_name(mode: str) -> str:
    return MODES.get(mode, ("", mode))[1]


def _halves(c: Canvas, a: Who, b: Who, y: float, h: float, head: float, size: float, x: float = 0, w: float = 400) -> None:
    """Deux visages en gros plan, coupés en biais, comme les duels du site. `head` : la hauteur des têtes."""
    slant, mid = w * 0.07, x + w / 2
    for who, at, left in ((a, 0.26, True), (b, 0.75, False)):
        edge = x if left else x + w
        gap = -1.5 if left else 1.5
        c += c.cut([(edge, y), (mid + slant + gap, y), (mid - slant + gap, y + h), (edge, y + h)])
        c.ground(x, y, w, h, who.ground, who.light, 0.9, 0.9, left=left)
        fx, fy = head_at(who)
        c += fighter(who, x + w * at - size * fx, y + head - size * fy, size) + "</g>"


def _rows(c: Canvas, rows: list, y: float, step: float, height: float) -> None:
    """Le tableau du Cricket : une ligne par joueur, l'Elo à la couleur de sa ligne."""
    for i, (who, *middle, delta) in enumerate(rows):
        top = y + i * step
        color = CK[min(9, round(i * 9 / max(1, len(rows) - 1)))]
        mid = top + height / 2
        c += c.rect(16, top, 368, height, CK_TEXT, 12, 0.06)
        x = 26.0
        if middle[0] is not None:
            c += text(middle[0], 31, mid + 7, 18, fill=CK_SOFT, anchor="middle")
            x = 46
        side = height - 8
        c.head(who, x, top + 4, side)
        limit = 208 if len(middle) > 2 else 250
        c += text(who.name, x + side + 9, mid + 8.5, 22, fill=CK_TEXT, fit=limit - x - side - 14)
        if len(middle) > 2:
            c += text(middle[2], 262, mid + 7, 19, fill=CK_TEXT, anchor="end", fit=58)
        c += text(middle[1], 306, mid + 5.5, 15, kind="inter", fill=CK_SOFT, anchor="end")
        if delta is None:  # aucune partie classée : pas d'Elo à montrer
            continue
        c += text(signed(delta), 374, mid + 9.5, 25, fill=color, anchor="end", fit=64)


# ═══ Ce qui ouvre le fil ═══
def playing(players: list[Who], title: str = "Ça joue") -> str:
    """« Ça joue » : les premiers de la journée, et les gradins qui se remplissent."""
    c = Canvas(400)
    if len(players) == 2:
        _halves(c, *players, 0, 344, 208, 370)
    else:
        shown = players[:6]
        w = 400 / len(shown)
        for i, who in enumerate(shown):
            c += c.clip(i * w, 0, w + 0.5, 344)
            c.ground(i * w, 0, w + 0.5, 344, who.ground, who.light, 1.2, 0.7)
            size = min(206, max(150, w * 1.9))
            c += fighter(who, i * w + w / 2 - size / 2, 322 - size, size) + "</g>"
    # Un accent monte plus haut que les capitales : le titre descend d'autant.
    y = 114 if title[0] in "ÀÂÉÈÊ" else 92
    c += text(title, 200, y, 88, anchor="middle", fit=360)
    c += art("gradins", 0, 290, 400, 62) + c.rect(0, 344, 400, 56, STAND)
    if len(players) == 2:
        c += text(players[0].name, 18, 386, 34, fit=140) + text(players[1].name, 382, 386, 34, anchor="end", fit=140)
        c += text("contre", 200, 378, 17, kind="inter", anchor="middle")
    else:
        for i, who in enumerate(shown):
            c += text(who.name, i * w + w / 2, 382, 27, anchor="middle", fit=w - 14)
    return c.svg()


def _challenge(height: float) -> Canvas:
    c = Canvas(height)
    base = mix(NEON, 0.3, BG)
    c.ground(0, 0, 400, height, base, mix(NEON, 0.78, BG), 1.0, 0.9, 0.78)
    c += art("cible", 150, -70, 330, 330, 'opacity="0.55"') + art("dart", 232, -12, 176, 176)
    c.fade(0, 0, 400, height, base, 0.34, 0.72)
    return c


def challenge_open(title: str, rule: str, days: str, tries: int) -> str:
    c = _challenge(320)
    rows = wrap(rule, 17, 360)
    top = 264 - 22 * (len(rows) - 1)
    c += text(title, 20, top - 32, 80, fit=360)
    for i, row in enumerate(rows):
        c += text(row, 20, top + 22 * i, 17, kind="inter")
    return (c.__iadd__(text(f"{days}, {tries} essais", 20, 300, 25, fill=ACCENT))).svg()


def challenge_last_day(title: str, lead: str | None, waiting: list[Who]) -> str:
    c = _challenge(330)
    c += text("Dernier", 20, 158, 74) + text("jour", 20, 236, 74)
    c += text(lead or title, 20, 266, 18, kind="inter", fit=360)
    x = 20.0
    for who in waiting[:4]:
        c.head(who, x, 278, 40)
        x += 47
    more = len(waiting) - 4
    label = f"et {more} autre{'s' * (more > 1)} ont encore un essai" if more > 0 else "ont encore un essai" if len(waiting) > 1 else "a encore un essai"
    if waiting:
        c += text(label, x + 6, 304, 16, kind="inter", fit=374 - x)
    return c.svg()


def podium(title: str, winners: list[tuple[Who, str]]) -> str:
    c = Canvas(420)
    c.ground(0, 0, 400, 420, NIGHT, mix(PINK, 0.62, NIGHT), 0.9, 0.5, 0.78)
    c += art("papel", -16, 0, 432, 90) + text(title, 200, 142, 58, fill=PAPER, anchor="middle", fit=352)
    spots = [(1, 12, 116, 0.8), (0, 133, 134, 1.0), (2, 272, 116, 0.68)]
    for i, x, w, share in spots:
        if i >= len(winners):
            continue
        who, score = winners[i]
        h, big = 250 * share, i == 0
        y = 420 - h
        c += c.clip(x, y, w, h + 20, 18)
        c.ground(x, y, w, h + 20, who.ground, who.light, 1.2, 0.9, 0.78)
        size = 200 if big else 158
        c += fighter(who, x + w / 2 - size / 2, y - 5, size)
        c.fade(x, y, w, h, who.ground, 0.36, 0.62)
        c += text(score, x + 12, 420 - 42, 78 if big else 50, fill=PAPER, fit=w - 22)
        c += text(who.name, x + 12, 420 - 13, 25 if big else 21, fill=PAPER, fit=w - 22) + "</g>"
    return c.svg()


def champion(month: str, who: Who, rating: int, rank: str, others: list[tuple[Who, int]]) -> str:
    below = 52 * len(others[:2])
    c = Canvas(376 + below)
    c.ground(0, 0, 400, c.h, who.ground, who.light, 0.9, 0.7)
    c += fighter(who, 152, -16, 340)
    c.fade(0, 0, 400, 376, who.ground, 0.2, 0.52)
    c.fade(0, 376 - 1, 400, below + 1, who.ground, 1, 1)
    c += trophy("dominator", 14, 10, 96) + text(f"Champion {month}", 20, 176, 18, kind="inter")
    c += text(who.name, 20, 238, 54, fit=290) + text(number(rating), 20, 336, 104, fit=360)
    c.ring(rank, 18, 343, 30)
    c += text(rank, 56, 367, 23)
    for i, (other, elo) in enumerate(others[:2]):
        top = 376 + i * 50
        c += c.rect(12, top, 376, 46, BG, 14, 0.38) + text(i + 2, 34, top + 31, 22, anchor="middle")
        c.head(other, 54, top + 3, 40)
        c += text(other.name, 106, top + 32, 23, fit=170) + text(number(elo), 372, top + 33, 27, anchor="end")
    return c.svg()


# ═══ Les réponses dans le fil ═══
def _per_line(n: int) -> int:
    return n if n <= 4 else -(-n // 2)


def _strip(n: int) -> int:
    return 56 if n <= 4 else 102


def _everyone(c: Canvas, people: list[tuple[Who, int | None]], top: float, none: str = "") -> None:
    """L'Elo de chacun, sur deux lignes au-delà de quatre : personne n'est caché derrière un « +1 »."""
    cols = _per_line(len(people))
    step = 368 / max(3, cols)
    for i, (who, d) in enumerate(people):
        x, y = 16 + i % cols * step, top + 10 + i // cols * 46
        c.head(who, x, y, 36)
        value = none if d is None else signed(d)
        if value:
            c += text(who.name, x + 44, y + 14, 12.5, kind="inter", fill=MUTED, fit=step - 50) + text(value, x + 44, y + 35, 20)
        else:
            c += text(who.name, x + 44, y + 24, 14, kind="inter", fit=step - 50)


def result(mode: str, winner: Who, delta: int | None, others: list[tuple[Who, int | None]],
           fact: dict | None = None) -> str:  # fmt: skip
    """Une partie finie. Un seul fait marquant au plus : {kind, title, sub, value}."""
    strip = _strip(len(others))
    c = Canvas(166 + (78 if fact else 0) + strip)
    c.ground(0, 0, 400, c.h, winner.ground, winner.light, 0.9, 1.0)
    streak = fact["value"] if fact and fact["kind"] == "streak" else 0
    c += c.clip(0, 0, 400, 166)
    if streak:
        c.flames(streak, 190, 16, 210, 180)
    c += fighter(winner, 186, -10, 226) + "</g>"
    c += text(mode_name(mode), 18, 34, 16, kind="inter", fill=mix(TEXT, 0.82, winner.color))
    c += text(f"{winner.name} gagne", 18, 81, 39, fit=200)
    if delta is not None:
        c += text(signed(delta), 18, 154, 76, fit=196)
    bottom = c.h - strip
    if fact:
        c += c.rect(0, 166, 400, bottom - 166, winner.ground) + c.rect(10, 174, 380, 62, TEXT, 16)
        x = 84.0
        if fact["kind"] == "streak":
            c += flame(26, 179, 52)
            x = 76
        elif fact["kind"] == "rank":
            c.ring(fact["value"], 22, 181, 48)
        elif fact["kind"] == "first":
            c += f'<circle cx="46" cy="205" r="24" fill="{winner.color}"/>' + text(1, 46, 217, 30, fill=BG, anchor="middle")
        else:
            c += trophy(fact["value"], 14, 172, 66)
        c += text(fact["title"], x, 207 if fact.get("sub") else 216, 27, fill=BG, fit=376 - x)
        if fact.get("sub"):
            c += text(fact["sub"], x, 226, 14, kind="inter", fill=BG, fit=376 - x)
    c += c.rect(0, bottom, 400, strip, mix(winner.ground, 0.48, BG))
    _everyone(c, others, bottom)
    return c.svg()


def tie(mode: str, players: list[tuple[Who, int | None]]) -> str:
    """Égalité : les deux premiers face à face, tout le monde en dessous."""
    strip = _strip(len(players))
    c = Canvas(234 + strip)
    _halves(c, players[0][0], players[1][0], 0, 236, 158, 300)
    c += text("Égalité", 200, 62, 58, anchor="middle") + text(mode_name(mode), 200, 88, 16, kind="inter", anchor="middle")
    c += c.rect(0, 234, 400, strip, BG, 0, 0.86)
    _everyone(c, players, 234, "=")
    return c.svg()


def rematch(a: Who, b: Who, wins_a: int, wins_b: int) -> str:
    c = Canvas(290)
    _halves(c, a, b, 0, 290, 158, 300)
    c += text("Revanche ?", 200, 62, 58, anchor="middle") + c.rect(0, 234, 400, 56, BG, 0, 0.86)
    c += text(a.name, 16, 273, 27, fit=128) + text(b.name, 384, 273, 27, anchor="end", fit=128)
    if wins_a == wins_b:
        c += text(wins_a, 186, 275, 34, anchor="end") + text("partout", 193, 272, 17, kind="inter")
    else:
        c += text(f"{wins_a} à {wins_b}", 200, 275, 32, anchor="middle")
    return c.svg()


def _solo(who: Who, height: float) -> Canvas:
    c = Canvas(height)
    c.ground(0, 0, 400, height, who.ground, who.light, 0.9, 1.0)
    c += fighter(who, 172, -14, 262)
    c.fade(0, 0, 400, height, who.ground, 0.18, 0.56)
    return c


def challenge_player(who: Who) -> str:
    """Une provocation sans adversaire désigné."""
    c = _solo(who, 236)
    return c.__iadd__(text("Qui ose ?", 18, 192, 54) + text(f"{who.name} vous attend.", 18, 218, 17, kind="inter", fit=360)).svg()


def who_plays(who: Who) -> str:
    c = _solo(who, 236)
    c += text("Qui joue ?", 18, 192, 54)
    return c.__iadd__(text(f"{who.name} attend devant la cible.", 18, 218, 17, kind="inter", fit=360)).svg()


def welcome(who: Who, rating: int, label: str = "Elo de départ") -> str:
    c = _solo(who, 236)
    c += text("Bienvenue", 18, 74, 17, kind="inter") + text(who.name, 18, 128, 50, fit=196)
    return c.__iadd__(text(number(rating), 18, 192, 60) + text(label, 18, 218, 17, kind="inter")).svg()


def connected(who: Who, league: str) -> str:
    c = _solo(who, 236)
    c += text("C’est branché", 18, 192, 46, fit=364)
    return c.__iadd__(text(f"Les messages de {league} arrivent ici.", 18, 218, 17, kind="inter", fit=364)).svg()


def day(weekday: str, who: Who, delta: int, rank: str | None, rows: list[tuple[Who, int, int, int]]) -> str:
    """Le bilan : rows = (joueur, victoires, parties, Elo)."""
    shown = rows[:20]
    c = Canvas(312 + len(shown) * 50 + 20)
    c.ground(0, 0, 400, c.h, who.ground, who.light, 0.9, 0.5)
    c += fighter(who, 142, -14, 330)
    c += text(weekday, 20, 56, 46, fit=230) + text(f"pour {who.name}", 20, 108, 46, fit=220)
    c += text(signed(delta), 20, 228, 108, fit=236)
    if rank:
        c.ring(rank, 18, 244, 38)
        c += text(f"Passe {rank}", 66, 272, 24, fit=180)
    c += c.rect(12, 304, 376, len(shown) * 50 + 16, CK_INK, 20)
    _rows(c, [(w, None, f"{v} sur {n}", d) for w, v, n, d in shown], 312, 50, 46)
    return c.svg()


def evening(data: dict) -> str:
    """data : title, star, delta, wins, games, comeback, slap, rows = (joueur, victoires, parties, Elo).
    comeback et slap : (joueur, grand texte, petit texte), ou None."""
    star: Who = data["star"]
    rows = data["rows"][:20]
    cells = [(t, *data[k]) for k, t in (("comeback", "La remontada"), ("slap", "La claque")) if data.get(k)]
    y_rows = 338 + (180 if cells else 0)
    c = Canvas(y_rows + len(rows) * 50 + 16)
    c += c.rect(0, 0, 400, c.h, BG) + c.clip(0, -20, 400, 350, 18)
    c.ground(0, 0, 400, 330, star.ground, star.light, 0.9, 0.9)
    c += fighter(star, 112, 26, 320)
    c.fade(0, 0, 400, 330, star.ground, 0.12, 0.44)
    c += text(data["title"], 20, 36, 18, kind="inter", fit=360) + text(star.name, 20, 136, 80, fit=210)
    wins, games = data["wins"], data["games"]
    if data["delta"]:
        c += text(signed(data["delta"]), 20, 284, 98, fit=300)
        c += text(f"{wins} victoire{'s' * (wins > 1)} en {games} partie{'s' * (games > 1)}", 20, 312, 17, kind="inter")
    else:  # que des parties amicales : pas d'Elo à montrer
        c += text(wins, 20, 276, 98) + text(f"victoire{'s' * (wins > 1)}", 32 + _w(wins, 98), 276, 40)
        c += text(f"en {games} partie{'s' * (games > 1)}", 20, 312, 17, kind="inter")
    c += "</g>"
    w = 196 if len(cells) == 2 else 400
    for i, (title, who, big, small) in enumerate(cells):
        x = i * 204
        c += c.clip(x, 338, w, 172, 18)
        c.ground(x, 338, w, 172, who.ground, who.light, 1.0, 1.0)
        c += fighter(who, x + w - 126, 322, 160)
        c.fade(x, 338, w, 172, who.ground, 0.4, 0.7)
        c += text(big, x + 14, 450, 48, fit=w - 28) + text(title, x + 14, 476, 22)
        c += text(small, x + 14, 496, 14, kind="inter", fit=w - 28) + "</g>"
    c += c.rect(0, y_rows, 400, c.h - y_rows, CK_INK, 18)
    _rows(c, [(p, None, f"{v} sur {n}", d) for p, v, n, d in rows], y_rows + 8, 50, 46)
    return c.svg()


# ═══ Le récap du vendredi : la une ═══
def week(data: dict) -> str:
    """data : star, delta, wins, games, streak, total, days, mode, mode_games, duel, coup, longest, rows."""
    star: Who = data["star"]
    rows = data["rows"][:30]
    duo, coup, longest = data.get("duel"), data.get("coup"), data.get("longest")
    y_duel = 330 + 8 + 172 + 8
    y_facts = y_duel + (236 if duo else 0)
    y_table = y_facts + (180 if coup or longest else 0)
    c = Canvas(y_table + 46 + len(rows) * 45 + 14)
    c += c.rect(0, 0, 400, c.h, BG) + c.clip(0, -20, 400, 350, 18)
    c.ground(0, 0, 400, 330, star.ground, star.light, 0.9, 0.9)
    if data["streak"] >= 3:
        c.flames(data["streak"], 116, 30, 330, 300)
    c += fighter(star, 116, -10, 336)
    c.fade(0, 0, 400, 330, star.ground, 0.12, 0.44)
    c += text(f"La semaine {of(star.name)[:2]}".rstrip(), 20, 74, 20, kind="inter") + text(star.name, 20, 174, 84, fit=210)
    c += text(signed(data["delta"]), 20, 284, 98, fit=300)
    wins, games = data["wins"], data["games"]
    c += text(f"{wins} victoire{'s' * (wins > 1)} en {games} partie{'s' * (games > 1)}", 20, 312, 17, kind="inter") + "</g>"

    # Les parties, jour par jour
    c += c.clip(0, 338, 196, 172, 18)
    c.ground(0, 338, 196, 172, mix(CK[4], 0.15, CK_INK), mix(CK[4], 0.58, CK_INK), 1.0, 0.9, 0.78)
    c += text(data["total"], 14, 392, 48) + text("parties" if data["total"] > 1 else "partie", 22 + _w(data["total"], 48), 392, 24)
    top, slot = max(n for _, n in data["days"]) or 1, 168 / len(data["days"])
    for i, (letter, n) in enumerate(data["days"]):
        x, h = 14 + i * slot, max(4, 46 * n / top) if n else 4
        c += c.rect(x + 1.5, 482 - h, slot - 6, h, CK[0], min(6, h / 2), 1 if n else 0.3)
        c += text(letter, x + slot / 2 - 1.5, 499, 12, kind="semi", anchor="middle")
        if n:
            c += text(n, x + slot / 2 - 1.5, 477 - h, 15, anchor="middle")
    c += "</g>" + c.clip(204, 338, 196, 172, 18)
    c += art(f"jeu-{MODES.get(data['mode'], ('halveIt', ''))[0]}", 198, 332, 208, 194)
    c += text(data["mode_games"], 218, 451, 50) + text(mode_name(data["mode"]), 218, 477, 22, fit=168)
    c += text("le jeu de la semaine", 218, 497, 14, kind="inter", fit=168) + "</g>"

    if duo:
        a, b, wins_a, wins_b = duo
        c += c.clip(0, y_duel, 400, 228, 18)
        _halves(c, a, b, y_duel, 228, 112, 320)
        c.fade(0, y_duel, 400, 228, BG, 0.1, 0.52)
        c += text("Le duel de la semaine", 200, y_duel + 34, 24, anchor="middle")
        left, right = _w(wins_a, 70), _w(wins_b, 70)
        base = y_duel + 212
        c += text(wins_a, 16, base, 70) + text(a.name, 25 + left, base, 27, fit=165 - left)
        c += text(wins_b, 384, base, 70, anchor="end") + text(b.name, 375 - right, base, 27, anchor="end", fit=165 - right) + "</g>"
    if coup:
        who, delta, against = coup
        c += c.clip(0, y_facts, 196, 172, 18)
        c.ground(0, y_facts, 196, 172, who.ground, who.light, 1.0, 1.0)
        c += fighter(who, 70, y_facts - 16, 160)
        c.fade(0, y_facts, 196, 172, who.ground, 0.4, 0.7)
        c += text(signed(delta), 14, y_facts + 112, 48, fit=168) + text("Le gros coup", 14, y_facts + 138, 22)
        c += text(against, 14, y_facts + 158, 14, kind="inter", fit=168) + "</g>"
    if longest:
        seconds, by = longest
        base = mix(CK[9], 0.26, CK_INK)
        c += c.clip(204, y_facts, 196, 172, 18)
        c.ground(204, y_facts, 196, 172, base, mix(CK[8], 0.58, CK_INK), 1.1, 0.9, 0.72)
        c += trophy("marathon", 316, y_facts + 2, 80, f'transform="rotate(9 356 {y_facts + 42})"')
        c += text(duration(seconds), 218, y_facts + 112, 44, fit=168) + text("La plus longue", 218, y_facts + 138, 22)
        c += text(by, 218, y_facts + 158, 14, kind="inter", fit=168) + "</g>"

    c += c.clip(8, y_table, 384, c.h - y_table - 8, 18)
    c.ground(8, y_table, 384, c.h - y_table - 8, CK_INK, CK_GLOW, 0.9, 0.7, 0.7)
    head = y_table + 34
    c += text("Le tableau", 18, head, 26, fill=CK_TEXT)
    for label, x in (("temps de jeu", 256), ("gagnées", 312), ("Elo", 374)):
        c += text(label, x, head, 12, kind="inter", fill=CK_SOFT, anchor="end")
    _rows(c, [(w, i + 1, f"{v}/{n}", duration(s), d) for i, (w, s, v, n, d) in enumerate(rows)], y_table + 46, 45, 42)
    return (c.__iadd__("</g>")).svg()


def _w(value, size: float) -> float:
    return width_of(str(value), size)


# ═══ La rétro ═══
def years(year: int, people: list[Who]) -> str:
    """Le millésime, et ceux qui ont joué cette année-là : six au plus."""
    shown = people[:6]
    c = Canvas(400)
    base = mix(PINK, 0.24, NIGHT)
    c += c.rect(0, 0, 400, 400, NIGHT)
    c.ground(0, 0, 400, 400, base, mix(PINK, 0.72, NIGHT), 1.0, 0.8, 0.8)
    c += text(year, 200, 176, 196, anchor="middle", fit=372)
    w = 400 / len(shown)
    size = min(250, w * 2.1)
    for i, who in enumerate(shown):
        c += fighter(who, (i + 0.5) * w - size / 2, 344 - size, size)
    c.fade(0, 0, 400, 400, NIGHT, 0.14, 0.4)
    c += text("Vos rétros sont là", 200, 378, 46, anchor="middle", fit=368)
    return c.svg()


# ═══ L'annonce du nouveau site ═══
def new_site(people: list[Who]) -> str:
    """Toute la ligue sur une affiche, puis ce qui change."""
    cols = 4 if len(people) <= 12 else 5 if len(people) <= 20 else 6  # personne ne manque : les cartes rétrécissent
    if len(people) > cols and len(people) % cols == 1:  # ni laissé seul sur sa ligne
        cols += 1
    w = (386 - 6 * (cols - 1)) / cols
    k = w / 92
    rows = -(-len(people) // cols)
    y_mine = 196 + round(rows * (118 * k + 6))
    c = Canvas(y_mine + 176 + 8 + 150 + 8 + 150 + 8)
    base = mix(NEON, 0.24, BG)
    c += c.rect(0, 0, 400, c.h, BG)
    c.ground(0, 0, 400, y_mine, base, mix(NEON, 0.8, BG), 1.0, 0.62, 0.78)
    c += art("cible", 150, -70, 330, 330, 'opacity="0.5"') + art("dart", 196, 62, 136, 136)
    c += text("Nouveau", 18, 88, 80) + text("site", 18, 172, 80)
    for i, who in enumerate(people):
        line = people[i // cols * cols : i // cols * cols + cols]
        x = 200 - (len(line) * (w + 6) - 6) / 2 + i % cols * (w + 6)
        y = 192 + i // cols * (118 * k + 6)
        c += c.clip(x, y, w, 118 * k, 16 * k)
        c.ground(x, y, w, 118 * k, who.ground, who.light, 1.2, 0.9, 0.8)
        c += fighter(who, x - 17 * k, y - 6 * k, 126 * k)
        c.fade(x, y, w, 118 * k, who.ground, 0.2, 0.44)
        c += text(who.name, x + w / 2, y + 109 * k, 20 * k, anchor="middle", fit=80 * k) + "</g>"

    # Ton perso : le même, dans ses quatre tenues
    me = people[0]
    kind = me.fighter.split(".")[0]
    c += c.clip(0, y_mine, 400, 176, 18)
    c.ground(0, y_mine, 400, 176, me.ground, me.light, 0.9, 1.0)
    for i, worn in enumerate(("11", "22", "33", "44")):
        c += fighter(Who("", kind if worn == "11" else f"{kind}.{worn}", me.color), 4 + i * 88, y_mine - 4, 128)
    c.fade(0, y_mine, 400, 176, me.ground, 0.3, 0.56)
    c += text("Choisis ton perso", 18, y_mine + 140, 36, fit=364)
    c += text("Ses couleurs, sa pose et ton pseudo.", 18, y_mine + 163, 16, kind="inter", fit=364) + "</g>"

    def brick(x: float, y: float, ground: str, glow: str, title: str, sub: str, picture: str) -> None:
        nonlocal c
        c += c.clip(x, y, 196, 150, 18)
        c.ground(x, y, 196, 150, ground, glow, 1.0, 0.9, 0.78)
        c += picture
        c.fade(x, y, 196, 150, ground, 0.36, 0.62)
        c += text(title, x + 14, y + 116, 28, fit=168) + text(sub, x + 14, y + 137, 14, kind="inter", fit=168) + "</g>"

    y = y_mine + 184
    red, green, blue = mix(NEON, 0.3, BG), mix(CK[4], 0.15, CK_INK), mix(CK[9], 0.26, CK_INK)
    brick(0, y, red, mix(NEON, 0.78, BG), "Challenges", "Trois essais, un podium",
          art("cible", 60, y - 60, 190, 190, 'opacity="0.55"') + art("dart", 84, y - 6, 110, 110))  # fmt: skip
    brick(204, y, blue, mix(CK[8], 0.58, CK_INK), "Trophées", "Tous redessinés",
          trophy("legend_week", 208, y + 8, 76) + trophy("dominator", 262, y + 2, 88) + trophy("underdog", 326, y + 8, 76))  # fmt: skip
    y += 158
    brick(0, y, green, mix(CK[4], 0.58, CK_INK), "Gradins", "Regarde les parties en direct",
          art("gradins", -30, y + 32, 330, 51))  # fmt: skip
    if len(people) > 1:
        a, b = people[1], people[2 % len(people)]
        c += c.clip(204, y, 196, 150, 18)
        _halves(c, a, b, y, 150, 62, 190, 204, 196)
        c.fade(204, y, 196, 150, BG, 0.3, 0.62)
        c += text("Duels", 218, y + 116, 28) + text("Qui mène, joueur par joueur", 218, y + 137, 14, kind="inter", fit=168) + "</g>"
    return c.svg()


# ═══ La rétro ═══
def year(data, who: Who, foe: Who | None = None) -> str:
    """L'année d'un joueur : son perso devant le millésime, quatre chiffres, son jeu et sa bête noire."""
    c = Canvas(660)
    c.ground(0, 0, 400, 660, who.ground, mix(who.color, 0.92, BG), 1.1, 0.8, 0.82)
    c += text(data.year, 200, 204, 212, anchor="middle", fit=384)
    c += fighter(who, 6, 62, 388)
    c.fade(0, 0, 400, 660, who.ground, 0.44, 0.64)
    style = data.style.title if data.style else ""
    beside = min(150, width_of(style.upper(), 24)) + 14 if style else 0
    c += text(who.name, 18, 400, 72, fit=364 - beside)
    if style:
        c += text("Son style", 382, 372, 14, kind="inter", anchor="end") + text(style, 382, 400, 24, anchor="end", fit=150)

    facts = [(number(data.games), "parties" if data.games > 1 else "partie"), (number(data.wins), "victoires" if data.wins > 1 else "victoire")]
    if data.streak and data.streak.wins > 1:
        facts.append((number(data.streak.wins), "d’affilée"))
    if data.peak:
        facts.append((number(data.peak.elo), "au sommet"))
    x = 18.0
    for value, label in facts:
        c += text(value, x, 458, 46) + text(label, x + 1, 480, 15, kind="inter")
        x += max(width_of(value, 46), width_of(label, 15, "inter")) + 20

    bricks = []
    if data.favourite:
        bricks.append("game")
    if foe:
        bricks.append("foe")
    w = (364 - 12 * (len(bricks) - 1)) / max(1, len(bricks))
    for i, kind in enumerate(bricks):
        left = 18 + i * (w + 12)
        c += c.clip(left, 502, w, 140, 18)
        if kind == "game":
            look = MODES.get(data.favourite.mode, ("halveIt", ""))[0]
            c += c.rect(left, 502, w, 140, BG) + art(f"jeu-{look}", left, 502, w, 140, 'preserveAspectRatio="xMidYMid slice"')
            c.fade(left, 502, w, 140, BG, 0.3, 0.72)
            label, value = "Son jeu", mode_name(data.favourite.mode)
        else:
            c.ground(left, 502, w, 140, foe.ground, mix(foe.color, 0.9, BG), 1.1, 0.9)
            c += fighter(foe, left + w / 2 - 80, 490, 160)
            c.fade(left, 502, w, 140, foe.ground, 0.34, 0.7)
            label, value = "Sa bête noire", foe.name
        c += text(label, left + 13, 600, 14, kind="inter") + text(value, left + 13, 632, 26, fit=w - 26) + "</g>"
    return c.svg()
