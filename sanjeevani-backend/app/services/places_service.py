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
    api_key = get_settings().resolved_geoapify_key
    if not api_key:
        return _demo_facilities(
            req,
            "GEOAPIFY_KEY / GEOAPIFY_API_KEY is not configured on FastAPI backend. Showing sample fallback pins.",
        )

    categories = {
        "hospital": "healthcare.hospital,healthcare.clinic_or_praxis",
        "pharmacy": "healthcare.pharmacy",
        "blood_bank": "healthcare",
    }[req.type]

    params: dict[str, str | int] = {
        "categories": categories,
        "filter": f"circle:{req.lng},{req.lat},{req.radius_meters}",
        "bias": f"proximity:{req.lng},{req.lat}",
        "limit": 15,
        "apiKey": api_key,
    }

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get("https://api.geoapify.com/v2/places", params=params)
            resp.raise_for_status()
            data = resp.json()

        features = data.get("features", [])
        facilities: list[MedicalFacilityOut] = []
        for idx, feat in enumerate(features):
            props = feat.get("properties") or {}
            coords = (feat.get("geometry") or {}).get("coordinates") or []
            lat = props.get("lat") if props.get("lat") is not None else (coords[1] if len(coords) >= 2 else None)
            lng = props.get("lon") if props.get("lon") is not None else (coords[0] if len(coords) >= 2 else None)
            if lat is None or lng is None:
                continue

            pid = str(props.get("place_id") or f"geoapify-{idx}")
            name = props.get("name") or props.get("address_line1") or "Medical Facility"
            address = props.get("formatted") or props.get("address_line2") or "Address unavailable"

            facilities.append(
                MedicalFacilityOut(
                    id=pid,
                    name=str(name),
                    address=str(address),
                    lat=float(lat),
                    lng=float(lng),
                    category=req.type,
                    rating=None,
                    user_ratings_total=None,
                    open_now=None,
                    place_url=f"https://www.google.com/maps/search/?api=1&query={lat},{lng}",
                )
            )

        if not facilities:
            return _demo_facilities(req, "No nearby places returned by Geoapify for this area. Showing sample fallback pins.")

        return NearbyFacilitiesResponse(facilities=facilities, source="geoapify")
    except Exception as exc:
        return _demo_facilities(req, f"Geoapify Places lookup failed ({exc}). Showing sample fallback pins.")
