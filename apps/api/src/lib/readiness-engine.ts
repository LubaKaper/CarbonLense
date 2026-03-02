import { supabase } from './db';
import type { ReadinessIssue } from '@carbonlens/types';
import { hoursInPeriod } from './csv-validator';

interface ReadinessResult {
  status: 'READY_FOR_REPORT' | 'NOT_READY';
  blocking_count: number;
  advisory_count: number;
  issues: ReadinessIssue[];
}

export async function evaluateReadiness(
  facilityId: string,
  calculationId: string
): Promise<ReadinessResult> {
  const issues: ReadinessIssue[] = [];

  const { data: facility } = await supabase
    .from('facilities')
    .select('*')
    .eq('id', facilityId)
    .single();

  const { data: calcRun } = await supabase
    .from('calculation_runs')
    .select('*')
    .eq('id', calculationId)
    .is('superseded_by', null)
    .single();

  const { data: periods } = await supabase
    .from('generation_periods')
    .select('*')
    .eq('facility_id', facilityId)
    .order('period_start', { ascending: true });

  const { data: activeDataset } = await supabase
    .from('datasets')
    .select('*')
    .eq('is_active', true)
    .single();

  const { data: auditLogs } = await supabase
    .from('audit_logs')
    .select('event_type')
    .eq('resource_id', facilityId);

  const auditEvents = new Set((auditLogs || []).map(l => l.event_type));

  // ── BLOCKING CHECKS ──

  if (!facility?.subregion_code) {
    issues.push({ check: 'no_subregion', status: 'FAIL', severity: 'blocking', message: 'Facility subregion_code is null or empty' });
  }

  if (facility?.subregion_code && activeDataset) {
    const { data: rate } = await supabase
      .from('emission_rates')
      .select('*')
      .eq('dataset_id', activeDataset.id)
      .eq('subregion_code', facility.subregion_code)
      .single();
    if (!rate) {
      issues.push({ check: 'no_emission_factor', status: 'FAIL', severity: 'blocking', message: `No emission rate for subregion ${facility.subregion_code}` });
    }
  }

  if (!calcRun) {
    issues.push({ check: 'no_calculation', status: 'FAIL', severity: 'blocking', message: 'No active (non-superseded) calculation run' });
  }

  if (calcRun && (!calcRun.formula_version || calcRun.formula_version.trim() === '')) {
    issues.push({ check: 'missing_formula_version', status: 'FAIL', severity: 'blocking', message: 'Calculation formula_version is null or empty' });
  }

  if (calcRun && (!calcRun.dataset_version || calcRun.dataset_version.trim() === '')) {
    issues.push({ check: 'missing_dataset_version', status: 'FAIL', severity: 'blocking', message: 'Calculation dataset_version is null or empty' });
  }

  const validPeriods = (periods || []).filter(p => parseFloat(p.generation_mwh) > 0);
  if (validPeriods.length === 0) {
    issues.push({ check: 'no_valid_records', status: 'FAIL', severity: 'blocking', message: 'No generation periods with mwh > 0' });
  }

  const negatives = (periods || []).filter(p => parseFloat(p.generation_mwh) < 0);
  if (negatives.length > 0) {
    issues.push({ check: 'negative_generation', status: 'FAIL', severity: 'blocking', message: `${negatives.length} period(s) with negative generation` });
  }

  if (periods && periods.length > 0) {
    const startDate = new Date(periods[0].period_start);
    const endDate = new Date(periods[periods.length - 1].period_end);
    const monthsCovered = new Set<number>();
    for (const p of periods) {
      const ps = new Date(p.period_start);
      const pe = new Date(p.period_end);
      const current = new Date(ps);
      while (current < pe) {
        monthsCovered.add(current.getMonth());
        current.setMonth(current.getMonth() + 1);
      }
    }
    const totalMonthSpan = (endDate.getFullYear() - startDate.getFullYear()) * 12 + (endDate.getMonth() - startDate.getMonth());
    if (totalMonthSpan >= 11) {
      const missingMonths: number[] = [];
      for (let m = 0; m < 12; m++) {
        if (!monthsCovered.has(m)) missingMonths.push(m + 1);
      }
      if (missingMonths.length > 0) {
        issues.push({ check: 'missing_periods', status: 'FAIL', severity: 'blocking', message: `Missing calendar months: ${missingMonths.join(', ')}` });
      }
    }
  }

  if (periods && periods.length > 1) {
    for (let i = 0; i < periods.length - 1; i++) {
      const currEnd = new Date(periods[i].period_end);
      const nextStart = new Date(periods[i + 1].period_start);
      const gapDays = (nextStart.getTime() - currEnd.getTime()) / (1000 * 60 * 60 * 24);
      if (gapDays > 31) {
        issues.push({ check: 'gap_exceeds_31d', status: 'FAIL', severity: 'blocking', message: `Gap of ${Math.round(gapDays)} days between periods` });
      }
    }
  }

  const requiredEvents = ['facility_created', 'generation_data_uploaded', 'calculation_executed'];
  const missingEvents = requiredEvents.filter(e => !auditEvents.has(e));
  if (missingEvents.length > 0) {
    issues.push({ check: 'missing_audit_events', status: 'FAIL', severity: 'blocking', message: `Missing audit events: ${missingEvents.join(', ')}` });
  }

  // ── ADVISORY CHECKS ──

  if (facility && periods) {
    for (const p of periods) {
      const start = new Date(p.period_start);
      const end = new Date(p.period_end);
      const mwh = parseFloat(p.generation_mwh);
      const hours = hoursInPeriod(start, end);
      const maxMwh = facility.capacity_mw * hours * 1.01;
      if (mwh > maxMwh) {
        const pctOver = (((mwh / (facility.capacity_mw * hours)) - 1) * 100).toFixed(1);
        const month = start.toISOString().slice(0, 7);
        issues.push({ check: 'max_generation_exceeded', status: 'WARN', severity: 'advisory', message: `Period ${month} exceeds theoretical max by ${pctOver}%` });
      }
    }
  }

  if (periods && periods.length > 0) {
    const first = new Date(periods[0].period_start);
    const last = new Date(periods[periods.length - 1].period_end);
    const monthSpan = (last.getFullYear() - first.getFullYear()) * 12 + (last.getMonth() - first.getMonth());
    if (monthSpan < 12) {
      issues.push({ check: 'short_reporting_period', status: 'WARN', severity: 'advisory', message: `Reporting period covers ${monthSpan} months (< 12)` });
    }
  }

  // Add PASS entries
  const allChecks = [
    'no_subregion', 'no_emission_factor', 'no_calculation', 'missing_formula_version',
    'missing_dataset_version', 'no_valid_records', 'negative_generation', 'missing_periods',
    'gap_exceeds_31d', 'missing_audit_events', 'max_generation_exceeded', 'short_reporting_period',
  ];
  const failedChecks = new Set(issues.map(i => i.check));
  for (const check of allChecks) {
    if (!failedChecks.has(check)) {
      const isAdvisory = ['max_generation_exceeded', 'short_reporting_period'].includes(check);
      issues.push({ check, status: 'PASS', severity: isAdvisory ? 'advisory' : 'blocking', message: `${check} — OK` });
    }
  }

  const blockingCount = issues.filter(i => i.severity === 'blocking' && i.status === 'FAIL').length;
  const advisoryCount = issues.filter(i => i.severity === 'advisory' && i.status === 'WARN').length;

  return {
    status: blockingCount > 0 ? 'NOT_READY' : 'READY_FOR_REPORT',
    blocking_count: blockingCount,
    advisory_count: advisoryCount,
    issues,
  };
}
