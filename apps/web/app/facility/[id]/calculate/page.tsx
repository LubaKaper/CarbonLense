'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import ProgressSteps from '@/components/ProgressSteps';
import { runCalculation } from '@/lib/api-client';
import { formatNumber, formatCurrency } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

export default function CalculatePage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const facilityId = params.id as string;
  const uploadId = searchParams.get('upload_id') || '';

  const [calcResult, setCalcResult] = useState<any>(null);
  const [adjustmentFactor, setAdjustmentFactor] = useState(1.0);
  const [customPrice, setCustomPrice] = useState('15');
  const [platformFee, setPlatformFee] = useState(15);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const doCalculation = useCallback(async (factor: number) => {
    setLoading(true);
    setError('');
    try {
      const result = await runCalculation({
        facility_id: facilityId,
        upload_id: uploadId,
        adjustment_factor: factor,
      });
      setCalcResult(result);
    } catch (err: any) {
      setError(err.error || 'Calculation failed');
    } finally {
      setLoading(false);
    }
  }, [facilityId, uploadId]);

  useEffect(() => {
    if (uploadId) doCalculation(1.0);
  }, [uploadId, doCalculation]);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setAdjustmentFactor(val);
    const timeout = setTimeout(() => doCalculation(val), 400);
    return () => clearTimeout(timeout);
  };

  const revenueRows = calcResult ? [
    { price: 7, label: '$7/MT' },
    { price: 20, label: '$20/MT' },
    { price: parseFloat(customPrice) || 0, label: `$${customPrice}/MT (custom)` },
  ] : [];

  return (
    <div>
      <ProgressSteps currentStep={2} />
      <Card className="max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Calculation Results</CardTitle>
          <CardDescription>
            CO₂ displacement calculation based on your generation data
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {loading && !calcResult && (
            <div className="flex items-center gap-2 text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Running calculation...
            </div>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}

          {calcResult && (
            <>
              {/* Main result */}
              <div className="bg-green-50 border border-green-200 rounded-lg p-6 text-center">
                <p className="text-sm text-green-600 font-medium mb-1">Adjusted CO₂ Displacement</p>
                <p className="text-4xl font-bold text-green-700">
                  {formatNumber(calcResult.adjusted_mt)} <span className="text-lg font-normal">MT CO₂</span>
                </p>
              </div>

              {/* Details */}
              <div className="grid grid-cols-2 gap-4 text-sm bg-gray-50 rounded-lg p-4">
                <div>
                  <span className="text-gray-500">Total Generation:</span>
                  <span className="font-mono ml-2">{formatNumber(calcResult.total_mwh, 0)} MWh</span>
                </div>
                <div>
                  <span className="text-gray-500">Emission Rate:</span>
                  <span className="font-mono ml-2">{calcResult.lbs_per_mwh} lbs/MWh</span>
                </div>
                <div>
                  <span className="text-gray-500">Raw Displacement:</span>
                  <span className="font-mono ml-2">{formatNumber(calcResult.raw_mt)} MT</span>
                </div>
                <div>
                  <span className="text-gray-500">Formula:</span>
                  <Badge variant="secondary" className="ml-2 font-mono text-xs">{calcResult.formula_version}</Badge>
                </div>
                <div>
                  <span className="text-gray-500">Dataset:</span>
                  <Badge variant="secondary" className="ml-2 font-mono text-xs">{calcResult.dataset_version}</Badge>
                </div>
              </div>

              {/* Adjustment slider */}
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-2">
                  Adjustment Factor: {adjustmentFactor.toFixed(2)}
                </label>
                <input
                  type="range"
                  min="0.85"
                  max="1.00"
                  step="0.01"
                  value={adjustmentFactor}
                  onChange={handleSliderChange}
                  className="w-full accent-green-600"
                />
                <div className="flex justify-between text-xs text-gray-400 mt-1">
                  <span>0.85</span>
                  <span>1.00</span>
                </div>
              </div>

              {/* Revenue table */}
              <div>
                <h3 className="text-sm font-medium text-gray-700 mb-3">Revenue Estimates</h3>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 text-gray-500 font-medium">Price/MT</th>
                      <th className="text-right py-2 text-gray-500 font-medium">Gross Revenue</th>
                      <th className="text-right py-2 text-gray-500 font-medium">Fee ({platformFee}%)</th>
                      <th className="text-right py-2 text-gray-500 font-medium">Net Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {revenueRows.map((row, i) => {
                      const gross = calcResult.adjusted_mt * row.price;
                      const fee = gross * (platformFee / 100);
                      const net = gross - fee;
                      return (
                        <tr key={i} className="border-b">
                          <td className="py-2">
                            {i === 2 ? (
                              <div className="flex items-center gap-1">
                                $<Input
                                  type="number"
                                  value={customPrice}
                                  onChange={(e) => setCustomPrice(e.target.value)}
                                  className="w-20 h-7 text-sm"
                                  min="0"
                                />
                                /MT
                              </div>
                            ) : row.label}
                          </td>
                          <td className="text-right py-2 font-mono">{formatCurrency(gross)}</td>
                          <td className="text-right py-2 font-mono text-gray-500">{formatCurrency(fee)}</td>
                          <td className="text-right py-2 font-mono font-medium">{formatCurrency(net)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="mt-2">
                  <label className="text-xs text-gray-500">
                    Platform Fee:
                    <input
                      type="number"
                      value={platformFee}
                      onChange={(e) => setPlatformFee(Math.min(25, Math.max(10, parseInt(e.target.value) || 10)))}
                      className="w-14 ml-1 border rounded px-1 text-xs"
                      min="10"
                      max="25"
                    />%
                  </label>
                </div>
              </div>
            </>
          )}
        </CardContent>
        <CardFooter className="flex gap-3">
          <Button variant="outline" onClick={() => router.push(`/facility/${facilityId}/upload`)}>
            Back
          </Button>
          <Button
            disabled={!calcResult}
            onClick={() => router.push(`/facility/${facilityId}/readiness?calculation_id=${calcResult?.id}`)}
            className="flex-1"
          >
            Continue to Readiness Check
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
