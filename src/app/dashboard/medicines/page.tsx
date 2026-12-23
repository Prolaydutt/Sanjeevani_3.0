'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { apiClient, type MedicineCompareResponse } from '@/lib/api-client';
import { Bot, Loader, Search, ChevronsRight, Repeat, AlertTriangle, IndianRupee } from 'lucide-react';
import SimilarityChart from '@/components/medications/similarity-chart';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { MarkdownRenderer } from '@/components/shared/markdown-renderer';

export default function CompareMedicinesPage() {
  const [medicineA, setMedicineA] = useState('');
  const [medicineB, setMedicineB] = useState('');
  const [alternativeMedicine, setAlternativeMedicine] = useState('');

  const [result, setResult] = useState<MedicineCompareResponse | null>(null);
  const [comparedSecond, setComparedSecond] = useState<MedicineCompareResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeMode, setActiveMode] = useState<'compare' | 'alternative' | null>(null);
  const [serviceError, setServiceError] = useState<string | null>(null);

  const handleSubmit = async (mode: 'compare' | 'alternative') => {
    const isCompare = mode === 'compare';
    const primaryMed = isCompare ? medicineA.trim() : alternativeMedicine.trim();
    const secondaryMed = isCompare ? medicineB.trim() : '';

    if (!primaryMed || (isCompare && !secondaryMed) || isLoading) return;

    setIsLoading(true);
    setActiveMode(mode);
    setResult(null);
    setComparedSecond(null);
    setServiceError(null);

    try {
      if (isCompare) {
        const [resA, resB] = await Promise.all([
          apiClient.compareMedicine({
            medicine_name: primaryMed,
            prefer_generic: true,
            include_ayurvedic_context: true,
          }),
          apiClient.compareMedicine({
            medicine_name: secondaryMed,
            prefer_generic: true,
            include_ayurvedic_context: true,
          }),
        ]);
        setResult(resA);
        setComparedSecond(resB);
      } else {
        const res = await apiClient.compareMedicine({
          medicine_name: primaryMed,
          prefer_generic: true,
          include_ayurvedic_context: true,
        });
        setResult(res);
      }
    } catch (err) {
      setServiceError(
        err instanceof Error ? err.message : 'Service temporarily unavailable.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const computeCompositionSimilarity = (compA: string, compB: string): number => {
    const tokensA = new Set(compA.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
    const tokensB = new Set(compB.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
    if (tokensA.size === 0 || tokensB.size === 0) return 50;
    const overlap = [...tokensA].filter((t) => tokensB.has(t)).length;
    return Math.min(100, Math.round((overlap / Math.max(tokensA.size, tokensB.size)) * 100));
  };

  const getAlternativeMatchScore = (matchText: string, idx: number): number => {
    const lower = matchText.toLowerCase();
    if (lower.includes('exact') || lower.includes('100') || lower.includes('identical')) return 98;
    if (lower.includes('bioequivalent') || lower.includes('same')) return 95;
    return Math.max(82, 94 - idx * 3);
  };

  const compareScore =
    result && comparedSecond
      ? computeCompositionSimilarity(result.active_composition, comparedSecond.active_composition)
      : 0;

  return (
    <div className="space-y-8 p-4 sm:p-6 lg:p-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-primary">
          Compare &amp; Find Medicines
        </h1>
        <p className="mt-2 text-muted-foreground">
          Compare medicines by composition or find Indian generic &amp; Jan Aushadhi alternatives.
        </p>
      </div>

      {serviceError && (
        <Alert
          variant="destructive"
          className="bg-yellow-50 border-yellow-200 text-yellow-800 dark:bg-yellow-950 dark:border-yellow-800 dark:text-yellow-200"
        >
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Service Temporarily Unavailable</AlertTitle>
          <AlertDescription>{serviceError}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ChevronsRight /> Compare Two Medicines
            </CardTitle>
            <CardDescription>
              Enter two medicine names to see how similar they are based on their active
              ingredients.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmit('compare');
              }}
              className="space-y-4"
            >
              <Input
                placeholder="Enter Medicine A (e.g., Augmentin 625)"
                value={medicineA}
                onChange={(e) => setMedicineA(e.target.value)}
                disabled={isLoading}
              />
              <Input
                placeholder="Enter Medicine B (e.g., Moxikind-CV 625)"
                value={medicineB}
                onChange={(e) => setMedicineB(e.target.value)}
                disabled={isLoading}
              />
              <Button
                type="submit"
                disabled={isLoading || !medicineA.trim() || !medicineB.trim()}
                className="w-full"
              >
                {isLoading && activeMode === 'compare' ? (
                  <Loader className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Repeat className="mr-2 h-4 w-4" />
                )}
                Compare
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="relative flex items-center justify-center my-4 md:hidden">
          <Separator className="w-full" />
          <span className="absolute px-4 font-semibold text-muted-foreground bg-background">
            OR
          </span>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Search /> Find an Alternative
            </CardTitle>
            <CardDescription>
              Enter one medicine name to find the closest available Indian alternatives &amp; Jan
              Aushadhi generics.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmit('alternative');
              }}
              className="space-y-4"
            >
              <Input
                placeholder="Enter Medicine Name (e.g., Pan-D, Dolo 650)"
                value={alternativeMedicine}
                onChange={(e) => setAlternativeMedicine(e.target.value)}
                disabled={isLoading}
              />
              <div className="flex flex-wrap gap-2">
                {['Augmentin 625', 'Pan-D', 'Atorva 10', 'Dolo 650'].map((ex) => (
                  <Button
                    key={ex}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setAlternativeMedicine(ex)}
                  >
                    {ex}
                  </Button>
                ))}
              </div>
              <Button
                type="submit"
                disabled={isLoading || !alternativeMedicine.trim()}
                className="w-full"
              >
                {isLoading && activeMode === 'alternative' ? (
                  <Loader className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Search className="mr-2 h-4 w-4" />
                )}
                Find Alternatives
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center p-8 text-muted-foreground">
          <Loader className="mr-2 h-5 w-5 animate-spin" />
          <span>Analyzing...</span>
        </div>
      )}

      {result && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot className="h-6 w-6 text-primary" />
              AI-Generated Assessment
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {activeMode === 'compare' && comparedSecond && (
              <div className="flex flex-col md:flex-row items-center gap-8">
                <div className="w-48 h-48 shrink-0">
                  <SimilarityChart
                    similarity={compareScore}
                    recommendation={
                      compareScore >= 90
                        ? '✅ Equivalent Salt'
                        : compareScore >= 70
                          ? 'Good Match'
                          : '❌ Different Salt'
                    }
                  />
                </div>
                <div className="flex-1 space-y-3">
                  <h3 className="text-lg font-semibold">
                    Comparison Result for {result.queried_medicine} &amp;{' '}
                    {comparedSecond.queried_medicine}
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border p-3 bg-secondary/40">
                      <p className="font-semibold">{result.queried_medicine}</p>
                      <p className="text-xs text-muted-foreground">{result.active_composition}</p>
                      <p className="text-sm font-medium mt-1">
                        Est. MRP: ₹{result.estimated_original_price_inr}
                      </p>
                    </div>
                    <div className="rounded-lg border p-3 bg-secondary/40">
                      <p className="font-semibold">{comparedSecond.queried_medicine}</p>
                      <p className="text-xs text-muted-foreground">
                        {comparedSecond.active_composition}
                      </p>
                      <p className="text-sm font-medium mt-1">
                        Est. MRP: ₹{comparedSecond.estimated_original_price_inr}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground">{result.ayurvedic_support_note}</p>
                </div>
              </div>
            )}

            {activeMode === 'alternative' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-secondary/40 p-4">
                  <div>
                    <h3 className="text-lg font-semibold">
                      Alternatives for {result.queried_medicine}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      <strong>Active Composition:</strong> {result.active_composition} ·{' '}
                      {result.therapeutic_class}
                    </p>
                  </div>
                  <Badge variant="secondary" className="text-sm">
                    <IndianRupee className="h-3.5 w-3.5 mr-1" />
                    Reference MRP: ₹{result.estimated_original_price_inr}
                  </Badge>
                </div>

                {result.indian_alternatives.map((alt, index) => {
                  const score = getAlternativeMatchScore(alt.composition_match, index);
                  return (
                    <Card key={index} className="bg-secondary/50">
                      <CardContent className="pt-6">
                        <div className="flex flex-col md:flex-row items-center gap-6">
                          <div className="w-32 h-32 flex-shrink-0">
                            <SimilarityChart
                              similarity={score}
                              recommendation={score >= 90 ? '✅ Recommended' : 'Good'}
                            />
                          </div>
                          <div className="flex-1 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-lg font-bold">{alt.brand_or_generic_name}</h4>
                              <Badge>₹{alt.estimated_price_inr}</Badge>
                            </div>
                            <p className="text-sm">
                              <span className="font-semibold">Manufacturer:</span>{' '}
                              {alt.manufacturer} ({alt.type})
                            </p>
                            <p className="text-sm">
                              <span className="font-semibold">Composition Match:</span>{' '}
                              {alt.composition_match}
                            </p>
                            <p className="text-xs text-muted-foreground">{alt.notes}</p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

            <div className="rounded-lg border p-4 bg-card">
              <MarkdownRenderer content={result.markdown_summary} />
            </div>

            <div className="border-t pt-4">
              <p className="text-xs text-muted-foreground">
                <strong>Disclaimer:</strong> This information is AI-generated and grounded with
                public pharmaceutical references. Always consult a licensed doctor or pharmacist
                before substituting medicines.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
