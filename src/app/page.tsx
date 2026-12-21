import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bot,
  Cpu,
  Database,
  FileText,
  Hospital,
  Leaf,
  MapPin,
  Newspaper,
  Pill,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const FEATURES = [
  {
    title: "Ayurvedic Symptom Checking",
    description:
      "Custom scikit-learn intent model with parallel AyurGenixAI CSV & local JSON retrieval and Web Speech voice input.",
    icon: Leaf,
    pipeline: "Layer 5B · Custom NLP",
    href: "/dashboard/symptoms",
  },
  {
    title: "Medical Report Summarization",
    description:
      "Upload lab reports or paste findings for Gemini 2.5 Flash OCR, biomarker extraction, and plain-language summaries.",
    icon: FileText,
    pipeline: "Layer 5A · google-genai",
    href: "/dashboard/reports",
  },
  {
    title: "Prescription Parsing",
    description:
      "Structured extraction of medications, dosages, frequencies, and red-flag drug interactions.",
    icon: Stethoscope,
    pipeline: "Layer 5A · google-genai",
    href: "/dashboard/prescriptions",
  },
  {
    title: "Medicine Comparison & Alternatives",
    description:
      "Compare branded drugs against bioequivalent Indian generics using Gemini Google Search grounding.",
    icon: Pill,
    pipeline: "Layer 5A · Search Grounding",
    href: "/dashboard/medicines",
  },
  {
    title: "Hospital Cost Estimation",
    description:
      "City- and tier-aware procedure cost ranges across government, charitable, and corporate hospitals.",
    icon: Hospital,
    pipeline: "Layer 5A · google-genai",
    href: "/dashboard/cost-estimator",
  },
  {
    title: "Health News & Nearby Facilities",
    description:
      "Live WebMD & ScienceDaily RSS briefings via httpx + feedparser plus server-side Google Places discovery.",
    icon: MapPin,
    pipeline: "Layer 6 · External Services",
    href: "/dashboard/facilities",
  },
];

