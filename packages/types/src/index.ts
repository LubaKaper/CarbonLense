// ── Facility ──
export interface Facility {
  id: string;
  name: string;
  capacity_mw: number;
  subregion_code: string;
  cod?: string | null;
  created_at: string;
}

export interface FacilityWithFactor extends Facility {
  emission_factor: {
    lbs_per_mwh: number;
    dataset_version: string;
  };
}

// ── Dataset ──
export interface Dataset {
  id: string;
  version: string;
  source_sha256: string;
  published_date: string;
  ingested_at: string;
  is_active: boolean;
}

// ── Emission Rate ──
export interface EmissionRate {
  id: string;
  dataset_id: string;
  subregion_code: string;
  lbs_per_mwh: number;
}

// ── Upload ──
export interface Upload {
  id: string;
  facility_id: string;
  original_name: string;
  file_sha256: string;
  storage_key: string;
  byte_size: number;
  committed: boolean;
  uploaded_at: string;
}

export interface UploadSummary {
  upload_id: string;
  file_sha256: string;
  summary: {
    record_count: number;
    total_mwh: number;
    period_start: string;
    period_end: string;
  };
}

// ── Generation Period ──
export interface GenerationPeriod {
  id: string;
  upload_id: string;
  facility_id: string;
  period_start: string;
  period_end: string;
  generation_mwh: number;
}

// ── Calculation Run ──
export interface CalculationRun {
  id: string;
  facility_id: string;
  upload_id: string;
  dataset_id: string;
  emission_rate_id: string;
  total_mwh: number;
  lbs_per_mwh: number;
  dataset_version: string;
  adjustment_factor: number;
  raw_mt: number;
  adjusted_mt: number;
  formula_version: string;
  inputs_snapshot: Record<string, unknown>;
  superseded_by?: string | null;
  calculated_at: string;
}

// ── Calculation Result (API response) ──
export interface CalculationResult {
  id: string;
  total_mwh: number;
  lbs_per_mwh: number;
  raw_mt: number;
  adjusted_mt: number;
  formula_version: string;
  dataset_version: string;
}

// ── Readiness Check ──
export interface ReadinessCheck {
  id: string;
  facility_id: string;
  calculation_id: string;
  status: 'READY_FOR_REPORT' | 'NOT_READY';
  blocking_count: number;
  advisory_count: number;
  issues: ReadinessIssue[];
  checked_at: string;
}

export interface ReadinessIssue {
  check: string;
  status: 'PASS' | 'FAIL' | 'WARN';
  severity: 'blocking' | 'advisory';
  message: string;
}

export interface ReadinessResponse {
  id: string;
  status: 'READY_FOR_REPORT' | 'NOT_READY';
  blocking_count: number;
  advisory_count: number;
  checks: ReadinessIssue[];
}

// ── Audit Log ──
export interface AuditLog {
  id: number;
  event_type: string;
  resource_type: string;
  resource_id: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export type AuditEventType =
  | 'facility_created'
  | 'generation_data_uploaded'
  | 'calculation_executed'
  | 'readiness_checked'
  | 'report_generated'
  | 'export_created';

// ── Report Artifact ──
export interface ReportArtifact {
  id: string;
  calculation_id: string;
  readiness_id: string;
  template_version: string;
  pdf_key?: string | null;
  pdf_sha256?: string | null;
  json_key?: string | null;
  json_sha256?: string | null;
  zip_key?: string | null;
  zip_sha256?: string | null;
  generated_at: string;
}

// ── JSON Report Schema ──
export interface MonitoringReport {
  meta: {
    template_version: string;
    generated_at: string;
    formula_version: string;
    dataset_version: string;
    dataset_source_sha256: string;
    upload_sha256: string;
  };
  facility: {
    id: string;
    name: string;
    capacity_mw: number;
    subregion_code: string;
  };
  monitoring: {
    period_start: string;
    period_end: string;
    total_mwh: number;
    record_count: number;
  };
  emission: {
    lbs_per_mwh: number;
    subregion_code: string;
    dataset_version: string;
  };
  calculation: {
    raw_mt: number;
    adjustment_factor: number;
    adjusted_mt: number;
    formula_version: string;
  };
  readiness: {
    status: string;
    blocking_count: number;
    advisory_count: number;
    checks: ReadinessIssue[];
  };
  revenue: Array<{
    price_per_mt: number;
    platform_fee_pct: number;
    gross_revenue: number;
    net_revenue: number;
  }>;
  audit: Array<{
    event_type: string;
    created_at: string;
  }>;
}

// ── CSV Validation ──
export interface CsvValidationIssue {
  row?: number;
  field?: string;
  message: string;
  severity: 'BLOCKING' | 'WARNING';
}

// ── Subregion Response ──
export interface SubregionResponse {
  subregion_code: string;
  lbs_per_mwh: number;
  dataset_version: string;
  dataset_source_sha256: string;
}

// ── API Error ──
export interface ApiError {
  error: string;
  code: string;
  issues?: CsvValidationIssue[];
}
