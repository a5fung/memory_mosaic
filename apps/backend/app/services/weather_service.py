"""
Weather service — Open-Meteo archive (no API key required).
Caches responses in WeatherCache by (lat_rounded, lng_rounded, date).
"""
from __future__ import annotations

import json
from datetime import datetime

import httpx
from sqlmodel import Session, select

from app.models.models import WeatherCache


# WMO Weather Interpretation Code → human-readable description
WMO_CODES: dict[int, str] = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Icy fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Slight snow",
    73: "Moderate snow",
    75: "Heavy snow",
    80: "Slight showers",
    81: "Moderate showers",
    82: "Violent showers",
    95: "Thunderstorm",
    96: "Thunderstorm with hail",
    99: "Thunderstorm with heavy hail",
}

OPEN_METEO_URL = "https://archive-api.open-meteo.com/v1/archive"


async def get_weather(
    lat: float,
    lng: float,
    date: str,
    session: Session,
) -> dict:
    """
    Return weather dict for a given location and date (YYYY-MM-DD).
    Uses SQLite cache to avoid redundant API calls.
    """
    lat_r = round(lat, 2)
    lng_r = round(lng, 2)

    # Check cache
    cached = session.exec(
        select(WeatherCache).where(
            WeatherCache.lat_rounded == lat_r,
            WeatherCache.lng_rounded == lng_r,
            WeatherCache.date == date,
        )
    ).first()

    if cached:
        raw = json.loads(cached.response_json)
    else:
        raw = await _fetch_open_meteo(lat_r, lng_r, date)
        entry = WeatherCache(
            lat_rounded=lat_r,
            lng_rounded=lng_r,
            date=date,
            response_json=json.dumps(raw),
            fetched_at=datetime.utcnow(),
        )
        session.add(entry)
        session.commit()

    return _parse_response(raw, date)


async def _fetch_open_meteo(lat: float, lng: float, date: str) -> dict:
    params = {
        "latitude": lat,
        "longitude": lng,
        "start_date": date,
        "end_date": date,
        "daily": "weathercode,temperature_2m_max,temperature_2m_min,precipitation_sum",
        "timezone": "UTC",
    }
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(OPEN_METEO_URL, params=params)
        resp.raise_for_status()
        return resp.json()


def _parse_response(raw: dict, date: str) -> dict:
    """Extract a clean weather summary from the Open-Meteo response."""
    try:
        daily = raw.get("daily", {})
        dates = daily.get("time", [])
        idx = dates.index(date) if date in dates else 0

        code = int(daily["weathercode"][idx])
        temp_max = daily["temperature_2m_max"][idx]
        temp_min = daily["temperature_2m_min"][idx]
        precip = daily.get("precipitation_sum", [0])[idx]

        return {
            "date": date,
            "description": WMO_CODES.get(code, "Unknown"),
            "wmo_code": code,
            "temp_max_c": temp_max,
            "temp_min_c": temp_min,
            "precipitation_mm": precip,
        }
    except (KeyError, IndexError, ValueError):
        return {"date": date, "description": "Unavailable"}
