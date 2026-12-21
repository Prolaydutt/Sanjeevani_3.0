"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bot,
  Cpu,
  Database,
  FileText,
  Hospital,
  Leaf,
  MapPin,
  Newspaper,
  Pill,
  Stethoscope,
} from "lucide-react";
import { apiClient, type HealthStatus, type UserProfile } from "@/lib/api-client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const MODULES = [
  {
    title: "Ayurvedic Symptom Checker",
    description: "scikit-learn model.joblib + parallel pandas & JSON retrieval + Web Speech API",
    href: "/dashboard/symptoms",
    icon: Leaf,
    tag: "Layer 5B · Local NLP",
  },
  {
    title: "Medical Report Summarizer",
    description: "Gemini 2.5 Flash OCR, biomarker extraction & plain-English summary",
    href: "/dashboard/reports",
    icon: FileText,
    tag: "Layer 5A · google-genai",
  },
  {
    title: "Prescription Parser",
    description: "Extract drug salts, dosages, schedules, and pharmacist safety checks",
    href: "/dashboard/prescriptions",
    icon: Stethoscope,
    tag: "Layer 5A · google-genai",
  },
  {
    title: "Medicine Comparison",
    description: "Indian generic & Jan Aushadhi alternatives via Gemini Google Search grounding",
    href: "/dashboard/medicines",
    icon: Pill,
    tag: "Layer 5A · Search Grounding",
  },
  {
    title: "Hospital Cost Estimator",
    description: "Procedure estimates across Indian hospital tiers & room categories",
    href: "/dashboard/cost-estimator",
    icon: Hospital,
    tag: "Layer 5A · google-genai",
  },
  {
    title: "Health News",
    description: "Live WebMD & ScienceDaily RSS feeds via httpx + feedparser with static fallback",
    href: "/dashboard/news",
    icon: Newspaper,
    tag: "Layer 6 · RSS",
  },
  {
    title: "Nearby Medical Facilities",
    description: "Google Maps & server-side Places lookup for hospitals, pharmacies, and blood banks",
    href: "/dashboard/facilities",
    icon: MapPin,
    tag: "Layer 6 · Maps",
  },
];

export default function DashboardOverviewPage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  useEffect(() => {
    Promise.allSettled([apiClient.me(), apiClient.health()]).then(([meRes, healthRes]) => {
      if (meRes.status === "fulfilled") setUser(meRes.value);
      if (healthRes.status === "fulfilled") setHealth(healthRes.value);
    });
  }, []);

  const nlpReady = Boolean(health?.nlp_model_loaded);
  const geminiReady = Boolean(health?.gemini_configured);
  const dbOnline = Boolean(health?.db_connected);
  const mapsReady = Boolean(
    process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY || health?.places_configured
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Welcome back, {user?.name?.split(" ")[0] || "Patient"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Layer 8 Sanjeevani Dashboard · Unified access to both Generative AI (5A) and Custom NLP
          (5B) FastAPI pipelines.
        </p>
      </div>

      {/* Live Layer Status */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="text-xs font-medium">Layer 5B · model.joblib</CardDescription>
              <Cpu className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-base">Custom NLP Engine</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={nlpReady ? "secondary" : "destructive"}>
              {nlpReady ? "Trained Artifact Loaded" : "Missing model.joblib"}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="text-xs font-medium">Layer 5A · google-genai</CardDescription>
              <Bot className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-base">Gemini 2.5 Flash</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={geminiReady ? "secondary" : "amber"}>
              {geminiReady ? "API Key Configured" : "Set GOOGLE_GENAI_API_KEY"}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="text-xs font-medium">Layer 7 · PostgreSQL</CardDescription>
              <Database className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-base">SQLAlchemy 2.0</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={dbOnline ? "secondary" : "amber"}>
              {dbOnline ? "PostgreSQL Connected" : "Run docker compose up -d"}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="text-xs font-medium">Layer 6 · Location</CardDescription>
              <MapPin className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-base">Geoapify Maps &amp; Places</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={mapsReady ? "secondary" : "amber"}>
              {mapsReady ? "Geoapify Configured" : "Sample Pin Mode"}
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Feature Modules Grid */}
      <div>
        <h2 className="mb-4 text-lg font-semibold text-foreground">Healthcare &amp; Ayurveda Modules</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link key={mod.href} href={mod.href} className="group">
                <Card className="h-full transition-all group-hover:border-primary/50 group-hover:shadow-md">
                  <CardHeader>
                    <div className="mb-2 flex items-center justify-between">
                      <div className="rounded-lg bg-secondary p-2 text-primary">
                        <Icon className="h-5 w-5" />
                      </div>
                      <Badge variant="outline" className="text-[11px]">
                        {mod.tag}
                      </Badge>
                    </div>
                    <CardTitle className="flex items-center justify-between text-base group-hover:text-primary">
                      <span>{mod.title}</span>
                      <ArrowUpRight className="h-4 w-4 opacity-50 group-hover:opacity-100" />
                    </CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      {mod.description}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
