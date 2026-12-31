"""Les mêmes messages pour Discord : l'affiche devient l'image d'un embed."""

from app.services.targets.base import GameEvent
from app.services.targets.post import post

COLOR = 0xFF2D3F


class DiscordTarget:
    def __init__(self, url: str) -> None:
        self.url = url

    async def send(self, event: GameEvent) -> None:
        await post(self.url, _poster_body(event.data) if event.type == "poster" else _announcement_body(event.data))


def _poster_body(data: dict) -> dict:
    body: dict = {"content": data["text"]}
    embed: dict = {"color": COLOR}
    if data.get("image_url"):
        embed["image"] = {"url": data["image_url"]}
    if data.get("buttons"):
        (label, url), *others = data["buttons"]
        embed |= {"title": label, "url": url}
        if others:
            embed["description"] = "\n".join(f"[{text}]({link})" for text, link in others)
    if len(embed) > 1:
        body["embeds"] = [embed]
    return body


def _announcement_body(data: dict) -> dict:
    description = data["text"]
    if data.get("subtitle"):
        description = f"*{data['subtitle']}*\n\n{description}"
    button = data.get("button")
    if button:
        description += f"\n\n[{button['text']}]({button['url']})"
    return {"embeds": [{"title": data["title"], "description": description, "color": COLOR}]}
