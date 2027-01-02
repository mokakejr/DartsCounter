from fastapi import APIRouter

from app.routers import (
    admin,
    auth,
    brackets,
    elo,
    fighters,
    games,
    leagues,
    live,
    players,
    seasons,
    shop,
    stats,
    tournaments,
    webhooks,
)

api_router = APIRouter()
api_router.include_router(admin.router)
api_router.include_router(auth.router)
api_router.include_router(brackets.router)
api_router.include_router(elo.router)
api_router.include_router(fighters.router)
api_router.include_router(games.router)
api_router.include_router(leagues.router)
api_router.include_router(live.router)
api_router.include_router(players.router)
api_router.include_router(seasons.router)
api_router.include_router(shop.router)
api_router.include_router(stats.router)
api_router.include_router(tournaments.router)
api_router.include_router(webhooks.router)
