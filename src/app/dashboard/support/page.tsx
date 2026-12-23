"use client";

import { useState } from "react";
import { CheckCircle2, LifeBuoy, Loader2, Send } from "lucide-react";
import { apiClient, type ComplaintCategory } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const CATEGORIES: Array<{ value: ComplaintCategory; label: string }> = [
  { value: "general_feedback", label: "General Feedback / Complaint" },
  { value: "bug_report", label: "Bug Report" },
  { value: "account_issue", label: "Account & Login Issue" },
  { value: "ai_accuracy", label: "AI / Ayurvedic Output Feedback" },
  { value: "privacy_security", label: "Privacy & Security" },
  { value: "billing", label: "Billing & Cost Estimator" },
];

export default function SupportPage() {
  const [category, setCategory] = useState<ComplaintCategory>("general_feedback");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ ticketId: string; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setConfirmation(null);

    if (description.trim().length < 10) {
      setError("Please describe your issue in at least 10 characters.");
      return;
    }

    setLoading(true);
    try {
      const res = await apiClient.submitComplaint({
        category,
        description: description.trim(),
      });
      setConfirmation({ ticketId: res.ticket_id, message: res.message });
      setDescription("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit support request.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="secondary" className="mb-2">
          Support · Email Confirmation via FastAPI
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight">Contact Support</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Report a bug, account issue, or complaint. A confirmation email will be sent to your
          signed-in account address.
        </p>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <LifeBuoy className="h-4 w-4 text-primary" />
            Submit a Support Ticket
          </CardTitle>
          <CardDescription>
            Up to 2,000 characters. Your account email is attached automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="support-category">Category</Label>
              <select
                id="support-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="flex h-10 w-full rounded-lg border border-input bg-white px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="support-description">Description</Label>
                <span className="text-xs text-muted-foreground">{description.length} / 2000</span>
              </div>
              <Textarea
                id="support-description"
                rows={5}
                maxLength={2000}
                placeholder="Describe what happened or how we can help..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            {confirmation && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Ticket {confirmation.ticketId}</p>
                  <p>{confirmation.message}</p>
                </div>
              </div>
            )}

            <Button type="submit" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Send Support Request
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
