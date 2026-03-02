'use client';

import { useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import ProgressSteps from '@/components/ProgressSteps';
import { generateReport, createExport, getArtifactUrl } from '@/lib/api-client';
import { Loader2, FileText, Download, Package } from 'lucide-react';

export default function ReportPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const facilityId = params.id as string;
  const calculationId = searchParams.get('calculation_id') || '';
  const readinessId = searchParams.get('readiness_id') || '';

  const [artifact, setArtifact] = useState<any>(null);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const handleGenerate = async () => {
    setGenerating(true);
    setError('');
    try {
      const res = await generateReport({
        calculation_id: calculationId,
        readiness_id: readinessId,
      });
      setArtifact(res);
    } catch (err: any) {
      setError(err.error || 'Report generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async (type: 'pdf' | 'json' | 'zip') => {
    if (!artifact) return;
    try {
      const { signed_url } = await getArtifactUrl(artifact.id, type);
      window.open(signed_url, '_blank');
    } catch (err: any) {
      setError(err.error || 'Download failed');
    }
  };

  const handleExport = async () => {
    if (!artifact) return;
    setExporting(true);
    setError('');
    try {
      await createExport({ artifact_id: artifact.id });
      handleDownload('zip');
    } catch (err: any) {
      setError(err.error || 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <ProgressSteps currentStep={4} />
      <Card className="max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Report Generation & Export</CardTitle>
          <CardDescription>
            Generate your verification-ready monitoring report
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {error && <p className="text-sm text-red-600">{error}</p>}

          {!artifact ? (
            <div className="text-center py-8">
              <FileText className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-600 mb-4">Ready to generate your CDM AMS-I.D monitoring report</p>
              <Button onClick={handleGenerate} disabled={generating} size="lg" className="gap-2">
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Generating Report...
                  </>
                ) : (
                  <>
                    <FileText className="w-4 h-4" /> Generate Report
                  </>
                )}
              </Button>
            </div>
          ) : (
            <>
              <div className="bg-green-50 border border-green-200 rounded-lg p-6">
                <h3 className="font-semibold text-green-800 mb-3">Report Generated Successfully</h3>
                <div className="space-y-2 text-sm">
                  <div>
                    <span className="text-gray-500">PDF SHA-256:</span>
                    <Badge variant="secondary" className="ml-2 font-mono text-xs">
                      {artifact.pdf_sha256?.slice(0, 24)}...
                    </Badge>
                  </div>
                  <div>
                    <span className="text-gray-500">Template:</span>
                    <Badge variant="secondary" className="ml-2 text-xs">
                      {artifact.template_version}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Button variant="outline" onClick={() => handleDownload('pdf')} className="gap-2">
                  <Download className="w-4 h-4" /> Download PDF
                </Button>
                <Button variant="outline" onClick={() => handleDownload('json')} className="gap-2">
                  <Download className="w-4 h-4" /> Download JSON
                </Button>
              </div>

              <div className="border-t pt-4">
                <Button
                  onClick={handleExport}
                  disabled={exporting}
                  size="lg"
                  className="w-full gap-2"
                >
                  {exporting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Building Export...
                    </>
                  ) : (
                    <>
                      <Package className="w-4 h-4" /> Export ZIP Package
                    </>
                  )}
                </Button>
                <p className="text-xs text-gray-400 mt-2">
                  Includes: PDF, JSON, source CSV, audit_trail.json, manifest.txt with SHA-256 hashes
                </p>
              </div>
            </>
          )}

          <p className="text-xs text-muted-foreground italic">
            Revenue figures are estimates. Actual revenue depends on registry acceptance and market conditions.
          </p>
        </CardContent>
        <CardFooter className="flex gap-3">
          <Button variant="outline" onClick={() => router.back()}>
            Back
          </Button>
          <Button variant="outline" onClick={() => router.push('/')} className="flex-1">
            Start New Facility
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
