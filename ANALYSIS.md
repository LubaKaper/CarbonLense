# CarbonLens Implementation Analysis

## Part 1 — CSV Fixture Provenance

| File | Source | Real/Synthetic | Verifiable? |
|------|--------|---------------|-------------|
| `agua-caliente-2024.csv` | EIA Form 923, Plant ID 57373 | **Real** | Yes — EIA Open Data API |
| `agua-caliente-2023.csv` | EIA Form 923, Plant ID 57373 | **Real** | Yes — EIA Open Data API |
| `prairie-wolf-2024.csv` | Hand-crafted to match TDD spec | **Fully synthetic** | No — fabricated values |

### Details

**agua-caliente-2024.csv & agua-caliente-2023.csv** — These contain real monthly net generation (MWh) for the **Agua Caliente Solar Project** (290 MW, Maricopa County, AZ, eGRID subregion AZNM). Data was queried from the EIA Open Data API v2 endpoint `electricity/facility-fuel/data` using `plantCode=57373` and `primeMover=PV`. The 12 monthly values per file are directly from EIA Form 923 filings. The period_start/period_end date boundaries (1st-of-month to 1st-of-next-month) were derived from the monthly reporting cadence — EIA reports generation per calendar month, so "January 2024" was mapped to `2024-01-01 → 2024-02-01`. This boundary convention is a formatting choice, not raw EIA data.

**prairie-wolf-2024.csv** — **Entirely synthetic.** 12 monthly MWh values were fabricated to sum to exactly 350,400 MWh matching the TDD's golden-case test specification. The seasonal curve was hand-shaped to look plausible for a solar facility but the individual monthly values have no real-world basis. "Prairie Wolf" is a fictional facility name from the TDD.

---

## Part 2 — Realistic Canonical CSV Format

A real solar operator's SCADA/DAS export would be richer than our current 3-column format. Proposed canonical schema:

### REQUIRED columns

| Column | Type | Description |
|--------|------|-------------|
| `period_start` | ISO 8601 date | Start of measurement period (inclusive) |
| `period_end` | ISO 8601 date | End of measurement period (exclusive) |
| `generation_mwh` | decimal | Net generation in MWh for the period |

### OPTIONAL columns (for production-grade ingestion)

| Column | Type | Description |
|--------|------|-------------|
| `meter_id` | string | Revenue-grade meter identifier |
| `data_source` | enum | `scada`, `meter`, `estimated`, `manual` |
| `timezone` | IANA tz | e.g. `America/Phoenix` — critical for DST handling |
| `curtailment_mwh` | decimal | Energy curtailed by grid operator |
| `availability_pct` | decimal 0-100 | Plant availability during period |
| `irradiance_kwh_m2` | decimal | Plane-of-array irradiance (for performance ratio) |
| `notes` | string | Free-text operator notes |

### Why this matters

- **meter_id**: MRV standards (Verra VCS, CDM) require traceable metering. A single facility may have multiple inverter-level meters.
- **data_source**: Auditors need to know if a value is revenue-meter measured or estimated (e.g., during meter outage). Estimated values may require different treatment.
- **timezone**: Our current `new Date()` parsing is timezone-naive. A facility in Arizona (no DST) vs California (DST) can shift period boundaries. Production should require explicit timezone or assume UTC.
- **curtailment_mwh**: For accurate displacement claims, curtailed energy is sometimes included in "potential generation" calculations.

---

## Part 3 — Production Validation & Readiness Checks

### Currently Implemented

**CSV Validator (11 checks):**

| # | Check | Severity | Status |
|---|-------|----------|--------|
| 1 | CSV parse failure | BLOCKING | Done |
| 2 | Zero data rows | BLOCKING | Done |
| 3 | Required columns missing | BLOCKING | Done |
| 4 | Invalid date values | BLOCKING | Done |
| 5 | end <= start | BLOCKING | Done |
| 6 | Negative generation | BLOCKING | Done |
| 7 | Future dates | BLOCKING | Done |
| 8 | Overlapping periods | BLOCKING | Done |
| 9 | Gap > 31 days | BLOCKING | Done |
| 10 | Theoretical max exceeded (capacity × hours × 1.01) | WARNING | Done |
| 11 | No rows with generation > 0 | BLOCKING | Done |

