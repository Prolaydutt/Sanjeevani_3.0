"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, Pill, Search } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { medicineCompareSchema, type MedicineCompareInput } from "@/lib/validation/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";

interface MedicineComparisonResult {
  queriedMedicine: string;
  activeComposition: string;
  therapeuticClass: string;
  estimatedOriginalPriceInr: number;
  indianAlternatives: Array<{
    brandOrGenericName: string;
    manufacturer: string;
    type: "Jan Aushadhi Generic" | "Indian Branded Generic" | "Branded Equivalent";
    estimatedPriceInr: number;
    compositionMatch: string;
    notes: string;
  }>;
  sideEffectsAndWarnings: string[];
  ayurvedicSupportNote: string;
  markdownSummary: string;
}

export default function MedicineComparisonPage() {
  const [result, setResult] = useState<MedicineComparisonResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<MedicineCompareInput>({
    resolver: zodResolver(medicineCompareSchema),
    defaultValues: {
      medicineName: "",
      preferGeneric: true,
      includeAyurvedicContext: true,
    },
  });

  const onSubmit = async (values: MedicineCompareInput) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/medicines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await res.json()) as MedicineComparisonResult & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to compare medicine.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error while calling Genkit Medicine Comparison flow.");
    } finally {
      setLoading(false);
    }
  };

  const chartData = result
    ? [
        {
          name: result.queriedMedicine.slice(0, 18),
          priceInr: result.estimatedOriginalPriceInr,
        },
        ...result.indianAlternatives.map((alt) => ({
          name: alt.brandOrGenericName.slice(0, 18),
          priceInr: alt.estimatedPriceInr,
        })),
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="secondary" className="mb-2">
          Layer 4A · Gemini 2.5 Flash + Genkit Web Search Tool
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight">
          Medicine Comparison &amp; Indian Alternatives
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Discover exact active salt compositions, Jan Aushadhi generics, and cost-effective Indian
          alternatives.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Compare a Medicine</CardTitle>
          <CardDescription>
            Enter a branded medicine name (e.g., Augmentin 625, Telma 40, Glycomet-GP 1).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="medicineName">Medicine Name</Label>
              <div className="flex gap-2">
                <Input
                  id="medicineName"
                  placeholder="e.g., Augmentin 625 Duo"
                  {...register("medicineName")}
                />
                <Button type="submit" disabled={loading}>
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                  Compare
                </Button>
              </div>
              {errors.medicineName && (
                <p className="text-xs text-destructive">{errors.medicineName.message}</p>
              )}
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <span className="text-muted-foreground">Examples:</span>
              {["Augmentin 625", "Pan-D", "Atorva 10", "Dolo 650"].map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setValue("medicineName", ex, { shouldValidate: true })}
                  className="rounded-full border border-border bg-muted/60 px-3 py-1 hover:bg-secondary cursor-pointer"
                >
                  {ex}
                </button>
              ))}
            </div>
          </form>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {result && (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-1">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Pill className="h-4 w-4 text-primary" />
                  {result.queriedMedicine}
                </CardTitle>
                <CardDescription className="text-xs">{result.therapeuticClass}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p>
                  <strong>Active Composition:</strong> {result.activeComposition}
                </p>
                <p>
                  <strong>Estimated Reference MRP:</strong> ₹{result.estimatedOriginalPriceInr}
                </p>
                <div className="rounded-lg bg-secondary/70 p-3 text-secondary-foreground">
                  <strong>Integrative Note:</strong> {result.ayurvedicSupportNote}
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Estimated Strip Price Comparison (INR)</CardTitle>
              </CardHeader>
              <CardContent className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8e3" />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="priceInr" fill="#166534" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {result.indianAlternatives.map((alt) => (
              <Card key={alt.brandOrGenericName}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{alt.brandOrGenericName}</CardTitle>
                    <Badge variant="secondary">₹{alt.estimatedPriceInr}</Badge>
                  </div>
                  <CardDescription className="text-xs">
                    {alt.type} · {alt.manufacturer}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-1 text-xs">
                  <p>
                    <strong>Composition Match:</strong> {alt.compositionMatch}
                  </p>
                  <p className="text-muted-foreground">{alt.notes}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Detailed Comparison &amp; Safety Guidance</CardTitle>
            </CardHeader>
            <CardContent>
              <MarkdownRenderer content={result.markdownSummary} />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
