"""Les tâches programmées. Les heures sont celles de Paris, été comme hiver."""

import logging
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app.core.db import async_session

logger = logging.getLogger(__name__)

PARIS = ZoneInfo("Europe/Paris")
scheduler = AsyncIOScheduler(timezone=PARIS)


async def run_morning_news() -> None:
    from app.services.notifications import send_morning_news

    async with async_session() as session:
        await send_morning_news(session)


async def run_day_summaries() -> None:
    from app.services.notifications import send_day_summaries

    async with async_session() as session:
        await send_day_summaries(session)


async def run_week_recaps() -> None:
    from app.services.notifications import send_week_recaps

    async with async_session() as session:
        sent = await send_week_recaps(session)
    logger.info("Weekly recap: sent to %d league(s)", sent)


async def run_ownership_inheritance() -> None:
    from app.services.leagues import run_ownership_inheritance as _run

    async with async_session() as session:
        transferred = await _run(session)
    if transferred:
        logger.info("Ownership inheritance: %d league(s) transferred", transferred)


async def run_league_maintenance() -> None:
    """Nightly: purge 30-day-old feed events (Pantheon records are exempt —
    separate table) and refresh the Pantheon pillars."""
    from app.services import posters
    from app.services.league_events import evaluate_pantheon, purge_expired_events

    async with async_session() as session:
        purged = await purge_expired_events(session)
        await evaluate_pantheon(session)
    posters.purge()
    logger.info("League maintenance: %d expired feed event(s) purged", purged)


def purge_live_matches() -> None:
    from app.services.live import purge_expired

    purged = purge_expired()
    if purged:
        logger.info("Live matches: %d expired room(s) purged", purged)


async def close_stale_live_matches() -> None:
    from app.services.live import close_stale_matches

    closed = await close_stale_matches()
    if closed:
        logger.info("Live matches: %d stale match(es) auto-closed (15 min idle)", len(closed))


async def run_season_rollover() -> None:
    from app.services.seasons import rollover_if_needed

    async with async_session() as session:
        await rollover_if_needed(session)


async def run_tournament_maintenance() -> None:
    from app.services.tournaments import run_tournament_jobs

    async with async_session() as session:
        await run_tournament_jobs(session)


def setup_jobs() -> None:
    # Juste après minuit : la saison est mensuelle, la clôture doit tomber le
    # 1er au plus tôt pour que les parties du nouveau mois comptent dans le
    # nouveau classement et pas dans le palmarès qu'on vient de figer.
    # Quotidien plutôt que mensuel : si le conteneur redémarre pile le 1er, le
    # lendemain rattrape (end_date est dépassée), là où un cron mensuel
    # sauterait le mois.
    scheduler.add_job(
        run_season_rollover,
        CronTrigger(hour=0, minute=5, timezone=PARIS),
        id="season_rollover",
        replace_existing=True,
    )
    scheduler.add_job(
        run_tournament_maintenance,
        CronTrigger(minute="*/30", timezone=PARIS),
        id="tournament_maintenance",
        replace_existing=True,
    )
    scheduler.add_job(
        purge_live_matches,
        CronTrigger(minute="*/30", timezone=PARIS),
        id="live_matches_purge",
        replace_existing=True,
    )
    scheduler.add_job(
        close_stale_live_matches,
        CronTrigger(minute="*/2", timezone=PARIS),
        id="live_matches_stale",
        replace_existing=True,
    )
    # Repassent souvent mais n'envoient qu'une fois (services/once.py) : un
    # redémarrage à 9 h ou à 18 h 30 ne fait rien perdre.
    scheduler.add_job(
        run_morning_news,
        CronTrigger(hour="9-18", minute="*/10", timezone=PARIS),
        id="morning_news",
        replace_existing=True,
    )
    scheduler.add_job(
        run_day_summaries,
        CronTrigger(hour="18-20", minute="*/2", timezone=PARIS),
        id="day_summaries",
        replace_existing=True,
    )
    scheduler.add_job(
        run_week_recaps,
        CronTrigger(day_of_week="fri", hour="16-17", minute="*/10", timezone=PARIS),
        id="week_recaps",
        replace_existing=True,
    )
    scheduler.add_job(
        run_ownership_inheritance,
        CronTrigger(hour=4, minute=30, timezone=PARIS),
        id="ownership_inheritance",
        replace_existing=True,
    )
    scheduler.add_job(
        run_league_maintenance,
        CronTrigger(hour=4, minute=0, timezone=PARIS),
        id="league_maintenance",
        replace_existing=True,
    )
