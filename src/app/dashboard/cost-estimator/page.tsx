'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { Bot, IndianRupee, Loader } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { apiClient, type HospitalCostResponse } from '@/lib/api-client';
import { MarkdownRenderer } from '@/components/shared/markdown-renderer';

export default function CostEstimatorPage() {
  const [city, setCity] = useState('Kolkata');
  const [hospitalTier, setHospitalTier] = useState<
    'government' | 'charitable' | 'mid-tier-private' | 'corporate-tertiary'
  >('government');
  const [roomType, setRoomType] = useState<
    'general-ward' | 'semi-private' | 'private' | 'icu'
  >('general-ward');
  const [hasInsurance, setHasInsurance] = useState(false);
  const [procedure, setProcedure] = useState('');
  const [result, setResult] = useState<HospitalCostResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!city.trim() || !procedure.trim()) {
      toast({
        variant: 'destructive',
        description: 'Please enter a city and describe the medical procedure.',
      });
      return;
    }

    setIsLoading(true);
    setResult(null);
    try {
      const res = await apiClient.estimateCost({
        procedure: procedure.trim(),
        city: city.trim(),
        hospital_tier: hospitalTier,
        room_type: roomType,
        has_insurance: hasInsurance,
      });
      setResult(res);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: err instanceof Error ? err.message : 'Unable to estimate cost.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-8 p-4 sm:p-6 lg:p-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-primary">
          Estimated Medical Expenditure
        </h1>
        <p className="mt-2 text-muted-foreground">
          Get an AI-powered cost estimate for procedures across Indian hospitals.
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Cost Estimator</CardTitle>
            <CardDescription>
              Specify city, hospital tier, and the service you need. Amrita, your AI assistant,
              will provide an estimate.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="city-input">City</Label>
                <Input
                  id="city-input"
                  placeholder="e.g., Kolkata, Bhubaneswar, Bengaluru"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  disabled={isLoading}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Hospital Tier</Label>
                  <Select
                    value={hospitalTier}
                    onValueChange={(v) =>
                      setHospitalTier(
                        v as
                          | 'government'
                          | 'charitable'
                          | 'mid-tier-private'
                          | 'corporate-tertiary'
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="government">Government / AIIMS</SelectItem>
                      <SelectItem value="charitable">Charitable / Trust</SelectItem>
                      <SelectItem value="mid-tier-private">Mid-Tier Private</SelectItem>
                      <SelectItem value="corporate-tertiary">Corporate Tertiary</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Room Category</Label>
                  <Select
                    value={roomType}
                    onValueChange={(v) =>
                      setRoomType(v as 'general-ward' | 'semi-private' | 'private' | 'icu')
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="general-ward">General Ward</SelectItem>
                      <SelectItem value="semi-private">Semi-Private</SelectItem>
                      <SelectItem value="private">Private Room</SelectItem>
                      <SelectItem value="icu">ICU</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="procedure-desc">Medical Procedure/Service</Label>
                <Textarea
                  id="procedure-desc"
                  placeholder="e.g., General check-up, MRI scan for knee, appendicitis surgery..."
                  value={procedure}
                  onChange={(e) => setProcedure(e.target.value)}
                  disabled={isLoading}
                  rows={4}
                />
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="has-insurance"
                  checked={hasInsurance}
                  onCheckedChange={(checked) => setHasInsurance(Boolean(checked))}
                />
                <Label htmlFor="has-insurance" className="font-normal text-sm">
                  Include health insurance / Ayushman Bharat guidance
                </Label>
              </div>

              <Button
                type="submit"
                disabled={isLoading || !city.trim() || !procedure.trim()}
                className="w-full"
              >
                {isLoading ? (
                  <Loader className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <IndianRupee className="mr-2 h-4 w-4" />
                )}
                Get Estimate
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bot className="h-6 w-6 text-primary" />
              Amrita
            </CardTitle>
            <CardDescription>Your AI Healthcare Assistant</CardDescription>
          </CardHeader>
          <CardContent className="flex-grow flex items-center justify-center">
            {isLoading ? (
              <div className="flex flex-col items-center text-muted-foreground">
                <Loader className="h-8 w-8 animate-spin mb-4" />
                <p>Calculating estimate...</p>
              </div>
            ) : result ? (
              <ScrollArea className="h-[340px] w-full pr-4">
                <div className="space-y-4">
                  <div className="rounded-lg border bg-secondary/50 p-3">
                    <p className="text-xs text-muted-foreground">
                      Estimated Range ({result.city} · {result.typical_stay_days})
                    </p>
                    <p className="text-xl font-bold text-primary">
                      ₹{result.estimated_min_inr.toLocaleString('en-IN')} – ₹
                      {result.estimated_max_inr.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <MarkdownRenderer content={result.markdown_summary} />
                </div>
              </ScrollArea>
            ) : (
              <div className="text-center text-muted-foreground p-4">
                <p className="mb-2">I am Amrita, and I am here to help.</p>
                <p className="text-xs">Your estimated cost will appear here.</p>
              </div>
            )}
          </CardContent>
          <CardContent className="pt-0">
            <div className="border-t pt-4">
              <p className="text-xs text-muted-foreground">
                <strong>Disclaimer:</strong> This is an AI-generated estimate based on available
                data and is intended for informational purposes only. It is not a quote or
                guarantee of final cost. Actual prices may vary. Always consult with the hospital
                and your healthcare provider for precise cost information.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
