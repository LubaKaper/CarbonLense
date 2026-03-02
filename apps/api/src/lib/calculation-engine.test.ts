import { describe, it, expect } from 'vitest';
import { calculateDisplacement } from './calculation-engine';

describe('calculateDisplacement', () => {
  it('Prairie Wolf golden case: 350400 MWh × 911 lbs/MWh', () => {
    // 350400 * 911 / 2204.62 = 144793.388... → rounded to 144793.39
    const result = calculateDisplacement(350400, 911, 1.0);
    expect(result.rawMt).toBe(144793.39);
    expect(result.adjustedMt).toBe(144793.39);
    expect(result.formulaVersion).toBe('v1.0.0');
  });

  it('applies adjustment factor 0.9', () => {
    const result = calculateDisplacement(350400, 911, 0.9);
    expect(result.rawMt).toBe(144793.39);
    // 144793.39 * 0.9 = 130314.051 → 130314.05
    expect(result.adjustedMt).toBe(130314.05);
  });

  it('handles zero MWh', () => {
    const result = calculateDisplacement(0, 911, 1.0);
    expect(result.rawMt).toBe(0);
    expect(result.adjustedMt).toBe(0);
  });

  it('returns formula version v1.0.0', () => {
    const result = calculateDisplacement(1000, 500, 1.0);
    expect(result.formulaVersion).toBe('v1.0.0');
  });

  it('floating-point precision: rounds to 2 decimal places', () => {
    const result = calculateDisplacement(100, 100, 1.0);
    // 100 * 100 / 2204.62 = 4.536...
    expect(result.rawMt).toBe(4.54);
  });
});
