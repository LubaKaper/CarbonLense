const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3001';

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}/v1${path}`, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });
  const data = await res.json();
  if (!res.ok) {
    throw { status: res.status, ...data };
  }
  return data as T;
}

// Facilities
export const createFacility = (body: { name: string; capacity_mw: number; subregion_code: string }) =>
  apiFetch<any>('/facilities', { method: 'POST', body: JSON.stringify(body) });

export const getFacility = (id: string) =>
  apiFetch<any>(`/facilities/${id}`);

// Subregions
export const getSubregion = (code: string) =>
  apiFetch<any>(`/subregions/${code}`);

// Uploads
export const createUpload = (body: { facility_id: string; filename: string }) =>
  apiFetch<any>('/uploads', { method: 'POST', body: JSON.stringify(body) });

export const validateCommitUpload = (uploadId: string) =>
  apiFetch<any>(`/uploads/${uploadId}/validate-commit`, { method: 'POST', body: JSON.stringify({ confirm: true }) });

// Calculations
export const runCalculation = (body: { facility_id: string; upload_id: string; adjustment_factor?: number }) =>
  apiFetch<any>('/calculations', { method: 'POST', body: JSON.stringify(body) });

// Readiness
export const runReadinessCheck = (body: { calculation_id: string }) =>
  apiFetch<any>('/readiness-checks', { method: 'POST', body: JSON.stringify(body) });

// Reports
export const generateReport = (body: { calculation_id: string; readiness_id: string }) =>
  apiFetch<any>('/reports', { method: 'POST', body: JSON.stringify(body) });

// Exports
export const createExport = (body: { artifact_id: string }) =>
  apiFetch<any>('/exports', { method: 'POST', body: JSON.stringify(body) });

// Artifacts
export const getArtifactUrl = (id: string, type: 'pdf' | 'json' | 'zip') =>
  apiFetch<{ signed_url: string }>(`/artifacts/${id}?type=${type}`);

// Upload file to signed URL
export const uploadFileToStorage = async (signedUrl: string, file: File) => {
  const res = await fetch(signedUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': 'text/csv' },
  });
  if (!res.ok) throw new Error('File upload failed');
};
