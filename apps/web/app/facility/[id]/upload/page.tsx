'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import ProgressSteps from '@/components/ProgressSteps';
import UploadZone from '@/components/UploadZone';
import { createUpload, validateCommitUpload, uploadFileToStorage } from '@/lib/api-client';
import { formatNumber } from '@/lib/utils';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

export default function UploadPage() {
  const params = useParams();
  const router = useRouter();
  const facilityId = params.id as string;

  const [status, setStatus] = useState<'idle' | 'uploading' | 'validating' | 'validated' | 'error'>('idle');
  const [uploadId, setUploadId] = useState('');
  const [summary, setSummary] = useState<any>(null);
  const [fileSha256, setFileSha256] = useState('');
  const [warnings, setWarnings] = useState<any[]>([]);
  const [errors, setErrors] = useState<any[]>([]);
  const [fileName, setFileName] = useState('');

  const handleFileSelected = async (file: File) => {
    setStatus('uploading');
    setErrors([]);
    setFileName(file.name);

    try {
      // 1. Create upload record and get signed URL
      const uploadRes = await createUpload({ facility_id: facilityId, filename: file.name });
      setUploadId(uploadRes.upload_id);

      // 2. Upload file to Supabase Storage
      await uploadFileToStorage(uploadRes.signed_url, file);

      // 3. Validate and commit
      setStatus('validating');
      const commitRes = await validateCommitUpload(uploadRes.upload_id);
      setSummary(commitRes.summary);
      setFileSha256(commitRes.file_sha256);
      setWarnings(commitRes.warnings || []);
      setStatus('validated');
    } catch (err: any) {
      if (err.issues) {
        setErrors(err.issues);
      } else {
        setErrors([{ message: err.error || 'Upload failed' }]);
      }
      setStatus('error');
    }
  };

  return (
    <div>
      <ProgressSteps currentStep={1} />
      <Card className="max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Upload Generation Data</CardTitle>
          <CardDescription>
            Upload a CSV with columns: period_start, period_end, generation_mwh
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <UploadZone
            onFileSelected={handleFileSelected}
            disabled={status === 'uploading' || status === 'validating'}
          />

          {(status === 'uploading' || status === 'validating') && (
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <Loader2 className="w-4 h-4 animate-spin" />
              {status === 'uploading' ? 'Uploading file...' : 'Validating CSV...'}
            </div>
          )}

          {status === 'error' && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Validation Failed</AlertTitle>
              <AlertDescription>
                <ul className="list-disc list-inside mt-2 space-y-1">
                  {errors.map((issue, i) => (
                    <li key={i} className="text-sm">
                      {issue.row ? `Row ${issue.row}: ` : ''}{issue.message}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )}

          {status === 'validated' && summary && (
            <>
              <Alert variant="success">
                <CheckCircle2 className="h-4 w-4" />
                <AlertTitle>Validation Passed</AlertTitle>
                <AlertDescription>
                  {summary.record_count} records validated successfully
                </AlertDescription>
              </Alert>

              <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-500">Records:</span>{' '}
                    <span className="font-medium">{summary.record_count}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Total MWh:</span>{' '}
                    <span className="font-medium">{formatNumber(summary.total_mwh, 0)}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Period:</span>{' '}
                    <span className="font-medium">{summary.period_start} — {summary.period_end}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">File:</span>{' '}
                    <span className="font-medium">{fileName}</span>
                  </div>
                </div>
                <div className="pt-2 border-t">
                  <span className="text-gray-500 text-sm">SHA-256:</span>
                  <Badge variant="secondary" className="ml-2 font-mono text-xs">
                    {fileSha256.slice(0, 16)}...
                  </Badge>
                </div>
              </div>

              {warnings.length > 0 && (
                <Alert variant="warning">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Warnings</AlertTitle>
                  <AlertDescription>
                    <ul className="list-disc list-inside mt-1">
                      {warnings.map((w, i) => (
                        <li key={i} className="text-sm">{w.message}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
            </>
          )}
        </CardContent>
        <CardFooter className="flex gap-3">
          <Button variant="outline" onClick={() => router.push('/')}>
            Back
          </Button>
          <Button
            disabled={status !== 'validated'}
            onClick={() => router.push(`/facility/${facilityId}/calculate?upload_id=${uploadId}`)}
            className="flex-1"
          >
            Continue to Calculation
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
