"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, FileText, Loader2, Upload } from "lucide-react";
import { medicalReportSchema, type MedicalReportInput } from "@/lib/validation/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";

interface ReportResult {
  reportType: string;
  extractedBiomarkers: Array<{
    name: string;
    value: string;
    referenceRange: string;
    status: "normal" | "high" | "low" | "borderline" | "unknown";
  }>;
  keyFindings: string[];
  questionsForDoctor: string[];
  urgentWarnings: string[];
  markdownSummary: string;
}

const SAMPLE_REPORT = `Complete Blood Count & Metabolic Panel
Hemoglobin: 10.4 g/dL (Ref: 13.0 - 17.0)
WBC Count: 8,200 /cumm (Ref: 4,000 - 11,000)
Fasting Blood Glucose: 142 mg/dL (Ref: 70 - 99)
HbA1c: 7.1 % (Ref: < 5.7%)
Vitamin D (25-OH): 16 ng/mL (Ref: 30 - 100)
TSH: 3.1 mIU/L (Ref: 0.4 - 4.5)`;

export default function MedicalReportsPage() {
  const [result, setResult] = useState<ReportResult | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { register, handleSubmit, setValue } = useForm<MedicalReportInput>({
    resolver: zodResolver(medicalReportSchema),
    defaultValues: { reportText: "", patientContext: "" },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setValue("fileDataUrl", reader.result);
        setValue("mimeType", file.type || "image/png");
      }
    };
    reader.readAsDataURL(file);
  };

  const onSubmit = async (values: MedicalReportInput) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await res.json()) as ReportResult & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to analyze report.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error while calling the Genkit Medical Report flow.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="secondary" className="mb-2">
          Layer 4A · Firebase Genkit + Gemini 2.5 Flash OCR &amp; Summarization
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight">Medical Report Processing</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload a lab report image/PDF or paste report text for structured biomarker extraction
          and plain-language summarization.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Upload or Paste Medical Report</CardTitle>
          <CardDescription>
            Validated with Zod and processed by the Genkit <code className="text-xs">medicalReportFlow</code>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="reportFile">Upload Image or PDF (Optional)</Label>
                <label
                  htmlFor="reportFile"
                  className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-input bg-muted/40 px-3 text-xs text-muted-foreground hover:bg-muted"
                >
                  <Upload className="h-4 w-4 text-primary" />
                  <span className="truncate">{fileName ?? "Choose report PNG, JPG, or PDF"}</span>
                </label>
                <input
                  id="reportFile"
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="patientContext">Patient Context (Optional)</Label>
                <Input
                  id="patientContext"
                  placeholder="e.g., 38yo male, fatigue and routine checkup"
                  {...register("patientContext")}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="reportText">Report Text</Label>
                <button
                  type="button"
                  onClick={() => setValue("reportText", SAMPLE_REPORT)}
                  className="text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  Load sample lab panel
                </button>
              </div>
              <Textarea
                id="reportText"
                rows={6}
                placeholder="Paste lab test values, radiology impressions, or discharge summary..."
                {...register("reportText")}
              />
            </div>

            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
              Analyze Medical Report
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
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">{result.reportType}</CardTitle>
                <Badge variant="secondary">
                  {result.extractedBiomarkers.length} Biomarkers Extracted
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/60">
                    <th className="p-2.5 font-semibold">Biomarker</th>
                    <th className="p-2.5 font-semibold">Value</th>
                    <th className="p-2.5 font-semibold">Reference Range</th>
                    <th className="p-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {result.extractedBiomarkers.map((b) => (
                    <tr key={b.name} className="border-b border-border">
                      <td className="p-2.5 font-medium">{b.name}</td>
                      <td className="p-2.5">{b.value}</td>
                      <td className="p-2.5 text-muted-foreground">{b.referenceRange}</td>
                      <td className="p-2.5">
                        <Badge
                          variant={
                            b.status === "normal"
                              ? "secondary"
                              : b.status === "high" || b.status === "low"
                                ? "destructive"
                                : "amber"
                          }
                        >
                          {b.status.toUpperCase()}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Patient-Friendly Summary &amp; Doctor Questions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <MarkdownRenderer content={result.markdownSummary} />
              {result.questionsForDoctor.length > 0 && (
                <div className="rounded-lg border border-border bg-muted/40 p-4">
                  <p className="mb-2 text-xs font-semibold text-foreground">
                    Questions to Ask Your Physician
                  </p>
                  <ul className="list-disc pl-5 text-xs text-muted-foreground space-y-1">
                    {result.questionsForDoctor.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
