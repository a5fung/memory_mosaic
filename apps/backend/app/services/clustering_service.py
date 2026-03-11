"""
Event clustering service — pure Python, no ML dependencies.

Algorithm:
  1. Sort photos by taken_at.
  2. If gap between consecutive photos > TIME_GAP_HOURS → new cluster.
  3. If GPS centroid spread within a cluster > GPS_SPREAD_KM → split.
  4. Compute centroid as mean GPS; vibe_score = 0.5 placeholder.
"""
from __future__ import annotations

import math
import os
from datetime import datetime
from typing import Optional

from sqlmodel import Session, select

from app.models.models import Moment, MomentOut, Photo

TIME_GAP_HOURS: float = float(os.getenv("TIME_GAP_HOURS", "6"))
GPS_SPREAD_KM: float = float(os.getenv("GPS_SPREAD_KM", "50"))

_EARTH_RADIUS_KM = 6371.0


def _haversine(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Return great-circle distance in km between two GPS points."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * _EARTH_RADIUS_KM * math.asin(math.sqrt(a))


def _max_spread_km(photos: list[Photo]) -> float:
    """Return the maximum pairwise haversine distance among geotagged photos."""
    geotagged = [p for p in photos if p.lat is not None and p.lng is not None]
    if len(geotagged) < 2:
        return 0.0
    max_dist = 0.0
    for i in range(len(geotagged)):
        for j in range(i + 1, len(geotagged)):
            d = _haversine(
                geotagged[i].lat, geotagged[i].lng,
                geotagged[j].lat, geotagged[j].lng,
            )
            if d > max_dist:
                max_dist = d
    return max_dist


def _compute_centroid(photos: list[Photo]) -> tuple[Optional[float], Optional[float]]:
    geotagged = [p for p in photos if p.lat is not None and p.lng is not None]
    if not geotagged:
        return None, None
    lat = sum(p.lat for p in geotagged) / len(geotagged)
    lng = sum(p.lng for p in geotagged) / len(geotagged)
    return lat, lng


def _split_by_gps(photos: list[Photo]) -> list[list[Photo]]:
    """
    Recursively split a list of photos into GPS-coherent sub-clusters
    (spread ≤ GPS_SPREAD_KM). Simple median-split on latitude.
    """
    if len(photos) <= 1 or _max_spread_km(photos) <= GPS_SPREAD_KM:
        return [photos]

    geotagged = sorted(
        [p for p in photos if p.lat is not None],
        key=lambda p: p.lat,
    )
    non_geo = [p for p in photos if p.lat is None]

    mid = len(geotagged) // 2
    left = geotagged[:mid] + non_geo
    right = geotagged[mid:]

    return _split_by_gps(left) + _split_by_gps(right)


def _build_raw_clusters(photos: list[Photo]) -> list[list[Photo]]:
    """
    Step 1 & 2: temporal clustering by TIME_GAP_HOURS.
    Photos without taken_at are placed into the last active cluster.
    """
    timed = sorted([p for p in photos if p.taken_at is not None], key=lambda p: p.taken_at)
    untimed = [p for p in photos if p.taken_at is None]

    clusters: list[list[Photo]] = []
    current: list[Photo] = []

    for photo in timed:
        if not current:
            current.append(photo)
        else:
            gap_hours = (photo.taken_at - current[-1].taken_at).total_seconds() / 3600
            if gap_hours > TIME_GAP_HOURS:
                clusters.append(current)
                current = [photo]
            else:
                current.append(photo)

    if current:
        clusters.append(current)

    # Distribute untimed photos into the last cluster (or a new one)
    if untimed:
        if clusters:
            clusters[-1].extend(untimed)
        else:
            clusters.append(untimed)

    return clusters


def cluster_photos(session_id: str, session: Session) -> list[MomentOut]:
    """
    Main entry point. Clusters all photos for session_id, persists Moments,
    updates Photo.moment_id, and returns MomentOut list.
    """
    photos = session.exec(
        select(Photo).where(Photo.session_id == session_id)
    ).all()

    if not photos:
        return []

    raw_clusters = _build_raw_clusters(list(photos))

    # Step 3: GPS spread check → further split if needed
    final_groups: list[list[Photo]] = []
    for group in raw_clusters:
        final_groups.extend(_split_by_gps(group))

    # Persist Moments
    moments: list[MomentOut] = []
    for group in final_groups:
        if not group:
            continue
        timed = [p for p in group if p.taken_at is not None]
        start = min(p.taken_at for p in timed) if timed else None
        end = max(p.taken_at for p in timed) if timed else None
        centroid_lat, centroid_lng = _compute_centroid(group)
        photo_ids = [p.id for p in group if p.id is not None]

        moment = Moment(
            photo_ids_json=str(photo_ids).replace("'", '"'),
            centroid_lat=centroid_lat,
            centroid_lng=centroid_lng,
            start_time=start,
            end_time=end,
            vibe_score=0.5,
        )
        moment.photo_ids = photo_ids  # uses the setter
        session.add(moment)
        session.flush()  # get moment.id before commit

        # Back-fill moment_id on each photo
        for photo in group:
            photo.moment_id = moment.id
            session.add(photo)

        moments.append(MomentOut(
            id=moment.id,
            photo_ids=photo_ids,
            centroid_lat=centroid_lat,
            centroid_lng=centroid_lng,
            start_time=start,
            end_time=end,
            vibe_score=0.5,
            narrative_text=None,
        ))

    session.commit()
    return moments
