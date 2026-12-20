"use client";

import { useEffect, useState } from "react";
import { APIProvider, Map as GoogleMap, Marker } from "@vis.gl/react-google-maps";
import { Compass, ExternalLink, Loader2, MapPin, Star } from "lucide-react";
import type {
  FacilityCategory,
  MedicalFacility,
  NearbyFacilitiesResponse,
} from "@/lib/services/location-services";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const DEFAULT_COORDS = { lat: 28.5672, lng: 77.21 }; // New Delhi default

export default function NearbyFacilitiesPage() {
  const [coords, setCoords] = useState(DEFAULT_COORDS);
  const [category, setCategory] = useState<FacilityCategory>("hospital");
  const [data, setData] = useState<NearbyFacilitiesResponse | null>(null);
  const [selected, setSelected] = useState<MedicalFacility | null>(null);
  const [loading, setLoading] = useState(false);

  const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

  const searchFacilities = async (
    targetCoords = coords,
    targetCategory = category
  ) => {
    setLoading(true);
    try {
      const res = await fetch("/api/facilities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: targetCoords.lat,
          lng: targetCoords.lng,
          type: targetCategory,
          radiusMeters: 5000,
        }),
      });
      const json = (await res.json()) as NearbyFacilitiesResponse;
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Badge variant="secondary" className="mb-2">
            Layer 5B · Google Maps API · Google Places API · @vis.gl/react-google-maps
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
        {/* Interactive Google Map */}
        <Card className="lg:col-span-2 overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Interactive Facility Map</CardTitle>
            <CardDescription className="text-xs">
              Center: {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {mapsApiKey ? (
              <div className="h-[420px] w-full">
                <APIProvider apiKey={mapsApiKey}>
                  <GoogleMap
                    defaultCenter={coords}
                    center={selected ? { lat: selected.lat, lng: selected.lng } : coords}
                    defaultZoom={13}
                    gestureHandling="greedy"
                  >
                    {(data?.facilities ?? []).map((facility) => (
                      <Marker
                        key={facility.id}
                        position={{ lat: facility.lat, lng: facility.lng }}
                        title={facility.name}
                        onClick={() => setSelected(facility)}
                      />
                    ))}
                  </GoogleMap>
                </APIProvider>
              </div>
            ) : (
              <div className="flex h-[420px] flex-col items-center justify-center bg-muted/50 px-6 text-center">
                <MapPin className="mb-3 h-10 w-10 text-primary/70" />
                <p className="text-sm font-semibold text-foreground">
                  Google Maps Interactive Canvas Ready
                </p>
                <p className="mt-1 max-w-md text-xs text-muted-foreground">
                  Add <code className="rounded bg-white px-1 py-0.5">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code>{" "}
                  in <code className="rounded bg-white px-1 py-0.5">.env</code> to render live{" "}
                  <code className="rounded bg-white px-1 py-0.5">@vis.gl/react-google-maps</code>{" "}
                  tiles alongside the facility pins listed on the right.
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
                  <span className={facility.openNow ? "text-emerald-700 font-medium" : "text-muted-foreground"}>
                    {facility.openNow ? "Open now" : "Hours not listed"}
                  </span>
                  <a
                    href={
                      facility.placeUrl ||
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
