import { Router, Request, Response } from 'express';
import { supabase } from '../lib/db';

const router = Router();

// GET /subregions/:code
router.get('/:code', async (req: Request, res: Response) => {
  try {
    const { code } = req.params;

    const { data: dataset } = await supabase
      .from('datasets')
      .select('*')
      .eq('is_active', true)
      .single();

    if (!dataset) {
      return res.status(404).json({ error: 'No active dataset found', code: 'NOT_FOUND' });
    }

    const { data: rate } = await supabase
      .from('emission_rates')
      .select('lbs_per_mwh')
      .eq('dataset_id', dataset.id)
      .eq('subregion_code', code.toUpperCase())
      .single();

    if (!rate) {
      return res.status(404).json({ error: `Subregion ${code} not found`, code: 'NOT_FOUND' });
    }

    return res.json({
      subregion_code: code.toUpperCase(),
      lbs_per_mwh: parseFloat(rate.lbs_per_mwh),
      dataset_version: dataset.version,
      dataset_source_sha256: dataset.source_sha256,
    });
  } catch (err: any) {
    console.error('GET /subregions/:code error:', err);
    return res.status(500).json({ error: 'Internal error', code: 'INTERNAL_ERROR' });
  }
});

export default router;
