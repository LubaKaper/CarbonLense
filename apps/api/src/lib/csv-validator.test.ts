import { describe, it, expect } from 'vitest';
import { validateCsv, hoursInPeriod } from './csv-validator';
import { readFileSync } from 'fs';
import { join } from 'path';

describe('hoursInPeriod', () => {
  it('calculates hours between two dates', () => {
    const start = new Date('2024-01-01');
    const end = new Date('2024-02-01');
    expect(hoursInPeriod(start, end)).toBe(744); // 31 days * 24 hours
  });
});

describe('validateCsv', () => {
  const validCsv = `period_start,period_end,generation_mwh
2024-01-01,2024-02-01,25200
2024-02-01,2024-03-01,26800
2024-03-01,2024-04-01,29400`;

  it('passes valid CSV', async () => {
    const result = await validateCsv(validCsv, 200);
    expect(result.valid).toBe(true);
    expect(result.rows).toHaveLength(3);
  });

  it('fails on missing required column', async () => {
    const csv = `period_start,period_end,mwh\n2024-01-01,2024-02-01,100`;
    const result = await validateCsv(csv, 200);
    expect(result.valid).toBe(false);
    expect(result.issues.some(i => i.message.includes('generation_mwh'))).toBe(true);
  });

  it('fails on negative generation', async () => {
    const csv = `period_start,period_end,generation_mwh\n2024-01-01,2024-02-01,-120`;
    const result = await validateCsv(csv, 200);
    expect(result.valid).toBe(false);
    expect(result.issues.some(i => i.message.includes('Negative'))).toBe(true);
  });

  it('fails on overlapping periods', async () => {
    const csv = `period_start,period_end,generation_mwh
2024-01-01,2024-02-15,100
2024-02-01,2024-03-01,100`;
    const result = await validateCsv(csv, 200);
    expect(result.valid).toBe(false);
    expect(result.issues.some(i => i.message.includes('Overlapping'))).toBe(true);
  });

  it('fails on gap > 31 days', async () => {
    const csv = `period_start,period_end,generation_mwh
2024-01-01,2024-02-01,100
2024-04-01,2024-05-01,100`;
    const result = await validateCsv(csv, 200);
    expect(result.valid).toBe(false);
    expect(result.issues.some(i => i.message.includes('Gap'))).toBe(true);
  });

  it('warns on exceeds theoretical max', async () => {
    // 200 MW * 744 hours (Jan) = 148800 MWh max. 148800 * 1.01 = 150288
    const csv = `period_start,period_end,generation_mwh\n2024-01-01,2024-02-01,160000`;
    const result = await validateCsv(csv, 200);
    expect(result.valid).toBe(true); // warnings don't block
    expect(result.issues.some(i => i.severity === 'WARNING' && i.message.includes('max'))).toBe(true);
  });

  it('fails on empty file', async () => {
    const csv = `period_start,period_end,generation_mwh`;
    const result = await validateCsv(csv, 200);
    expect(result.valid).toBe(false);
  });

  it('fails on no valid rows (all zero)', async () => {
    const csv = `period_start,period_end,generation_mwh\n2024-01-01,2024-02-01,0`;
    const result = await validateCsv(csv, 200);
    expect(result.valid).toBe(false);
    expect(result.issues.some(i => i.message.includes('No valid rows'))).toBe(true);
  });

  it('validates Prairie Wolf fixture CSV', async () => {
    const csv = readFileSync(join(__dirname, '../../fixtures/prairie-wolf-2024.csv'), 'utf-8');
    const result = await validateCsv(csv, 200);
    expect(result.valid).toBe(true);
    expect(result.rows).toHaveLength(12);
    const totalMwh = result.rows.reduce((sum, r) => sum + r.generation_mwh, 0);
    expect(totalMwh).toBe(350400);
  });
});
