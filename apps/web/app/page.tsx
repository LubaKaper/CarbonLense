'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import ProgressSteps from '@/components/ProgressSteps';
import { createFacility, getSubregion } from '@/lib/api-client';

const SUBREGIONS = [
  'AKGD','AKMS','AZNM','CAMX','ERCT','FRCC','HIMS','HIOA',
  'MROE','MROW','NEWE','NWPP','NYCW','NYLI','NYUP','PRMS',
  'RFCE','RFCM','RFCW','RMPA','SPNO','SPSO','SRMV','SRMW',
  'SRSO','SRTV','SRVC',
];

export default function FacilitySetupPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [capacityMw, setCapacityMw] = useState('');
  const [subregionCode, setSubregionCode] = useState('');
  const [emissionFactor, setEmissionFactor] = useState<{ lbs_per_mwh: number; dataset_version: string; dataset_source_sha256: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [factorLoading, setFactorLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubregionChange = async (code: string) => {
    setSubregionCode(code);
    setEmissionFactor(null);
    if (!code) return;
    setFactorLoading(true);
    try {
      const data = await getSubregion(code);
      setEmissionFactor(data);
    } catch {
      setEmissionFactor(null);
    } finally {
      setFactorLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const facility = await createFacility({
        name,
        capacity_mw: parseFloat(capacityMw),
        subregion_code: subregionCode,
      });
      router.push(`/facility/${facility.id}/upload`);
    } catch (err: any) {
      setError(err.error || 'Failed to create facility');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <ProgressSteps currentStep={0} />
      <Card className="max-w-lg mx-auto">
        <CardHeader>
          <CardTitle>Facility Setup</CardTitle>
          <CardDescription>
            Configure your solar facility to begin the MRV process
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Facility Name</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Prairie Wolf Solar"
                required
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Capacity (MW)</label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={capacityMw}
                onChange={(e) => setCapacityMw(e.target.value)}
                placeholder="e.g. 200"
                required
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">eGRID Subregion</label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                value={subregionCode}
                onChange={(e) => handleSubregionChange(e.target.value)}
                required
              >
                <option value="">Select subregion...</option>
                {SUBREGIONS.map((code) => (
                  <option key={code} value={code}>{code}</option>
                ))}
              </select>
              {factorLoading && <p className="text-sm text-gray-500 mt-1">Loading emission factor...</p>}
              {emissionFactor && (
                <Badge variant="secondary" className="mt-2 font-mono text-xs">
                  {subregionCode}: {emissionFactor.lbs_per_mwh} lbs CO₂/MWh ({emissionFactor.dataset_version})
                </Badge>
              )}
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
          </CardContent>
          <CardFooter>
            <Button type="submit" disabled={loading || !name || !capacityMw || !subregionCode} className="w-full">
              {loading ? 'Creating...' : 'Create Facility & Continue'}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