**Readiness Engine (12 checks):**

| # | Check | Severity | Status |
|---|-------|----------|--------|
| 1 | no_subregion | blocking | Done |
| 2 | no_emission_factor | blocking | Done |
| 3 | no_calculation | blocking | Done |
| 4 | missing_formula_version | blocking | Done |
| 5 | missing_dataset_version | blocking | Done |
| 6 | no_valid_records | blocking | Done |
| 7 | negative_generation | blocking | Done |
| 8 | missing_periods (calendar months) | blocking | Done |
| 9 | gap_exceeds_31d | blocking | Done |
| 10 | missing_audit_events | blocking | Done |
| 11 | max_generation_exceeded | advisory | Done |
| 12 | short_reporting_period (< 12 months) | advisory | Done |

### Missing for Production — Grouped by Category

**BLOCKING (should add):**

| Check | Description | Why it matters |
|-------|-------------|---------------|
| Duplicate period detection | Same start+end appears twice in one upload | Double-counting inflates displacement claims |
| SHA-256 duplicate upload | Same file hash already committed for this facility | Prevents accidental re-upload |
| Timezone consistency | Mixed or missing timezone info across rows | Period boundaries shift, causing overlaps or gaps |
| Unit sanity floor | generation_mwh = 0.001 for a 290MW plant is suspicious | Catches unit errors (kWh uploaded as MWh) |
| Encoding validation | File must be valid UTF-8, no BOM issues | Garbled data from Excel exports |
| Max file size pre-check | Reject before parsing if > configured limit | DoS prevention |

**WARNING (should add):**

| Check | Description | Why it matters |
|-------|-------------|---------------|
| Statistical outlier detection | Month-over-month change > 3σ from facility's historical mean | Catches data entry errors (e.g., 660,000 instead of 66,000) |
| Capacity factor reasonableness | CF < 5% or > 35% for solar in a given month | Flags likely errors for arid vs cloudy regions |
| Year-over-year variance | > 20% change from prior year same month | Degradation vs data error |
| Zero-generation months | MWh = 0 for a month with expected irradiance | Could be legitimate (construction) or data gap |
| Dataset version staleness | eGRID dataset > 2 years old | Emission factors may have changed significantly |
| Pending superseded calculations | Old calc runs exist without superseding | Data hygiene check |

---

## Part 4 — Real MRV Requirement Sources

### 1. CDM AMS-I.D (v18) — Grid-Connected Renewable Electricity Generation

- **What it covers**: Baseline methodology, monitoring parameters, emission factor selection, leakage assessment
- **Key requirements**: Revenue-grade metering (±2% accuracy), monthly monitoring, grid emission factor from official source, 10-year crediting period
- **MVP impact**: Our formula `(MWh × lbs/MWh) / 2204.62` aligns with the simplified calculation. We correctly use grid marginal emission factors (eGRID). Missing: metering accuracy attestation, leakage calculation (typically zero for solar but must be stated).
- **Phase**: MVP (template already implements AMS-I.D sections)

### 2. Verra VCS (Verified Carbon Standard) — VM0010 / VMD0048

- **What it covers**: Project registration, monitoring report format, verification requirements, dMRV (digital MRV) guidance
- **Key requirements**: Third-party verification body, monitoring plan, QA/QC procedures, data management plan, conservative emission factors
- **MVP impact**: Our readiness checklist partially covers QA/QC. Missing: verification body workflow, monitoring plan document, conservative adjustment defaults.
- **Phase**: Post-MVP (adds verification workflow, monitoring plan template)

### 3. EPA eGRID — Emission Factor Source

- **What it covers**: Subregion-level CO2 emission rates for the US grid, updated ~annually
- **Key requirements**: Use non-baseload output emission rate for displacement calculations, cite specific eGRID year and revision
- **MVP impact**: We use eGRID 2023 Rev 2 with SHA-256 versioning. Our `lbs_per_mwh` values are the total output rates. For stricter methodology, we should use **non-baseload** rates (which eGRID also provides) since renewable displacement primarily offsets marginal generation.
- **Phase**: MVP enhancement (add non-baseload rate column to emission_rates table)

