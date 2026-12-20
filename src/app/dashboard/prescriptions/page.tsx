"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, ShieldAlert, Stethoscope, Upload } from "lucide-react";
import { prescriptionSchema, type PrescriptionInput } from "@/lib/validation/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { MarkdownRenderer } from "@/components/shared/markdown-renderer";

interface PrescriptionResult {
  prescriberOrClinic: string;
  diagnosisOrNotes: string;
  medications: Array<{
    name: string;
    genericComposition: string;
    dosage: string;
    frequency: string;
    duration: string;
    purpose: string;
    instructions: string;
  }>;
  safetyChecks: string[];
  markdownSummary: string;
}

const SAMPLE_RX = `Rx:
1. Tab Augmentin 625 Duo - 1 tab BD x 5 days after food
2. Tab Pan-D - 1 cap OD before breakfast x 10 days
3. Tab Dolo 650 - 1 tab SOS for fever > 100 F (max 3/day)
4. Syp Ascoril LS - 10 ml TID x 5 days`;

export default function PrescriptionParserPage() {
  const [result, setResult] = useState<PrescriptionResult | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { register, handleSubmit, setValue } = useForm<PrescriptionInput>({
    resolver: zodResolver(prescriptionSchema),
    defaultValues: { prescriptionText: "" },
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

  const onSubmit = async (values: PrescriptionInput) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/prescriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await res.json()) as PrescriptionResult & { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to parse prescription.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error while calling the Genkit Prescription Parser.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="secondary" className="mb-2">
          Layer 4A · Firebase Genkit + Gemini 2.5 Flash Prescription Parsing
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight">Prescription Parser</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Decode prescription abbreviations (OD, BD, SOS), active salt compositions, and food
          timing instructions.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Prescription Input</CardTitle>
          <CardDescription>Upload a photo/PDF or paste prescription text.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rxFile">Upload Prescription Image / PDF (Optional)</Label>
              <label
                htmlFor="rxFile"
                className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-input bg-muted/40 px-3 text-xs text-muted-foreground hover:bg-muted"
              >
                <Upload className="h-4 w-4 text-primary" />
                <span className="truncate">{fileName ?? "Choose prescription photo or PDF"}</span>
              </label>
              <input
                id="rxFile"
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="prescriptionText">Prescription Text</Label>
                <button
                  type="button"
                  onClick={() => setValue("prescriptionText", SAMPLE_RX)}
                  className="text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  Load sample Rx
                </button>
              </div>
              <Textarea
                id="prescriptionText"
                rows={5}
                placeholder="Paste prescription lines..."
                {...register("prescriptionText")}
              />
            </div>

            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Stethoscope className="h-4 w-4" />}
              Parse Prescription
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
          <div className="grid gap-4 md:grid-cols-2">
            {result.medications.map((med) => (
              <Card key={med.name}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">{med.name}</CardTitle>
                    <Badge variant="secondary">{med.frequency}</Badge>
                  </div>
                  <CardDescription className="text-xs">{med.genericComposition}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-1.5 text-xs">
                  <p>
                    <strong>Dosage &amp; Duration:</strong> {med.dosage} · {med.duration}
                  </p>
                  <p>
                    <strong>Purpose:</strong> {med.purpose}
                  </p>
                  <p className="text-primary font-medium">{med.instructions}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {result.safetyChecks.length > 0 && (
            <Card className="border-amber-200 bg-amber-50/70">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm text-amber-900">
                  <ShieldAlert className="h-4 w-4" /> Pharmacist Safety Notes
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="list-disc pl-5 text-xs text-amber-900 space-y-1">
                  {result.safetyChecks.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Structured Schedule Overview</CardTitle>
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
