from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.security import get_current_user
from app.db.models import User
from app.schemas.all import NearbyFacilitiesRequest, NearbyFacilitiesResponse
from app.services.places_service import find_nearby_facilities

router = APIRouter(prefix="/api/facilities", tags=["facilities"])


@router.post("", response_model=NearbyFacilitiesResponse)
async def nearby_facilities(payload: NearbyFacilitiesRequest, _: User = Depends(get_current_user)):
    return await find_nearby_facilities(payload)
