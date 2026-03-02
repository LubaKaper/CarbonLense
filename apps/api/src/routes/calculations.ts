import { Router, Request, Response } from 'express';
import { supabase } from '../lib/db';
import { logAudit } from '../lib/audit-logger';
import { calculateDisplacement } from '../lib/calculation-engine';

const router = Router();

// POST /calculations
router.post('/', async (req: Request, res: Response) => {
  try {
    const { facility_id, upload_id, adjustment_factor = 1.0 } = req.body;
    if (!facility_id || !upload_id) {
      return res.status(400).json({ error: 'Missing facility_id or upload_id', code: 'INVALID_INPUT' });
    }

    // Load facility
    const { data: facility } = await supabase
      .from('facilities')
      .select('*')
      .eq('id', facility_id)
      .single();
    if (!facility) {
      return res.status(404).json({ error: 'Facility not found', code: 'NOT_FOUND' });
    }

    // Load active dataset
    const { data: dataset } = await supabase
      .from('datasets')
      .select('*')
      .eq('is_active', true)
      .single();
    if (!dataset) {
      return res.status(400).json({ error: 'No active dataset', code: 'INVALID_INPUT' });
    }

    // Load emission rate
    const { data: rate } = await supabase
      .from('emission_rates')
      .select('*')
      .eq('dataset_id', dataset.id)
      .eq('subregion_code', facility.subregion_code)
      .single();
    if (!rate) {
      return res.status(400).json({ error: `No emission rate for subregion ${facility.subregion_code}`, code: 'INVALID_INPUT' });
    }

    // Sum generation periods for this upload
    const { data: periods } = await supabase
      .from('generation_periods')
      .select('generation_mwh')
      .eq('upload_id', upload_id);
    if (!periods || periods.length === 0) {
      return res.status(400).json({ error: 'No generation periods for upload', code: 'INVALID_INPUT' });
    }

    const totalMwh = periods.reduce((sum, p) => sum + parseFloat(p.generation_mwh), 0);
    const lbsPerMwh = parseFloat(rate.lbs_per_mwh);

    // Run calculation engine (pure function)
    const result = calculateDisplacement(totalMwh, lbsPerMwh, adjustment_factor);

    // Supersede previous calculation runs for this facility
    const { data: prevRuns } = await supabase
      .from('calculation_runs')
      .select('id')
      .eq('facility_id', facility_id)
      .is('superseded_by', null);

    const inputsSnapshot = {
      facility_id,
      upload_id,
      total_mwh: totalMwh,
      lbs_per_mwh: lbsPerMwh,
      adjustment_factor,
      dataset_version: dataset.version,
    };

    // Insert new calculation run
    const { data: calcRun, error: calcErr } = await supabase
      .from('calculation_runs')
      .insert({
        facility_id,
        upload_id,
        dataset_id: dataset.id,
        emission_rate_id: rate.id,
        total_mwh: totalMwh,
        lbs_per_mwh: lbsPerMwh,
        dataset_version: dataset.version,
        adjustment_factor,
        raw_mt: result.rawMt,
        adjusted_mt: result.adjustedMt,
        formula_version: result.formulaVersion,
        inputs_snapshot: inputsSnapshot,
      })
      .select()
      .single();
    if (calcErr) throw calcErr;

    // Supersede previous runs
    if (prevRuns && prevRuns.length > 0) {
      for (const prev of prevRuns) {
        await supabase
          .from('calculation_runs')
          .update({ superseded_by: calcRun.id })
          .eq('id', prev.id);
      }
    }

    await logAudit('calculation_executed', 'calculation', facility_id, {
      calculation_id: calcRun.id,
      total_mwh: totalMwh,
      raw_mt: result.rawMt,
      adjusted_mt: result.adjustedMt,
    });

    return res.status(201).json({
      id: calcRun.id,
      total_mwh: totalMwh,
      lbs_per_mwh: lbsPerMwh,
      raw_mt: result.rawMt,
      adjusted_mt: result.adjustedMt,
      formula_version: result.formulaVersion,
      dataset_version: dataset.version,
    });
  } catch (err: any) {
    console.error('POST /calculations error:', err);
    return res.status(500).json({ error: 'Internal error', code: 'INTERNAL_ERROR' });
  }
});

export default router;
