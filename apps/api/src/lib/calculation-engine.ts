const UNIT_CONV = 2204.62; // lbs per metric ton
const FORMULA_VER = 'v1.0.0';

export function calculateDisplacement(
  totalMwh: number,
  lbsPerMwh: number,
  adjustmentFactor: number = 1.0
): { rawMt: number; adjustedMt: number; formulaVersion: string } {
  const rawMt = Math.round(((totalMwh * lbsPerMwh) / UNIT_CONV) * 100) / 100;
  const adjustedMt = Math.round(rawMt * adjustmentFactor * 100) / 100;
  return { rawMt, adjustedMt, formulaVersion: FORMULA_VER };
}
