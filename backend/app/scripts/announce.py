"""Poste une annonce (nouveau jeu, nouveauté de l'appli) sur tous les
webhooks : canaux globaux + webhook de chaque ligue, dédoublonnés par URL.

Usage :
    python -m app.scripts.announce --title "..." --text "..." [--subtitle "..."]
        [--button-text "..."] [--button-url "..."] [--no-button] [--dry-run]
    python -m app.scripts.announce --b64 <JSON encodé en base64> [--dry-run]
    python -m app.scripts.announce --new-site --league "..." [--dry-run]

--new-site envoie l'affiche du nouveau site dans le salon d'une seule ligue,
avec ses joueurs. En --dry-run, elle est dessinée et son adresse affichée, pour
la regarder avant de l'envoyer.

Le workflow « Annonce » (.github/workflows/announce.yml) le lance sur le VPS
via `--b64` : le texte libre (accents, apostrophes, emojis, retours à la
ligne) traverse ainsi SSH et docker sans aucun souci d'échappement.
Dans --text, un « \\n » littéral vaut un retour à la ligne.
"""

import argparse
import asyncio
import base64
import json
import logging
import re
import sys
import traceback

from app.core.config import get_settings
from app.core.db import async_session, engine
from app.services import notifications
from app.services.targets.base import GameEvent

logger = logging.getLogger("announce")

# L'URL d'un webhook est un secret (Google Chat : key + token dans l'URL ;
# Discord : le token est dans le chemin). Ce script tourne depuis GitHub
# Actions, dont les logs sont publics sur ce dépôt : rien de ce qu'il écrit
# ne doit la contenir, pas même une trace d'erreur.
_WEBHOOK_URL = re.compile(r"https?://[^\s'\"<>]*(?:chat\.googleapis\.com|discord(?:app)?\.com/api/webhooks)[^\s'\"<>]*")


def redact(text: str) -> str:
    return _WEBHOOK_URL.sub("<webhook masqué>", text)


class RedactWebhooks(logging.Filter):
    """Masque les URLs de webhook dans chaque ligne de log, trace comprise."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.msg, record.args = redact(record.getMessage()), None
        if record.exc_info:
            record.exc_text = redact("".join(traceback.format_exception(*record.exc_info)).rstrip())
            record.exc_info = None
        return True


def build_event(payload: dict) -> GameEvent:
    title = (payload.get("title") or "").strip()
    text = (payload.get("text") or "").replace("\\n", "\n").strip()
    if not title or not text:
        raise ValueError("title et text sont obligatoires")
    data: dict = {"title": title, "text": text}
    if payload.get("subtitle"):
        data["subtitle"] = payload["subtitle"].strip()
    if payload.get("button", True):
        data["button"] = {
            "text": payload.get("button_text") or "OUVRIR L'APPLI",
            "url": payload.get("button_url") or get_settings().counter_url,
        }
    return GameEvent(type="announcement", data=data)


def _parse(argv: list[str]) -> tuple[dict, bool]:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--b64", help="payload JSON encodé en base64")
    parser.add_argument("--title")
    parser.add_argument("--subtitle")
    parser.add_argument("--text")
    parser.add_argument("--button-text")
    parser.add_argument("--button-url")
    parser.add_argument("--no-button", action="store_true")
    parser.add_argument("--new-site", action="store_true", help="l'affiche du nouveau site")
    parser.add_argument("--league", help="avec --new-site : la ligue à prévenir")
    parser.add_argument("--dry-run", action="store_true", help="liste les canaux sans rien envoyer")
    args = parser.parse_args(argv)
    if args.b64:
        payload = json.loads(base64.b64decode(args.b64).decode("utf-8"))
    else:
        payload = {
            "title": args.title,
            "subtitle": args.subtitle,
            "text": args.text,
            "button_text": args.button_text,
            "button_url": args.button_url,
            "button": not args.no_button,
            "new_site": args.new_site,
            "league": args.league,
        }
    dry_run = args.dry_run or bool(payload.get("dry_run"))
    return payload, dry_run


async def _new_site(league: str, dry_run: bool) -> int:
    try:
        async with async_session() as session:
            done = await notifications.send_new_site(session, league, dry_run=dry_run)
    finally:
        await engine.dispose()
    if done is None:
        print(f"::error title=Annonce::Pas de salon pour « {league} ». L'adresse se règle sur le site, dans Ma ligue → Annonces.")
        return 1
    poster, count, sent = done
    state = "prête, rien n'est parti" if dry_run else "envoyée" if sent else "PAS envoyée"
    print(f"::notice title=Nouveau site::{league}, {count} joueurs : {state}. {poster}")
    return 0 if sent or dry_run else 1


async def _amain(payload: dict, dry_run: bool) -> int:
    if payload.get("new_site"):
        return await _new_site(payload.get("league") or "", dry_run)
    event = build_event(payload)
    try:
        async with async_session() as session:
            results = await notifications.announce(session, event, dry_run=dry_run)
    finally:
        await engine.dispose()

    if not results:
        logger.error("Aucun webhook configuré : annonce envoyée nulle part.")
        return 1
    if dry_run:
        print(f"::notice title=Annonce (dry-run)::Partirait sur : {', '.join(results)}")
        return 0
    sent = [name for name, ok in results.items() if ok]
    failed = [name for name, ok in results.items() if not ok]
    # Annotation GitHub Actions : le résultat se lit sans ouvrir les logs.
    print(f"::notice title=Annonce::Envoyée sur : {', '.join(sent) or 'aucun canal'}")
    if failed:
        print(f"::warning title=Annonce::Échec sur : {', '.join(failed)}")
    return 0 if sent else 1


def main(argv: list[str] | None = None) -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    for handler in logging.getLogger().handlers:
        handler.addFilter(RedactWebhooks())
    # httpx logue chaque requête en INFO avec l'URL complète : on ne garde
    # que ses erreurs (masquées par le filtre ci-dessus).
    logging.getLogger("httpx").setLevel(logging.WARNING)
    payload, dry_run = _parse(sys.argv[1:] if argv is None else argv)
    try:
        code = asyncio.run(_amain(payload, dry_run))
    except Exception:
        # Une erreur httpx cite l'URL appelée : la trace passe par redact.
        print(redact(traceback.format_exc()), file=sys.stderr)
        code = 1
    sys.exit(code)


if __name__ == "__main__":
    main()