### 4. Gold Standard — Renewable Energy Activity Requirements

- **What it covers**: Additionality demonstration, stakeholder consultation, SDG impact, monitoring methodology
- **Key requirements**: Similar to CDM AMS-I.D but with additional sustainable development criteria
- **MVP impact**: Beyond current scope. Would require additional metadata fields for SDG contributions.
- **Phase**: Phase 2+

### 5. ISO 14064-2 — Project-Level GHG Quantification

- **What it covers**: Framework for quantifying, monitoring, and reporting GHG reductions at project level
- **Key requirements**: Boundary definition, baseline scenario, uncertainty assessment, QA/QC
- **MVP impact**: Our calculation engine covers quantification. Missing: formal uncertainty assessment, boundary documentation.
- **Phase**: Phase 2 (add uncertainty bounds to calculation output)

---

## Part 5 — Top 5 Build Improvements

### 1. Timezone-Aware Date Handling

- **Effort**: ~4 hours
- **Phase**: MVP (should fix before real users)
- **Affected code**: `apps/api/src/lib/csv-validator.ts:51-52`, `apps/api/src/lib/readiness-engine.ts:91-92`, all `new Date()` calls
- **Problem**: `new Date('2024-01-01')` is parsed as UTC midnight, but solar facilities operate in local time. A facility in `America/Phoenix` uploading data for "January 2024" means MST, not UTC. This can cause period boundary mismatches.
- **Fix**: Accept optional `timezone` column in CSV. Default to UTC. Use `date-fns-tz` or `luxon` for timezone-aware parsing. Store all dates as UTC internally.

### 2. Idempotent Upload + Duplicate Detection

- **Effort**: ~2 hours
- **Phase**: MVP
- **Affected code**: `apps/api/src/routes/uploads.ts:57-151`, `apps/api/src/lib/csv-validator.ts`
- **Problem**: Nothing prevents uploading the same CSV twice for the same facility. This creates duplicate `generation_periods` and inflates displacement calculations.
- **Fix**: Check `file_sha256` against existing committed uploads for the facility. Add unique constraint on `(facility_id, period_start, period_end)` in `generation_periods`. Return 409 on duplicate.

### 3. Non-Baseload Emission Rates

- **Effort**: ~3 hours
- **Phase**: MVP enhancement
- **Affected code**: `apps/api/data/egrid_2023_rev2.json`, `apps/api/schema.sql` (emission_rates table), `apps/api/src/routes/calculations.ts`, `apps/api/src/lib/calculation-engine.ts`
- **Problem**: We use total output emission rates, but CDM/Verra methodology specifies **non-baseload** (marginal) rates for displacement. Using total rates overstates displacement in most subregions.
- **Fix**: Add `non_baseload_lbs_per_mwh` column. Let user/methodology select which rate to use. Default to non-baseload for new calculations.

### 4. Multi-Year Dataset Support with Migration

- **Effort**: ~6 hours
- **Phase**: Phase 2
- **Affected code**: `datasets` table, seed script, `apps/api/src/routes/calculations.ts`, readiness engine
- **Problem**: When eGRID 2024 is released, we need to support both old and new calculations. Currently `is_active` is a single boolean — switching it retroactively changes the basis for existing reports.
- **Fix**: Add `effective_start`/`effective_end` dates to datasets. Match dataset to generation period dates. Add migration tooling to recalculate with new rates. Add readiness check for "calculation uses outdated dataset."

### 5. Real Supabase Storage + Row-Level Security

- **Effort**: ~4 hours
- **Phase**: Phase 2 (before any multi-tenant use)
- **Affected code**: `apps/api/schema.sql` (line 118 — commented-out REVOKE), `apps/api/src/lib/db.ts`, `apps/api/src/lib/storage.ts`, all routes
- **Problem**: Mock mode has no auth. The schema.sql REVOKE is commented out. In production, any authenticated user could read/modify any facility's data.
- **Fix**: Uncomment REVOKE, add RLS policies scoped to `auth.uid()`, add `owner_id` to facilities table, implement Supabase Auth in the API middleware, pass JWT to Supabase client.
