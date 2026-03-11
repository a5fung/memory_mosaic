from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.db.database import get_session
from app.models.models import (
    ClusterRequest,
    Moment,
    MomentContextOut,
    MomentOut,
)
from app.services.clustering_service import cluster_photos
from app.services.weather_service import get_weather

router = APIRouter(prefix="/api/v1/moments", tags=["moments"])


@router.post("/cluster", response_model=list[MomentOut])
async def cluster(
    body: ClusterRequest,
    session: Session = Depends(get_session),
) -> list[MomentOut]:
    """
    Cluster photos from a given Picker session into Moments using temporal
    and spatial heuristics.
    """
    return cluster_photos(body.session_id, session)


@router.get("/{moment_id}/context", response_model=MomentContextOut)
async def get_context(
    moment_id: int,
    session: Session = Depends(get_session),
) -> MomentContextOut:
    """
    Return a Moment with enriched context: weather at centroid + date,
    and a narrative stub (Phase 2).
    """
    moment = session.get(Moment, moment_id)
    if not moment:
        raise HTTPException(status_code=404, detail="Moment not found")

    weather_data = None
    if moment.centroid_lat is not None and moment.start_time is not None:
        date_str = moment.start_time.strftime("%Y-%m-%d")
        try:
            weather_data = await get_weather(
                moment.centroid_lat,
                moment.centroid_lng,
                date_str,
                session,
            )
        except Exception:
            pass  # weather is best-effort

    moment_out = MomentOut(
        id=moment.id,
        photo_ids=moment.photo_ids,
        centroid_lat=moment.centroid_lat,
        centroid_lng=moment.centroid_lng,
        start_time=moment.start_time,
        end_time=moment.end_time,
        vibe_score=moment.vibe_score,
        narrative_text=moment.narrative_text,
    )

    return MomentContextOut(moment=moment_out, weather=weather_data)


@router.get("/weather", response_model=dict, tags=["weather"])
async def weather_lookup(
    lat: float,
    lng: float,
    date: str,
    session: Session = Depends(get_session),
) -> dict:
    """
    Convenience endpoint: GET /api/v1/moments/weather?lat=&lng=&date=YYYY-MM-DD
    """
    return await get_weather(lat, lng, date, session)
