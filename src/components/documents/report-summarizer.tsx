'use client';

import { useState } from 'react';
import { apiClient, type MedicalReportResponse } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/components/ui/use-toast';
import { Bot, Loader, Save } from 'lucide-react';
import { MarkdownRenderer } from '@/components/shared/markdown-renderer';
import type { Document } from '@/lib/types';

type ReportSummarizerProps = {
  onDocumentAdded: (document: Document) => void;
};

export default function ReportSummarizer({ onDocumentAdded }: ReportSummarizerProps) {
  const [file, setFile] = useState<File | null>(null);
  const [documentType, setDocumentType] = useState<string>('');
  const [reportText, setReportText] = useState<string>('');
  const [result, setResult] = useState<MedicalReportResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const { toast } = useToast();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      setFile(e.target.files[0]);
      setResult(null);
      setIsSaved(false);
    }
  };

  const runAnalysis = async (dataUri?: string, mimeType?: string) => {
    try {
      const res = await apiClient.analyzeReport({
        report_text: reportText.trim(),
        file_data_url: dataUri,
        mime_type: mimeType,
        patient_context: documentType ? `Document type: ${documentType}` : '',
      });
      setResult(res);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Summarization Failed',
        description: err instanceof Error ? err.message : 'Unable to analyze report.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSummarize = async () => {
    if (!file && !reportText.trim()) {
      toast({
        variant: 'destructive',
        description: 'Please upload a file or paste report text first.',
      });
      return;
    }
    if (!documentType) {
      toast({ variant: 'destructive', description: 'Please select a document type.' });
      return;
    }

    if (file) {
      const acceptedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'image/webp'];
      if (!acceptedTypes.includes(file.type)) {
        toast({
          variant: 'destructive',
          description: 'Please upload a valid PDF, JPG, or PNG file.',
        });
        return;
      }
    }

    setIsLoading(true);
    setResult(null);
    setIsSaved(false);

    if (file) {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = async () => {
        await runAnalysis(reader.result as string, file.type || 'image/png');
      };
      reader.onerror = () => {
        toast({
          variant: 'destructive',
          title: 'File Read Error',
          description: 'Could not read the selected file.',
        });
        setIsLoading(false);
      };
    } else {
      await runAnalysis();
    }
  };

  const handleSaveDocument = () => {
    if (!documentType) return;
    const newDoc: Document = {
      id: crypto.randomUUID(),
      name: file?.name || `${documentType} (${new Date().toLocaleDateString()})`,
      type: documentType,
      date: new Date().toISOString().split('T')[0],
      summary: result?.markdown_summary,
    };
    onDocumentAdded(newDoc);
    setIsSaved(true);
    toast({
      title: 'Document Saved',
      description: `${newDoc.name} has been added to your documents.`,
    });
  };

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle>Explain My Report</CardTitle>
        <CardDescription>
          Upload a medical report (PDF, JPG, PNG) or paste text to get a simplified summary.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex-1 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="report-upload">Upload Document</Label>
          <Input
            id="report-upload"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={handleFileChange}
          />
          {file && <p className="mt-2 text-sm text-muted-foreground">Selected: {file.name}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="document-type">Document Type</Label>
          <Select
            onValueChange={(value) => {
              setDocumentType(value);
              setIsSaved(false);
            }}
            value={documentType}
          >
            <SelectTrigger id="document-type">
              <SelectValue placeholder="Select a type..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Lab Report">Lab Report</SelectItem>
              <SelectItem value="Imaging">Imaging</SelectItem>
              <SelectItem value="Consultation">Consultation</SelectItem>
              <SelectItem value="Prescription">Prescription</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="report-text">Or Paste Report Text (Optional)</Label>
          <Textarea
            id="report-text"
            rows={4}
            placeholder="Paste lab test values, impressions, or notes..."
            value={reportText}
            onChange={(e) => setReportText(e.target.value)}
          />
        </div>

        {result && (
          <Card className="bg-secondary/60">
            <CardHeader className="flex-row items-start gap-3 space-y-0">
              <div className="p-2 rounded-full bg-accent text-accent-foreground">
                <Bot size={18} />
              </div>
              <div className="flex-1">
                <CardTitle className="text-base">
                  AI Summary · {result.report_type}
                </CardTitle>
                <CardDescription>
                  Here is a simplified explanation of your report.
                </CardDescription>
              </div>
              <Button onClick={handleSaveDocument} disabled={isSaved} size="sm">
                <Save className="mr-2 h-4 w-4" />
                {isSaved ? 'Saved' : 'Save Document'}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {result.extracted_biomarkers.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {result.extracted_biomarkers.map((b) => (
                    <Badge
                      key={b.name}
                      variant={
                        b.status === 'normal'
                          ? 'secondary'
                          : b.status === 'high' || b.status === 'low'
                            ? 'destructive'
                            : 'outline'
                      }
                    >
                      {b.name}: {b.value} ({b.status})
                    </Badge>
                  ))}
                </div>
              )}
              <MarkdownRenderer content={result.markdown_summary} />
            </CardContent>
          </Card>
        )}

        {isLoading && (
          <div className="flex items-center justify-center p-8 text-muted-foreground">
            <Loader className="mr-2 h-5 w-5 animate-spin" />
            <span>Analyzing report...</span>
          </div>
        )}
      </CardContent>
      <CardFooter>
        <Button
          onClick={handleSummarize}
          disabled={(!file && !reportText.trim()) || !documentType || isLoading}
          className="w-full"
        >
          {isLoading ? (
            <Loader className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Bot className="mr-2 h-4 w-4" />
          )}
          Summarize
        </Button>
      </CardFooter>
    </Card>
  );
}
