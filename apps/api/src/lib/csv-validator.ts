import { parse } from 'csv-parse/sync';
import type { CsvValidationIssue } from '@carbonlens/types';

export interface ParsedRow {
  period_start: string;
  period_end: string;
  generation_mwh: number;
}

export function hoursInPeriod(start: Date, end: Date): number {
  return (end.getTime() - start.getTime()) / (1000 * 60 * 60);
}

export async function validateCsv(
  csvContent: string,
  capacityMw: number
): Promise<{ valid: boolean; issues: CsvValidationIssue[]; rows: ParsedRow[] }> {
  const issues: CsvValidationIssue[] = [];
  let rows: ParsedRow[] = [];

  let records: Record<string, string>[];
  try {
    records = parse(csvContent, { columns: true, skip_empty_lines: true, trim: true });
  } catch {
    issues.push({ message: 'Failed to parse CSV file', severity: 'BLOCKING' });
    return { valid: false, issues, rows };
  }

  if (records.length === 0) {
    issues.push({ message: 'File contains zero data rows', severity: 'BLOCKING' });
    return { valid: false, issues, rows };
  }

  const headers = Object.keys(records[0]);
  for (const col of ['period_start', 'period_end', 'generation_mwh']) {
    if (!headers.includes(col)) {
      issues.push({ field: col, message: `Required column missing: ${col}`, severity: 'BLOCKING' });
    }
  }
  if (issues.length > 0) return { valid: false, issues, rows };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const rowNum = i + 2;

    const startStr = rec.period_start;
    const endStr = rec.period_end;
    const startDate = new Date(startStr);
    const endDate = new Date(endStr);

    if (isNaN(startDate.getTime())) {
      issues.push({ row: rowNum, field: 'period_start', message: `Invalid date: ${startStr}`, severity: 'BLOCKING' });
      continue;
    }
    if (isNaN(endDate.getTime())) {
      issues.push({ row: rowNum, field: 'period_end', message: `Invalid date: ${endStr}`, severity: 'BLOCKING' });
      continue;
    }

    if (endDate <= startDate) {
      issues.push({ row: rowNum, message: 'period_end must be after period_start', severity: 'BLOCKING' });
    }

    const mwh = parseFloat(rec.generation_mwh);
    if (isNaN(mwh)) {
      issues.push({ row: rowNum, field: 'generation_mwh', message: `Invalid number: ${rec.generation_mwh}`, severity: 'BLOCKING' });
      continue;
    }
    if (mwh < 0) {
      issues.push({ row: rowNum, field: 'generation_mwh', message: `Negative value: ${mwh}`, severity: 'BLOCKING' });
    }

    if (startDate > today) {
      issues.push({ row: rowNum, field: 'period_start', message: `Future date: ${startStr}`, severity: 'BLOCKING' });
    }

    if (endDate > startDate && mwh >= 0) {
      const hours = hoursInPeriod(startDate, endDate);
      const maxMwh = capacityMw * hours * 1.01;
      if (mwh > maxMwh) {
        const pctOver = (((mwh / (capacityMw * hours)) - 1) * 100).toFixed(1);
        issues.push({ row: rowNum, field: 'generation_mwh', message: `Exceeds theoretical max by ${pctOver}%`, severity: 'WARNING' });
      }
    }

    rows.push({ period_start: startStr, period_end: endStr, generation_mwh: mwh });
  }

  const sortedRows = [...rows].sort((a, b) => new Date(a.period_start).getTime() - new Date(b.period_start).getTime());

  for (let i = 0; i < sortedRows.length - 1; i++) {
    const currEnd = new Date(sortedRows[i].period_end);
    const nextStart = new Date(sortedRows[i + 1].period_start);
    if (currEnd > nextStart) {
      issues.push({
        message: `Overlapping periods: row ending ${sortedRows[i].period_end} overlaps with row starting ${sortedRows[i + 1].period_start}`,
        severity: 'BLOCKING',
      });
    }
  }

  for (let i = 0; i < sortedRows.length - 1; i++) {
    const currEnd = new Date(sortedRows[i].period_end);
    const nextStart = new Date(sortedRows[i + 1].period_start);
    const gapDays = (nextStart.getTime() - currEnd.getTime()) / (1000 * 60 * 60 * 24);
    if (gapDays > 31) {
      issues.push({
        message: `Gap of ${Math.round(gapDays)} days between ${sortedRows[i].period_end} and ${sortedRows[i + 1].period_start}`,
        severity: 'BLOCKING',
      });
    }
  }

  const hasValidRows = rows.some(r => r.generation_mwh > 0);
  if (!hasValidRows) {
    issues.push({ message: 'No valid rows with generation_mwh > 0', severity: 'BLOCKING' });
  }

  const hasBlocking = issues.some(i => i.severity === 'BLOCKING');
  return { valid: !hasBlocking, issues, rows };
}
