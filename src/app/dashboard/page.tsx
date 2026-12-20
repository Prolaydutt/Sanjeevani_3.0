import fs from "node:fs/promises";
import path from "node:path";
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
import { auth } from "@/lib/auth";
import { isDatabaseAvailable } from "@/db";
import { isGeminiConfigured } from "@/lib/ai/genkit";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

async function checkModelArtifact(): Promise<boolean> {
  try {
    await fs.access(path.join(process.cwd(), "data", "model.nlp"));
    return true;
  } catch {
    return false;
  }
}

const MODULES = [
  {
    title: "Ayurvedic Symptom Checker",
    description: "node-nlp model.nlp + parallel CSV & JSON retrieval + Web Speech API",
    href: "/dashboard/symptoms",
    icon: Leaf,
    tag: "Layer 4B · Local NLP",
  },
  {
    title: "Medical Report Summarizer",
    description: "Gemini 2.5 Flash OCR, biomarker extraction & plain-English summary",
    href: "/dashboard/reports",
    icon: FileText,
    tag: "Layer 4A · Genkit",
  },
  {
    title: "Prescription Parser",
    description: "Extract drug salts, dosages, schedules, and pharmacist safety checks",
    href: "/dashboard/prescriptions",
    icon: Stethoscope,
    tag: "Layer 4A · Genkit",
  },
  {
    title: "Medicine Comparison",
    description: "Indian generic & Jan Aushadhi alternatives via Genkit Web Search Tool",
    href: "/dashboard/medicines",
    icon: Pill,
    tag: "Layer 4A · Web Search",
  },
  {
    title: "Hospital Cost Estimator",
    description: "Procedure estimates across Indian hospital tiers & room categories",
    href: "/dashboard/cost-estimator",
    icon: Hospital,
    tag: "Layer 4A · Genkit",
  },
  {
    title: "Health News",
    description: "Live WebMD & ScienceDaily RSS feeds with static curated fallback",
    href: "/dashboard/news",
    icon: Newspaper,
    tag: "Layer 5A · RSS",
  },
  {
    title: "Nearby Medical Facilities",
    description: "Google Maps & Places lookup for hospitals, pharmacies, and blood banks",
    href: "/dashboard/facilities",
    icon: MapPin,
    tag: "Layer 5B · Maps",
  },
];

export default async function DashboardOverviewPage() {
  const [session, dbOnline, nlpReady] = await Promise.all([
    auth(),
    isDatabaseAvailable(),
    checkModelArtifact(),
  ]);

  const geminiReady = isGeminiConfigured();
  const mapsReady = Boolean(
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_PLACES_API_KEY
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Welcome back, {session?.user?.name?.split(" ")[0] || "Patient"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Layer 7 Sanjeevani Dashboard · Unified access to both Generative AI (4A) and Custom NLP
          (4B) pipelines.
        </p>
      </div>

      {/* Live Layer Status */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="text-xs font-medium">Layer 4B · model.nlp</CardDescription>
              <Cpu className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-base">Custom NLP Engine</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={nlpReady ? "secondary" : "destructive"}>
              {nlpReady ? "Trained Artifact Loaded" : "Missing model.nlp"}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="text-xs font-medium">Layer 4A · Genkit</CardDescription>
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
              <CardDescription className="text-xs font-medium">Layer 6A · PostgreSQL</CardDescription>
              <Database className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-base">Drizzle ORM</CardTitle>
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
              <CardDescription className="text-xs font-medium">Layer 5B · Location</CardDescription>
              <MapPin className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-base">Google Maps &amp; Places</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge variant={mapsReady ? "secondary" : "amber"}>
              {mapsReady ? "Maps API Configured" : "Sample Pin Mode"}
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
