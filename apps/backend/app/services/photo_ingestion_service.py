"""
Photo ingestion service.

Fetches images from Google Photos CDN base_urls (valid ~60 min after Picker
session), extracts EXIF metadata, and persists Photo records.
"""
from __future__ import annotations

import io
import math
from datetime import datetime, timezone
from typing import Optional

import exifread
import httpx
from sqlmodel import Session, select

from app.models.models import IngestRequest, MediaItemIn, Photo, PhotoOut


# ── EXIF helpers ─────────────────────────────────────────────────────────────

def _dms_to_decimal(dms_values, ref: str) -> Optional[float]:
    """Convert EXIF DMS rational values to a signed decimal degree."""
    try:
        degrees = float(dms_values[0].num) / float(dms_values[0].den)
        minutes = float(dms_values[1].num) / float(dms_values[1].den)
        seconds = float(dms_values[2].num) / float(dms_values[2].den)
    except (IndexError, ZeroDivisionError, AttributeError):
        return None

    decimal = degrees + minutes / 60.0 + seconds / 3600.0
    if ref in ("S", "W"):
        decimal = -decimal
    return decimal


def _parse_exif(image_bytes: bytes) -> dict:
    """Return dict with optional keys: lat, lng, taken_at."""
    result: dict = {}
    tags = exifread.process_file(io.BytesIO(image_bytes), details=False, stop_tag="GPS GPSLongitude")

    # GPS
    lat_tag = tags.get("GPS GPSLatitude")
    lat_ref = tags.get("GPS GPSLatitudeRef")
    lng_tag = tags.get("GPS GPSLongitude")
    lng_ref = tags.get("GPS GPSLongitudeRef")

    if lat_tag and lat_ref and lng_tag and lng_ref:
        lat = _dms_to_decimal(lat_tag.values, str(lat_ref))
        lng = _dms_to_decimal(lng_tag.values, str(lng_ref))
        if lat is not None and lng is not None:
            result["lat"] = lat
            result["lng"] = lng

    # Timestamp
    dt_tag = tags.get("EXIF DateTimeOriginal") or tags.get("Image DateTime")
    if dt_tag:
        try:
            naive_dt = datetime.strptime(str(dt_tag), "%Y:%m:%d %H:%M:%S")
            result["taken_at"] = naive_dt.replace(tzinfo=timezone.utc)
        except ValueError:
            pass

    return result


# ── Main service function ────────────────────────────────────────────────────

async def ingest_photos(request: IngestRequest, session: Session) -> list[PhotoOut]:
    """
    Fetch each media item from Google Photos CDN, extract EXIF, persist.
    Returns list of PhotoOut for all items (including already-seen ones).
    """
    results: list[PhotoOut] = []

    async with httpx.AsyncClient(timeout=30.0) as client:
        for item in request.media_items:
            # Check if already ingested (idempotent)
            existing = session.exec(
                select(Photo).where(Photo.google_id == item.google_id)
            ).first()
            if existing:
                results.append(_photo_to_out(existing))
                continue

            exif_data: dict = {}
            # Only fetch image bytes if it's an image (not a video)
            if item.mime_type.startswith("image/"):
                try:
                    # Append =d to get download URL for full resolution bytes
                    resp = await client.get(f"{item.base_url}=d")
                    resp.raise_for_status()
                    exif_data = _parse_exif(resp.content)
                except httpx.HTTPError:
                    pass  # Proceed with no EXIF; don't fail the batch

            photo = Photo(
                google_id=item.google_id,
                filename=item.filename,
                taken_at=exif_data.get("taken_at"),
                lat=exif_data.get("lat"),
                lng=exif_data.get("lng"),
                session_id=request.session_id,
            )
            session.add(photo)
            session.commit()
            session.refresh(photo)
            results.append(_photo_to_out(photo))

    return results


def _photo_to_out(photo: Photo) -> PhotoOut:
    return PhotoOut(
        id=photo.id,
        google_id=photo.google_id,
        filename=photo.filename,
        taken_at=photo.taken_at,
        lat=photo.lat,
        lng=photo.lng,
        moment_id=photo.moment_id,
        session_id=photo.session_id,
    )
