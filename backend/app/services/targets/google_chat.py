"""Les messages Google Chat : une phrase, une affiche, un bouton."""

from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from app.services.targets.base import GameEvent
from app.services.targets.post import post

NEWS_IMG = "https://fonts.gstatic.com/s/i/short-term/release/googlesymbols/celebration/default/48px.svg"

# Poster avec une threadKey inconnue crée le fil ; la réutiliser y répond.
# C'est ce qui permet de ne jamais avoir à stocker le thread.name renvoyé par
# Google — et le FALLBACK garantit qu'une clé perdue/expirée poste quand même.
REPLY_OPTION = "REPLY_MESSAGE_FALLBACK_TO_NEW_THREAD"


def _threaded_url(url: str) -> str:
    """Ajoute messageReplyOption à l'URL du webhook. Fusion propre des query
    params : les URLs Chat portent déjà ?key=...&token=..., une concaténation
    naïve casserait le webhook."""
    parts = urlsplit(url)
    params = dict(parse_qsl(parts.query, keep_blank_values=True))
    params["messageReplyOption"] = REPLY_OPTION
    return urlunsplit(parts._replace(query=urlencode(params)))


class GoogleChatTarget:
    def __init__(self, url: str) -> None:
        self.url = url

    async def send(self, event: GameEvent) -> None:
        body = _poster_body(event.data) if event.type == "poster" else _announcement_body(event.data)
        url = self.url
        if thread_key := event.data.get("thread_key"):
            body["thread"] = {"threadKey": thread_key}
            url = _threaded_url(url)
        await post(url, body)


def _buttons(*buttons: tuple[str, str]) -> dict:
    return {"buttonList": {"buttons": [{"text": t, "onClick": {"openLink": {"url": u}}} for t, u in buttons]}}


def _poster_body(data: dict) -> dict:
    widgets: list[dict] = []
    if data.get("image_url"):
        image = {"imageUrl": data["image_url"], "altText": data["text"]}
        if data.get("buttons"):
            image["onClick"] = {"openLink": {"url": data["buttons"][0][1]}}
        widgets.append({"image": image})
    if data.get("buttons"):
        widgets.append(_buttons(*data["buttons"]))
    body: dict = {"text": data["text"]}
    if widgets:
        body["cardsV2"] = [{"cardId": "poster", "card": {"sections": [{"widgets": widgets}]}}]
    return body


def _announcement_body(data: dict) -> dict:
    """Annonce libre (nouveau jeu, nouveauté de l'appli) : un titre, un texte,
    et un bouton facultatif vers l'appli."""
    text = "<br>".join(data["text"].splitlines())
    widgets: list[dict] = [{"textParagraph": {"text": text}}]
    button = data.get("button")
    if button:
        widgets += [{"divider": {}}, _buttons((button["text"], button["url"]))]
    header = {"title": data["title"], "imageUrl": NEWS_IMG, "imageType": "CIRCLE"}
    if data.get("subtitle"):
        header["subtitle"] = data["subtitle"]
    return {
        "cardsV2": [{"cardId": "announcement", "card": {"header": header, "sections": [{"widgets": widgets}]}}],
    }
