import { Router, Request, Response } from 'express';
import { supabase } from '../lib/db';
import { logAudit } from '../lib/audit-logger';
import { evaluateReadiness } from '../lib/readiness-engine';

const router = Router();

// POST /readiness-checks
router.post('/', async (req: Request, res: Response) => {
  try {
    const { calculation_id } = req.body;
    if (!calculation_id) {
      return res.status(400).json({ error: 'Missing calculation_id', code: 'INVALID_INPUT' });
    }

    // Load calculation run to get facility_id
    const { data: calcRun } = await supabase
      .from('calculation_runs')
      .select('*')
      .eq('id', calculation_id)
      .single();
    if (!calcRun) {
      return res.status(404).json({ error: 'Calculation not found', code: 'NOT_FOUND' });
    }

    const result = await evaluateReadiness(calcRun.facility_id, calculation_id);

    // Persist readiness check
    const { data: check, error } = await supabase
      .from('readiness_checks')
      .insert({
        facility_id: calcRun.facility_id,
        calculation_id,
        status: result.status,
        blocking_count: result.blocking_count,
        advisory_count: result.advisory_count,
        issues: result.issues,
      })
      .select()
      .single();
    if (error) throw error;

    await logAudit('readiness_checked', 'readiness_check', check.id, {
      facility_id: calcRun.facility_id,
      status: result.status,
    });

    return res.json({
      id: check.id,
      status: result.status,
      blocking_count: result.blocking_count,
      advisory_count: result.advisory_count,
      checks: result.issues,
    });
  } catch (err: any) {
    console.error('POST /readiness-checks error:', err);
    return res.status(500).json({ error: 'Internal error', code: 'INTERNAL_ERROR' });
  }
});

export default router;
