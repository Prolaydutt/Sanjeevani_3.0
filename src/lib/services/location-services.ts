/**
 * Layer 5B: External Services and Integrations — Location Services
 * Technologies: Google Maps API; Google Places API; @vis.gl/react-google-maps
 * Results may include hospitals, pharmacies, and blood banks.
 */

export type FacilityCategory = "hospital" | "pharmacy" | "blood_bank";

export interface MedicalFacility {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  category: FacilityCategory;
  rating?: number;
  userRatingsTotal?: number;
  openNow?: boolean;
  placeUrl?: string;
}

export interface NearbyFacilitiesResponse {
  facilities: MedicalFacility[];
  source: "google_places" | "demo_fallback";
  message?: string;
}

const DEMO_FACILITIES: Record<FacilityCategory, MedicalFacility[]> = {
  hospital: [
    {
      id: "demo-hosp-1",
      name: "AIIMS / Regional Multi-Specialty Hospital (Sample)",
      address: "Medical Enclave Road, Central District",
      lat: 28.5672,
      lng: 77.21,
      category: "hospital",
      rating: 4.6,
      userRatingsTotal: 2140,
      openNow: true,
    },
    {
      id: "demo-hosp-2",
      name: "Sanjeevani Integrative & Ayurvedic Care Center (Sample)",
      address: "Green Park Avenue, Sector 4",
      lat: 28.5594,
      lng: 77.2065,
      category: "hospital",
      rating: 4.5,
      userRatingsTotal: 420,
      openNow: true,
    },
  ],
  pharmacy: [
    {
      id: "demo-pharm-1",
      name: "Pradhan Mantri Jan Aushadhi Kendra (Sample)",
      address: "Station Market Complex, Shop 12",
      lat: 28.5701,
      lng: 77.215,
      category: "pharmacy",
      rating: 4.4,
      userRatingsTotal: 310,
      openNow: true,
    },
    {
      id: "demo-pharm-2",
      name: "24x7 Care & Ayurveda Pharmacy (Sample)",
      address: "Main Hospital Chowk",
      lat: 28.5638,
      lng: 77.203,
      category: "pharmacy",
      rating: 4.3,
      userRatingsTotal: 195,
      openNow: true,
    },
  ],
  blood_bank: [
    {
      id: "demo-blood-1",
      name: "Indian Red Cross Society Blood Center (Sample)",
      address: "Red Cross Bhawan, Civil Lines",
      lat: 28.574,
      lng: 77.219,
      category: "blood_bank",
      rating: 4.7,
      userRatingsTotal: 540,
      openNow: true,
    },
  ],
};

export async function findNearbyMedicalFacilities(params: {
  lat: number;
  lng: number;
  type: FacilityCategory;
  radiusMeters: number;
}): Promise<NearbyFacilitiesResponse> {
  const apiKey =
    process.env.GOOGLE_PLACES_API_KEY ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  if (!apiKey) {
    // Re-center demo pins near the requested coordinates so the interactive map remains demonstrable
    const demo = DEMO_FACILITIES[params.type].map((item, idx) => ({
      ...item,
      lat: params.lat + (idx === 0 ? 0.008 : -0.007),
      lng: params.lng + (idx === 0 ? 0.009 : -0.008),
    }));
    return {
      facilities: demo,
      source: "demo_fallback",
      message:
        "Google Maps/Places API key is not configured. Showing sample facility markers near your coordinates. Set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY and GOOGLE_PLACES_API_KEY for live Google Places results.",
    };
  }

  try {
    const keywordQuery =
      params.type === "blood_bank"
        ? "blood bank"
        : params.type === "pharmacy"
          ? "pharmacy medical store"
          : "hospital clinic";

    const endpoint = new URL(
      "https://maps.googleapis.com/maps/api/place/nearbysearch/json"
    );
    endpoint.searchParams.set("location", `${params.lat},${params.lng}`);
    endpoint.searchParams.set("radius", String(params.radiusMeters));
    endpoint.searchParams.set("keyword", keywordQuery);
    if (params.type !== "blood_bank") {
      endpoint.searchParams.set("type", params.type);
    }
    endpoint.searchParams.set("key", apiKey);

    const res = await fetch(endpoint.toString(), { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`Places API responded with ${res.status}`);
    }

    const data = (await res.json()) as {
      status: string;
      error_message?: string;
      results?: Array<{
        place_id: string;
        name: string;
        vicinity?: string;
        geometry?: { location?: { lat: number; lng: number } };
        rating?: number;
        user_ratings_total?: number;
        opening_hours?: { open_now?: boolean };
      }>;
    };

    if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
      throw new Error(data.error_message || `Places status: ${data.status}`);
    }

    const facilities: MedicalFacility[] = (data.results ?? [])
      .filter((r) => r.geometry?.location)
      .slice(0, 15)
      .map((r) => ({
        id: r.place_id,
        name: r.name,
        address: r.vicinity ?? "Address unavailable",
        lat: r.geometry!.location!.lat,
        lng: r.geometry!.location!.lng,
        category: params.type,
        rating: r.rating,
        userRatingsTotal: r.user_ratings_total,
        openNow: r.opening_hours?.open_now,
        placeUrl: `https://www.google.com/maps/place/?q=place_id:${r.place_id}`,
      }));

    return {
      facilities,
      source: "google_places",
    };
  } catch (err) {
    const demo = DEMO_FACILITIES[params.type].map((item, idx) => ({
      ...item,
      lat: params.lat + (idx === 0 ? 0.008 : -0.007),
      lng: params.lng + (idx === 0 ? 0.009 : -0.008),
    }));
    return {
      facilities: demo,
      source: "demo_fallback",
      message:
        err instanceof Error
          ? `Live Places lookup failed (${err.message}). Showing sample fallback markers.`
          : "Live Places lookup failed. Showing sample fallback markers.",
    };
  }
}
