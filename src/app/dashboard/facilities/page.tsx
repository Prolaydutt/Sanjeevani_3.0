"use client";

import { useEffect, useState } from "react";
import { Compass, ExternalLink, Loader2, MapPin, Minus, Plus, Star } from "lucide-react";
import {
  apiClient,
  type FacilityCategory,
  type MedicalFacility,
  type NearbyFacilitiesResponse,
} from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const DEFAULT_COORDS = { lat: 28.5672, lng: 77.21 }; // New Delhi default

function buildGeoapifyStaticMapUrl(
  apiKey: string,
  center: { lat: number; lng: number },
  zoom: number,
  facilities: MedicalFacility[],
  selectedId?: string
): string {
  const params = new URLSearchParams({
    style: "osm-bright",
    width: "900",
    height: "460",
    center: `lonlat:${center.lng},${center.lat}`,
    zoom: String(zoom),
    apiKey,
  });

  const markers = facilities.slice(0, 15).map((f) => {
    const isSelected = f.id === selectedId;
    const color = isSelected ? "#dc2626" : "#166534";
    const size = isSelected ? "large" : "medium";
    return `lonlat:${f.lng},${f.lat};type:material;color:${color};size:${size}`;
  });

  if (markers.length > 0) {
    params.set("marker", markers.join("|"));
  }

  return `https://maps.geoapify.com/v1/staticmap?${params.toString()}`;
}

export default function NearbyFacilitiesPage() {
  const [coords, setCoords] = useState(DEFAULT_COORDS);
  const [zoom, setZoom] = useState(13);
  const [category, setCategory] = useState<FacilityCategory>("hospital");
  const [data, setData] = useState<NearbyFacilitiesResponse | null>(null);
  const [selected, setSelected] = useState<MedicalFacility | null>(null);
  const [loading, setLoading] = useState(false);

  const geoapifyKey = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || "";

  const searchFacilities = async (
    targetCoords = coords,
    targetCategory = category
  ) => {
    setLoading(true);
    try {
      const json = await apiClient.nearbyFacilities({
        lat: targetCoords.lat,
        lng: targetCoords.lng,
        type: targetCategory,
        radius_meters: 5000,
      });
      setData(json);
      setSelected(json.facilities?.[0] ?? null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void searchFacilities(DEFAULT_COORDS, "hospital");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const detectLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setCoords(next);
      void searchFacilities(next, category);
    });
  };

  const mapCenter = selected ? { lat: selected.lat, lng: selected.lng } : coords;
  const mapUrl = geoapifyKey
    ? buildGeoapifyStaticMapUrl(geoapifyKey, mapCenter, zoom, data?.facilities ?? [], selected?.id)
    : "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge variant="secondary" className="mb-2">
            Layer 6 · Geoapify Places API &amp; Geoapify Static Map
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight">Nearby Medical Facilities</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Locate nearby hospitals, pharmacies, and blood banks around your coordinates.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={detectLocation}>
          <Compass className="h-4 w-4" /> Use My Location
        </Button>
      </div>

      {/* Category Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "hospital", label: "Hospitals" },
            { id: "pharmacy", label: "Pharmacies" },
            { id: "blood_bank", label: "Blood Banks" },
          ] as const
        ).map((item) => (
          <Button
            key={item.id}
            variant={category === item.id ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setCategory(item.id);
              void searchFacilities(coords, item.id);
            }}
          >
            {item.label}
          </Button>
        ))}
        {loading && <Loader2 className="h-4 w-4 animate-spin text-primary ml-2" />}
      </div>

      {data?.message && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          {data.message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Geoapify Map */}
        <Card className="lg:col-span-2 overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm">Geoapify Facility Map</CardTitle>
              <CardDescription className="text-xs">
                Center: {mapCenter.lat.toFixed(4)}, {mapCenter.lng.toFixed(4)} · Zoom {zoom}x
              </CardDescription>
            </div>
            {geoapifyKey && (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setZoom((z) => Math.max(10, z - 1))}
                  aria-label="Zoom out"
                >
                  <Minus className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setZoom((z) => Math.min(17, z + 1))}
                  aria-label="Zoom in"
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </CardHeader>
          <CardContent className="p-0">
            {geoapifyKey ? (
              <div className="relative h-[420px] w-full bg-muted/30">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={mapUrl}
                  alt="Geoapify map of nearby medical facilities"
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex h-[420px] flex-col items-center justify-center bg-muted/50 px-6 text-center">
                <MapPin className="mb-3 h-10 w-10 text-primary/70" />
                <p className="text-sm font-semibold text-foreground">
                  Geoapify Map Canvas Ready
                </p>
                <p className="mt-1 max-w-md text-xs text-muted-foreground">
                  Add <code className="rounded bg-white px-1 py-0.5">NEXT_PUBLIC_GEOAPIFY_API_KEY</code>{" "}
                  in <code className="rounded bg-white px-1 py-0.5">.env</code> to render Geoapify
                  map tiles alongside the facility pins listed on the right.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Facility Results List */}
        <div className="space-y-3">
          {(data?.facilities ?? []).map((facility) => (
            <Card
              key={facility.id}
              onClick={() => setSelected(facility)}
              className={`cursor-pointer transition-all ${
                selected?.id === facility.id ? "border-primary ring-1 ring-primary" : ""
              }`}
            >
              <CardHeader className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-sm">{facility.name}</CardTitle>
                  {facility.rating && (
                    <Badge variant="secondary" className="shrink-0 gap-1">
                      <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                      {facility.rating}
                    </Badge>
                  )}
                </div>
                <CardDescription className="text-xs">{facility.address}</CardDescription>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className={facility.open_now ? "text-emerald-700 font-medium" : "text-muted-foreground"}>
                    {facility.open_now ? "Open now" : "Tap pin to center map"}
                  </span>
                  <a
                    href={
                      facility.place_url ||
                      `https://www.google.com/maps/search/?api=1&query=${facility.lat},${facility.lng}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    Directions <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
