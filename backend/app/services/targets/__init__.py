"""Où partent les messages : Google Chat ou Discord."""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models import WebhookTarget
from app.services.targets.base import NotificationTarget
from app.services.targets.discord import DiscordTarget
from app.services.targets.google_chat import GoogleChatTarget

_BUILDERS = {"google_chat": GoogleChatTarget, "discord": DiscordTarget}


def target_for_url(url: str) -> NotificationTarget:
    """League webhooks store a bare URL — infer the target kind from it.
    Discord webhook URLs are structurally recognizable; anything else is
    treated as a Google Chat webhook."""
    if "discord.com/api/webhooks" in url or "discordapp.com" in url:
        return DiscordTarget(url)
    return GoogleChatTarget(url)


async def load_targets(session: AsyncSession) -> dict[str, NotificationTarget]:
    rows = (await session.execute(select(WebhookTarget))).scalars().all()
    configured: dict[str, str | None] = {r.target: r.url for r in rows if r.enabled}

    # Fall back to env vars for any target with no DB row yet, so a freshly
    # migrated deployment keeps notifying without an extra POST /webhooks call.
    settings = get_settings()
    configured.setdefault("google_chat", settings.google_chat_webhook)
    configured.setdefault("discord", settings.discord_webhook_url)
    return {name: _BUILDERS[name](url) for name, url in configured.items() if name in _BUILDERS and url}
