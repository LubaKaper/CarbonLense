-- CarbonLens MVP — Database Schema
-- Apply via: psql $DATABASE_URL -f schema.sql
-- Or paste into Supabase SQL Editor

-- Facilities
CREATE TABLE IF NOT EXISTS facilities (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name           TEXT NOT NULL,
  capacity_mw    NUMERIC(10,2) NOT NULL CHECK (capacity_mw > 0),
  subregion_code TEXT NOT NULL,
  cod            DATE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Datasets — versioned eGRID releases
CREATE TABLE IF NOT EXISTS datasets (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version        TEXT NOT NULL UNIQUE,
  source_sha256  CHAR(64) NOT NULL,
  published_date DATE NOT NULL,
  ingested_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_active      BOOLEAN NOT NULL DEFAULT false
);

-- Emission Rates — one row per subregion per dataset
CREATE TABLE IF NOT EXISTS emission_rates (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_id     UUID NOT NULL REFERENCES datasets(id),
  subregion_code TEXT NOT NULL,
  lbs_per_mwh    NUMERIC(10,4) NOT NULL,
  UNIQUE (dataset_id, subregion_code)
);

CREATE INDEX IF NOT EXISTS idx_er_lookup ON emission_rates (dataset_id, subregion_code);

-- Uploads — CSV file metadata
CREATE TABLE IF NOT EXISTS uploads (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id    UUID NOT NULL REFERENCES facilities(id),
  original_name  TEXT NOT NULL,
  file_sha256    CHAR(64) NOT NULL,
  storage_key    TEXT NOT NULL,
  byte_size      BIGINT NOT NULL,
  committed      BOOLEAN NOT NULL DEFAULT false,
  uploaded_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Generation Periods — immutable parsed CSV rows
CREATE TABLE IF NOT EXISTS generation_periods (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  upload_id      UUID NOT NULL REFERENCES uploads(id),
  facility_id    UUID NOT NULL REFERENCES facilities(id),
  period_start   DATE NOT NULL,
  period_end     DATE NOT NULL,
  generation_mwh NUMERIC(15,4) NOT NULL,
  CHECK (period_end > period_start),
  CHECK (generation_mwh >= 0)
);

CREATE INDEX IF NOT EXISTS idx_gp_facility ON generation_periods (facility_id, period_start);

-- Calculation Runs
CREATE TABLE IF NOT EXISTS calculation_runs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id      UUID NOT NULL REFERENCES facilities(id),
  upload_id        UUID NOT NULL REFERENCES uploads(id),
  dataset_id       UUID NOT NULL REFERENCES datasets(id),
  emission_rate_id UUID NOT NULL REFERENCES emission_rates(id),
  total_mwh        NUMERIC(15,4) NOT NULL,
  lbs_per_mwh      NUMERIC(10,4) NOT NULL,
  dataset_version  TEXT NOT NULL,
  adjustment_factor NUMERIC(5,4) NOT NULL DEFAULT 1.0,
  raw_mt           NUMERIC(15,4) NOT NULL,
  adjusted_mt      NUMERIC(15,4) NOT NULL,
  formula_version  TEXT NOT NULL DEFAULT 'v1.0.0',
  inputs_snapshot  JSONB NOT NULL,
  superseded_by    UUID REFERENCES calculation_runs(id),
  calculated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Readiness Checks
CREATE TABLE IF NOT EXISTS readiness_checks (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id    UUID NOT NULL REFERENCES facilities(id),
  calculation_id UUID NOT NULL REFERENCES calculation_runs(id),
  status         TEXT NOT NULL CHECK (status IN ('READY_FOR_REPORT','NOT_READY')),
  blocking_count INT NOT NULL,
  advisory_count INT NOT NULL,
  issues         JSONB NOT NULL,
  checked_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Audit Logs — append-only
CREATE TABLE IF NOT EXISTS audit_logs (
  id            BIGSERIAL PRIMARY KEY,
  event_type    TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id   UUID NOT NULL,
  payload       JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_al_resource ON audit_logs (resource_type, resource_id, created_at);

-- Report Artifacts
CREATE TABLE IF NOT EXISTS report_artifacts (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  calculation_id   UUID NOT NULL REFERENCES calculation_runs(id),
  readiness_id     UUID NOT NULL REFERENCES readiness_checks(id),
  template_version TEXT NOT NULL DEFAULT 'cdm-ams-id/v1.0.0',
  pdf_key  TEXT, pdf_sha256  CHAR(64),
  json_key TEXT, json_sha256 CHAR(64),
  zip_key  TEXT, zip_sha256  CHAR(64),
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Append-only enforcement (run after creating role if using custom roles)
-- REVOKE UPDATE, DELETE ON audit_logs FROM carbonly_api;
