'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import ProgressSteps from '@/components/ProgressSteps';
import { runReadinessCheck } from '@/lib/api-client';
import { CheckCircle, XCircle, AlertTriangle, Loader2, RefreshCw } from 'lucide-react';

export default function ReadinessPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const facilityId = params.id as string;
  const calculationId = searchParams.get('calculation_id') || '';

  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const doCheck = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await runReadinessCheck({ calculation_id: calculationId });
      setResult(res);
    } catch (err: any) {
      setError(err.error || 'Readiness check failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (calculationId) doCheck();
  }, [calculationId]);

  const getIcon = (status: string) => {
    if (status === 'PASS') return <CheckCircle className="w-5 h-5 text-green-600" aria-label="Passed" />;
    if (status === 'FAIL') return <XCircle className="w-5 h-5 text-red-600" aria-label="Failed" />;
    return <AlertTriangle className="w-5 h-5 text-amber-500" aria-label="Warning" />;
  };

  const isReady = result?.status === 'READY_FOR_REPORT';

  return (
    <div>
      <ProgressSteps currentStep={3} />
      <Card className="max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Readiness Checklist</CardTitle>
          <CardDescription>
            All blocking checks must pass before generating a report
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading && (
            <div className="flex items-center gap-2 text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Running readiness checks...
            </div>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}

          {result && (
            <>
              <Alert variant={isReady ? 'success' : 'destructive'}>
                {isReady ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                <AlertTitle>
                  {isReady ? 'Ready for Report Generation' : `${result.blocking_count} Blocking Issue(s) Must Be Resolved`}
                </AlertTitle>
                <AlertDescription>
                  {result.blocking_count} blocking, {result.advisory_count} advisory
                </AlertDescription>
              </Alert>

              <div className="space-y-2">
                {result.checks
                  .sort((a: any, b: any) => {
                    const order = { FAIL: 0, WARN: 1, PASS: 2 };
                    return (order[a.status as keyof typeof order] || 3) - (order[b.status as keyof typeof order] || 3);
                  })
                  .map((check: any, i: number) => (
                    <div
                      key={i}
                      className={`flex items-start gap-3 p-3 rounded-lg border ${
                        check.status === 'FAIL'
                          ? 'bg-red-50 border-red-200'
                          : check.status === 'WARN'
                          ? 'bg-amber-50 border-amber-200'
                          : 'bg-white border-gray-100'
                      }`}
                    >
                      {getIcon(check.status)}
                      <div>
                        <p className="text-sm font-medium text-gray-900">{check.check}</p>
                        <p className="text-sm text-gray-600">{check.message}</p>
                      </div>
                    </div>
                  ))}
              </div>

              <Button variant="outline" onClick={doCheck} disabled={loading} className="gap-2">
                <RefreshCw className="w-4 h-4" /> Re-Validate
              </Button>
            </>
          )}
        </CardContent>
        <CardFooter className="flex gap-3">
          <Button variant="outline" onClick={() => router.back()}>
            Back
          </Button>
          <Button
            disabled={!isReady}
            onClick={() => router.push(`/facility/${facilityId}/report?calculation_id=${calculationId}&readiness_id=${result?.id}`)}
            className="flex-1"
          >
            Generate Report
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
