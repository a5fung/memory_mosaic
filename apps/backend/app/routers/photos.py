from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.db.database import get_session
from app.models.models import IngestRequest, PhotoOut
from app.services.photo_ingestion_service import ingest_photos

router = APIRouter(prefix="/api/v1/photos", tags=["photos"])


@router.post("/ingest", response_model=list[PhotoOut])
async def ingest(
    body: IngestRequest,
    session: Session = Depends(get_session),
) -> list[PhotoOut]:
    """
    Accept a batch of Google Photos media items from the Picker session,
    fetch each image, extract EXIF, and persist Photo records.
    """
    return await ingest_photos(body, session)
