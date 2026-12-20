from __future__ import annotations

import httpx

from app.core.config import get_settings
from app.schemas.all import MedicalFacilityOut, NearbyFacilitiesRequest, NearbyFacilitiesResponse


def _demo_facilities(req: NearbyFacilitiesRequest, message: str) -> NearbyFacilitiesResponse:
    samples = {
        "hospital": [
            ("demo-hosp-1", "AIIMS / Regional Multi-Specialty Hospital (Sample)", "Medical Enclave Road, Central District", 4.6, 2140),
            ("demo-hosp-2", "Sanjeevani Integrative & Ayurvedic Center (Sample)", "Green Park Avenue, Sector 4", 4.5, 420),
        ],
        "pharmacy": [
            ("demo-pharm-1", "Pradhan Mantri Jan Aushadhi Kendra (Sample)", "Station Market Complex, Shop 12", 4.4, 310),
            ("demo-pharm-2", "24x7 Care & Ayurveda Pharmacy (Sample)", "Main Hospital Chowk", 4.3, 195),
        ],
        "blood_bank": [
            ("demo-blood-1", "Indian Red Cross Society Blood Center (Sample)", "Red Cross Bhawan, Civil Lines", 4.7, 540),
        ],
    }[req.type]

    facilities = [
        MedicalFacilityOut(
            id=fid,
            name=name,
            address=addr,
            lat=req.lat + (0.008 if idx == 0 else -0.007),
            lng=req.lng + (0.009 if idx == 0 else -0.008),
            category=req.type,
            rating=rating,
            user_ratings_total=total,
            open_now=True,
        )
        for idx, (fid, name, addr, rating, total) in enumerate(samples)
    ]
    return NearbyFacilitiesResponse(facilities=facilities, source="demo_fallback", message=message)


async def find_nearby_facilities(req: NearbyFacilitiesRequest) -> NearbyFacilitiesResponse:
    api_key = get_settings().google_places_api_key.strip()
    if not api_key:
        return _demo_facilities(
            req,
            "GOOGLE_PLACES_API_KEY is not configured on FastAPI backend. Showing sample fallback pins.",
        )

    keyword = {"blood_bank": "blood bank", "pharmacy": "pharmacy medical store", "hospital": "hospital clinic"}[req.type]
    params: dict[str, str] = {
        "location": f"{req.lat},{req.lng}",
        "radius": str(req.radius_meters),
        "keyword": keyword,
        "key": api_key,
    }
    if req.type != "blood_bank":
        params["type"] = req.type

    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get("https://maps.googleapis.com/maps/api/place/nearbysearch/json", params=params)
            resp.raise_for_status()
            data = resp.json()

        status_str = data.get("status", "")
        if status_str not in {"OK", "ZERO_RESULTS"}:
            return _demo_facilities(req, f"Places API returned {status_str}. Showing sample fallback pins.")

        facilities: list[MedicalFacilityOut] = []
        for item in data.get("results", [])[:15]:
            loc = item.get("geometry", {}).get("location")
            if not loc:
                continue
            pid = item["place_id"]
            facilities.append(
                MedicalFacilityOut(
                    id=pid,
                    name=item.get("name", "Medical Facility"),
                    address=item.get("vicinity", "Address unavailable"),
                    lat=float(loc["lat"]),
                    lng=float(loc["lng"]),
                    category=req.type,
                    rating=item.get("rating"),
                    user_ratings_total=item.get("user_ratings_total"),
                    open_now=item.get("opening_hours", {}).get("open_now"),
                    place_url=f"https://www.google.com/maps/place/?q=place_id:{pid}",
                )
            )
        return NearbyFacilitiesResponse(facilities=facilities, source="google_places")
    except Exception as exc:
        return _demo_facilities(req, f"Places lookup failed ({exc}). Showing sample fallback pins.")