const LAYERS = [
  { num: "L1", name: "Client / Presentation", tech: "Next.js 16 App Router, React 19, Tailwind, shadcn/ui, Recharts, Web Speech API" },
  { num: "L2", name: "Gateway & Infrastructure", tech: "Nginx Reverse Proxy in Docker, TLS, CORS, Rate Limiting, Request-Size Limits" },
  { num: "L3", name: "Authentication & Security", tech: "Authlib (Google OAuth), PyJWT, bcrypt, httpOnly Cookies, FastAPI Depends" },
  { num: "L4", name: "Application Backend", tech: "FastAPI, Uvicorn/Gunicorn, Pydantic v2, Feature APIRouters" },
  { num: "L5", name: "AI & Intelligence (Dual)", tech: "google-genai (Gemini 2.5 Flash + Search Grounding) | scikit-learn (model.joblib) + pandas" },
  { num: "L6", name: "External Integrations", tech: "httpx + feedparser (WebMD & ScienceDaily RSS) | Server-side Google Places API" },
  { num: "L7", name: "Database & Knowledge Base", tech: "PostgreSQL, SQLAlchemy 2.0 (asyncpg), Alembic | AyurGenixAI CSV, Plants, JSON" },
  { num: "L8", name: "Response & Presentation", tech: "Structured JSON + Markdown, React Markdown Renderer, Recharts, Sanjeevani Dashboard" },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-border bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white shadow-xs">
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-foreground">Sanjeevani</span>
              <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                v2.0
              </span>
            </div>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">
              Features
            </a>
            <a href="#architecture" className="hover:text-foreground transition-colors">
              8-Layer Architecture
            </a>
            <Link href="/dashboard/news" className="hover:text-foreground transition-colors">
              Health News
            </Link>
          </nav>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" asChild>
              <Link href="/login">Sign In</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/dashboard">
                Open Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-emerald-50/70 via-background to-background py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <Badge variant="secondary" className="mb-4 px-3 py-1 text-xs">
              Decoupled 8-Layer Integrative Health &amp; Ayurvedic Intelligence
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
              Ancient Ayurvedic Wisdom Meets{" "}
              <span className="text-primary">Clinical AI Precision</span>
            </h1>
            <p className="mt-5 text-base leading-relaxed text-muted-foreground sm:text-lg">
              Sanjeevani combines two independent FastAPI intelligence pipelines—a locally trained{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold">scikit-learn</code>{" "}
              Ayurvedic retrieval engine and a{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold">
                google-genai + Gemini 2.5 Flash
              </code>{" "}
              clinical pipeline—backed by PostgreSQL and SQLAlchemy 2.0.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Button size="lg" asChild>
                <Link href="/dashboard">
                  Launch Sanjeevani Dashboard <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/register">Create Patient Account</Link>
              </Button>
            </div>
          </div>

          {/* Dual Pipeline Callout */}
          <div className="mt-14 grid gap-6 md:grid-cols-2">
            <Card className="border-emerald-200 bg-white">
              <CardHeader className="flex flex-row items-start gap-3">
                <div className="rounded-lg bg-emerald-100 p-2.5 text-emerald-800">
                  <Bot className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base">Layer 5A · Generative AI Pipeline</CardTitle>
                  <CardDescription>
                    google-genai SDK · Gemini 2.5 Flash · Google Search Grounding · Pydantic v2
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                Orchestrates Medical Report OCR &amp; Summarization, Prescription Parsing, Medicine
                Comparison with Indian Alternatives, and Hospital Cost Estimation with strict
                Pydantic v2 structured output validation.
              </CardContent>
            </Card>

            <Card className="border-amber-200 bg-white">
              <CardHeader className="flex flex-row items-start gap-3">
                <div className="rounded-lg bg-amber-100 p-2.5 text-amber-800">
                  <Cpu className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base">
                    Layer 5B · Custom NLP &amp; Parallel Local Retrieval
                  </CardTitle>
                  <CardDescription>
                    scikit-learn · model.joblib · pandas · medicines.json &amp; symptoms.json
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                Classifies symptom intent via the offline-trained <code className="text-xs">model.joblib</code>{" "}
                artifact, then executes parallel CSV (AyurGenixAI + pandas) and JSON retrieval
                branches converging on structured Ayurvedic guidance.
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Feature Modules */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col gap-2">
          <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Clinical &amp; Ayurvedic Feature Modules
          </h2>
          <p className="text-sm text-muted-foreground">
            Every feature routes through Nginx to FastAPI APIRouters with Pydantic v2 validation.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <Link key={feature.title} href={feature.href} className="group">
                <Card className="h-full transition-all group-hover:border-primary/50 group-hover:shadow-md">
                  <CardHeader>
                    <div className="mb-2 flex items-center justify-between">
                      <div className="rounded-lg bg-secondary p-2.5 text-primary">
                        <Icon className="h-5 w-5" />
                      </div>
                      <Badge variant="outline" className="text-[11px]">
                        {feature.pipeline}
                      </Badge>
                    </div>
                    <CardTitle className="text-base group-hover:text-primary transition-colors">
                      {feature.title}
                    </CardTitle>
                    <CardDescription className="text-sm leading-relaxed">
                      {feature.description}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 7-Layer Architecture Table */}
      <section id="architecture" className="border-t border-border bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-8 flex items-center justify-between flex-wrap gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Eight-Layer Decoupled Architecture</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Implemented end-to-end across Next.js UI, Nginx gateway, FastAPI auth &amp; routers,
                dual AI pipelines, external services, and PostgreSQL.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>httpOnly JWT via FastAPI</span>
              <Database className="ml-3 h-4 w-4 text-primary" />
              <span>SQLAlchemy 2.0 + PostgreSQL</span>
            </div>
          </div>

          <div className="grid gap-3">
            {LAYERS.map((layer) => (
              <div
                key={layer.num}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border bg-background px-5 py-4"
              >
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-8 w-10 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                    {layer.num}
                  </span>
                  <span className="font-semibold text-sm text-foreground">{layer.name}</span>
                </div>
                <span className="text-xs sm:text-sm text-muted-foreground">{layer.tech}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-border bg-background py-8">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            <span>
              Sanjeevani 2.0 · Educational &amp; decision-support tool. Always consult a qualified
              physician for medical diagnosis or emergencies.
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/dashboard/news" className="inline-flex items-center gap-1 hover:text-foreground">
              <Newspaper className="h-3.5 w-3.5" /> Health News
            </Link>
            <Link href="/login" className="hover:text-foreground">
              Sign In
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
