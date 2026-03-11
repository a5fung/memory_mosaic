from __future__ import annotations

import json
from datetime import datetime
from typing import Optional

from sqlmodel import Field, SQLModel


class Photo(SQLModel, table=True):
    """Represents a single photo ingested from Google Photos."""

    id: Optional[int] = Field(default=None, primary_key=True)
    google_id: str = Field(index=True, unique=True)
    filename: str
    taken_at: Optional[datetime] = None  # UTC, from EXIF DateTimeOriginal
    lat: Optional[float] = None
    lng: Optional[float] = None
    moment_id: Optional[int] = Field(default=None, foreign_key="moment.id")
    session_id: str  # Google Photos Picker session that produced this item


class Moment(SQLModel, table=True):
    """A spatiotemporal cluster of photos."""

    id: Optional[int] = Field(default=None, primary_key=True)
    # JSON-encoded list of Photo.id values: "[1, 2, 3]"
    photo_ids_json: str = Field(default="[]")
    centroid_lat: Optional[float] = None
    centroid_lng: Optional[float] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    vibe_score: float = Field(default=0.5)
    narrative_text: Optional[str] = None  # Phase 2: AI-generated

    @property
    def photo_ids(self) -> list[int]:
        return json.loads(self.photo_ids_json)

    @photo_ids.setter
    def photo_ids(self, value: list[int]) -> None:
        self.photo_ids_json = json.dumps(value)


class WeatherCache(SQLModel, table=True):
    """Cached Open-Meteo archive responses keyed by (lat, lng, date)."""

    id: Optional[int] = Field(default=None, primary_key=True)
    lat_rounded: float  # round(lat, 2)
    lng_rounded: float  # round(lng, 2)
    date: str           # ISO date "YYYY-MM-DD"
    response_json: str  # raw JSON from Open-Meteo
    fetched_at: datetime = Field(default_factory=datetime.utcnow)


# ── Pydantic request / response schemas ─────────────────────────────────────

class MediaItemIn(SQLModel):
    google_id: str
    base_url: str
    filename: str
    mime_type: str


class IngestRequest(SQLModel):
    session_id: str
    media_items: list[MediaItemIn]


class PhotoOut(SQLModel):
    id: int
    google_id: str
    filename: str
    taken_at: Optional[datetime]
    lat: Optional[float]
    lng: Optional[float]
    moment_id: Optional[int]
    session_id: str


class MomentOut(SQLModel):
    id: int
    photo_ids: list[int]
    centroid_lat: Optional[float]
    centroid_lng: Optional[float]
    start_time: Optional[datetime]
    end_time: Optional[datetime]
    vibe_score: float
    narrative_text: Optional[str]


class ClusterRequest(SQLModel):
    session_id: str


class MomentContextOut(SQLModel):
    moment: MomentOut
    weather: Optional[dict]
    narrative: None = None  # Phase 2 placeholder
