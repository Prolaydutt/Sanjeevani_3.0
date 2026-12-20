"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  Cpu,
  GitBranch,
  Leaf,
  Loader2,
  Sparkles,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { symptomCheckSchema, type SymptomCheckInput } from "@/lib/validation/schemas";
import type { AyurvedicSymptomResponse } from "@/lib/ai/nlp-retriever";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";
import { VoiceInputButton, VoiceReadoutButton } from "@/components/shared/voice-input-button";

const SAMPLE_PROMPTS = [
  "I have burning stomach, acid reflux and sour belching after meals",
  "High fever with chills, body ache and loss of appetite",
  "Knee joint pain, morning stiffness and swelling",
  "Difficulty falling asleep, racing thoughts and daytime fatigue",
];

export default function AyurvedicSymptomCheckerPage() {
  const [result, setResult] = useState<AyurvedicSymptomResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<SymptomCheckInput>({
    resolver: zodResolver(symptomCheckSchema),
    defaultValues: {
      query: "",
      prakriti: "unknown",
    },
  });

  const currentQuery = watch("query");

  const onSubmit = async (values: SymptomCheckInput) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/symptoms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await res.json()) as AyurvedicSymptomResponse & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to evaluate symptoms.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error while querying the Custom NLP pipeline.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Badge variant="secondary" className="mb-2">
            Layer 4B · Custom NLP (node-nlp + model.nlp) &amp; Parallel CSV/JSON Retrieval
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight">Ayurvedic Symptom Checker</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Describe your symptoms by typing or speaking (Web Speech API). Queries run locally
            through <code className="text-xs">model.nlp</code> and parallel AyurGenixAI CSV + JSON
            retrievers.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Symptom Query</CardTitle>
          <CardDescription>
            Enter symptoms in plain English or Ayurvedic/Hindi terms.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="sm:col-span-3 space-y-1.5">
                <Label htmlFor="query">Describe your symptoms</Label>
                <div className="flex gap-2">
                  <Input
                    id="query"
                    placeholder="e.g., persistent dry cough, sore throat and chest congestion"
                    {...register("query")}
                  />
                  <VoiceInputButton
                    onTranscript={(text) =>
                      setValue("query", currentQuery ? `${currentQuery} ${text}` : text, {
                        shouldValidate: true,
                      })
                    }
                    disabled={loading}
                  />
                </div>
                {errors.query && (
                  <p className="text-xs text-destructive">{errors.query.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prakriti">Prakriti (Optional)</Label>
                <select
                  id="prakriti"
                  className="flex h-10 w-full rounded-lg border border-input bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...register("prakriti")}
                >
                  <option value="unknown">Unknown</option>
                  <option value="vata">Vata</option>
                  <option value="pitta">Pitta</option>
                  <option value="kapha">Kapha</option>
                  <option value="tridoshic">Tridoshic</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Try sample:</span>
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setValue("query", sample, { shouldValidate: true })}
                  className="rounded-full border border-border bg-muted/60 px-3 py-1 text-xs text-foreground hover:bg-secondary cursor-pointer"
                >
                  {sample.slice(0, 42)}...
                </button>
              ))}
            </div>

            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Leaf className="h-4 w-4" />}
              Analyze Ayurvedic Profile
            </Button>
          </form>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      {result && (
        <div className="space-y-6">
          {/* Pipeline Trace + Dosha Chart */}
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-1">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Cpu className="h-4 w-4 text-primary" />
                  NLP Classification &amp; Parallel Paths
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="rounded-lg bg-muted/70 p-3 space-y-1">
                  <p className="text-muted-foreground">Predicted Intent (model.nlp)</p>
                  <p className="font-semibold text-foreground break-all">
                    {result.nlpClassification.intent}
                  </p>
                  <p className="text-primary font-medium">
                    Confidence: {(result.nlpClassification.confidence * 100).toFixed(1)}%
                  </p>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border p-3">
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <GitBranch className="h-3.5 w-3.5" /> CSV Branch Matches
                  </span>
                  <Badge variant="secondary">{result.parallelBranches.csvBranchCount}</Badge>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-border p-3">
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <GitBranch className="h-3.5 w-3.5" /> JSON Branch Matches
                  </span>
                  <Badge variant="secondary">{result.parallelBranches.jsonBranchCount}</Badge>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Converged in {result.parallelBranches.executionMs} ms
                </p>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Estimated Dosha Involvement (%)</CardTitle>
                <CardDescription className="text-xs">
                  Calculated from converged AyurGenixAI CSV &amp; symptoms.json weights
                </CardDescription>
              </CardHeader>
              <CardContent className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={result.doshaProfile} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8e3" />
                    <XAxis dataKey="dosha" fontSize={12} />
                    <YAxis domain={[0, 100]} fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="weight" fill="#166534" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {result.redFlags.length > 0 && (
            <Card className="border-red-200 bg-red-50/70">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm text-red-800">
                  <AlertTriangle className="h-4 w-4" /> Clinical Red Flags — Seek Immediate Medical Care If Present
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="list-disc pl-5 text-xs text-red-800 space-y-1">
                  {result.redFlags.map((flag) => (
                    <li key={flag}>{flag}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Tabs defaultValue="summary">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <TabsList>
                <TabsTrigger value="summary">Structured Summary</TabsTrigger>
                <TabsTrigger value="csv">
                  AyurGenixAI CSV ({result.matchedConditions.length})
                </TabsTrigger>
                <TabsTrigger value="json">
                  Formulations JSON ({result.matchedFormulations.length})
                </TabsTrigger>
                <TabsTrigger value="plants">
                  Medicinal Plants ({result.matchedPlants.length})
                </TabsTrigger>
              </TabsList>
              <VoiceReadoutButton text={result.markdownSummary} />
            </div>

            <TabsContent value="summary">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4 text-primary" />
                    Layer 7 · Converged Ayurvedic Assessment
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <MarkdownRenderer content={result.markdownSummary} />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="csv">
              <div className="grid gap-4 md:grid-cols-2">
                {result.matchedConditions.map((m) => (
                  <Card key={m.record.disease}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-base">{m.record.disease}</CardTitle>
                        <Badge variant="secondary">{m.record.dosha}</Badge>
                      </div>
                      <CardDescription className="text-xs">
                        {m.record.sanskrit_name} · {m.record.hindi_name} · Score {m.score}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs">
                      <p>
                        <strong>Herbs:</strong> {m.record.ayurvedic_herbs.split(";").join(", ")}
                      </p>
                      <p>
                        <strong>Formulations:</strong> {m.record.formulation.split(";").join(", ")}
                      </p>
                      <p>
                        <strong>Pathya (Diet/Lifestyle):</strong> {m.record.diet_lifestyle}
                      </p>
                      <p className="text-amber-800">
                        <strong>Precautions:</strong> {m.record.precautions}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="json">
              <div className="grid gap-4 md:grid-cols-2">
                {result.matchedFormulations.map((med) => (
                  <Card key={med.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base">{med.name}</CardTitle>
                        <Badge variant="outline">{med.category}</Badge>
                      </div>
                      <CardDescription className="text-xs">
                        {med.sanskritName} · {med.doshaEffect}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs">
                      <p>
                        <strong>Key Ingredients:</strong> {med.keyIngredients.join(", ")}
                      </p>
                      <p>
                        <strong>Typical Dosage:</strong> {med.typicalDosage}
                      </p>
                      <p className="text-red-700">
                        <strong>Contraindications:</strong> {med.contraindications.join(", ")}
                      </p>
                      <p className="text-muted-foreground">
                        Reference: {med.classicalReference}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="plants">
              <div className="grid gap-4 md:grid-cols-2">
                {result.matchedPlants.map((plant) => (
                  <Card key={plant.botanical_name}>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">
                        {plant.sanskrit_name} ({plant.common_name})
                      </CardTitle>
                      <CardDescription className="text-xs italic">
                        {plant.botanical_name} · {plant.source_reference}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-1.5 text-xs">
                      <p>
                        <strong>Part Used:</strong> {plant.part_used}
                      </p>
                      <p>
                        <strong>Rasa / Virya / Vipaka:</strong> {plant.rasa} · {plant.virya} ·{" "}
                        {plant.vipaka}
                      </p>
                      <p>
                        <strong>Dosha Action:</strong> {plant.dosha_action}
                      </p>
                      <p>
                        <strong>Indications:</strong> {plant.primary_indications}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </TabsContent>
          </Tabs>
        </div>
      )}
    </div>
  );
}
