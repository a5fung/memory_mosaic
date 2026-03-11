from contextlib import asynccontextmanager
from typing import TYPE_CHECKING

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.db.database import get_session, init_db
from app.routers import moments, photos

if TYPE_CHECKING:
    from sqlmodel import Session


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize DB tables on startup."""
    init_db()
    yield


app = FastAPI(
    title="Memory Mosaic API",
    version="0.1.0",
    description="Phase 1 backend: photo ingestion, clustering, and weather enrichment.",
    lifespan=lifespan,
)

# ── CORS ─────────────────────────────────────────────────────────────────────
# Allow Expo dev server and local simulator
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8081",   # Expo Metro
        "http://localhost:19006",  # Expo web
        "exp://localhost:8081",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(photos.router)
app.include_router(moments.router)


# Convenience weather endpoint at /api/v1/weather
@app.get("/api/v1/weather", tags=["weather"])
async def weather_root(
    lat: float,
    lng: float,
    date: str,
    session: "Session" = Depends(get_session),
):
    """Convenience alias: GET /api/v1/weather?lat=&lng=&date=YYYY-MM-DD"""
    from app.services.weather_service import get_weather
    return await get_weather(lat, lng, date, session)


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
