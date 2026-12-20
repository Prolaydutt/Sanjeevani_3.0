"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Hospital, IndianRupee, Loader2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { hospitalCostSchema, type HospitalCostInput } from "@/lib/validation/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";

interface CostEstimateResult {
  procedure: string;
  city: string;
  currency: "INR";
  estimatedMinInr: number;
  estimatedMaxInr: number;
  typicalStayDays: string;
  costBreakdown: Array<{ category: string; minInr: number; maxInr: number }>;
  tierComparison: Array<{ tier: string; estimatedAvgInr: number }>;
  insuranceAndSchemeTips: string[];
  markdownSummary: string;
}

export default function HospitalCostEstimatorPage() {
  const [result, setResult] = useState<CostEstimateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<HospitalCostInput>({
    resolver: zodResolver(hospitalCostSchema),
    defaultValues: {
      procedure: "",
      city: "Bengaluru",
      hospitalTier: "mid-tier-private",
      roomType: "semi-private",
      hasInsurance: false,
    },
  });

  const onSubmit = async (values: HospitalCostInput) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/cost-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await res.json()) as CostEstimateResult & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to estimate costs.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error while calling Hospital Cost Estimation flow.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="secondary" className="mb-2">
          Layer 4A · Firebase Genkit + Gemini 2.5 Flash Hospital Cost Estimation
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight">Hospital Cost Estimator</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Estimate treatment expenses across Indian cities, hospital tiers, and room categories.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Procedure &amp; Hospital Parameters</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="procedure">Medical Procedure or Treatment</Label>
                <Input
                  id="procedure"
                  placeholder="e.g., Laparoscopic Appendectomy, Knee Replacement, Cataract"
                  {...register("procedure")}
                />
                {errors.procedure && (
                  <p className="text-xs text-destructive">{errors.procedure.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="city">City (India)</Label>
                <Input id="city" placeholder="e.g., Bengaluru, Delhi, Pune" {...register("city")} />
                {errors.city && <p className="text-xs text-destructive">{errors.city.message}</p>}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="hospitalTier">Hospital Tier</Label>
                <select
                  id="hospitalTier"
                  className="flex h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
                  {...register("hospitalTier")}
                >
                  <option value="government">Government / AIIMS / Medical College</option>
                  <option value="charitable">Charitable / Trust Hospital</option>
                  <option value="mid-tier-private">Mid-Tier Private (NABH)</option>
                  <option value="corporate-tertiary">Corporate Tertiary Multi-Specialty</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="roomType">Room Category</Label>
                <select
                  id="roomType"
                  className="flex h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
                  {...register("roomType")}
                >
                  <option value="general-ward">General Ward</option>
                  <option value="semi-private">Semi-Private Sharing</option>
                  <option value="private">Single Private Room</option>
                  <option value="icu">ICU / Critical Care</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-foreground">
              <input type="checkbox" className="rounded border-input" {...register("hasInsurance")} />
              <span>Include cashless health insurance / Ayushman Bharat guidance</span>
            </label>

            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Hospital className="h-4 w-4" />}
              Estimate Treatment Cost
            </Button>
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
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">Estimated Range ({result.city})</CardDescription>
                <CardTitle className="flex items-center gap-1 text-xl text-primary">
                  <IndianRupee className="h-5 w-5" />
                  {result.estimatedMinInr.toLocaleString("en-IN")} –{" "}
                  {result.estimatedMaxInr.toLocaleString("en-IN")}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">Typical Hospital Stay</CardDescription>
                <CardTitle className="text-xl">{result.typicalStayDays}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">Cost Components</CardDescription>
                <CardTitle className="text-xl">{result.costBreakdown.length} Categories</CardTitle>
              </CardHeader>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Hospital Tier Comparison (Avg INR)</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={result.tierComparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8e3" />
                    <XAxis dataKey="tier" fontSize={11} />
                    <YAxis fontSize={11} />
                    <Tooltip />
                    <Bar dataKey="estimatedAvgInr" fill="#166534" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Itemized Cost Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {result.costBreakdown.map((item) => (
                  <div
                    key={item.category}
                    className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
                  >
                    <span className="font-medium">{item.category}</span>
                    <span className="font-semibold text-primary">
                      ₹{item.minInr.toLocaleString("en-IN")} – ₹{item.maxInr.toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Insurance &amp; Cost Guidance</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <MarkdownRenderer content={result.markdownSummary} />
              {result.insuranceAndSchemeTips.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-1">
                  {result.insuranceAndSchemeTips.map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
