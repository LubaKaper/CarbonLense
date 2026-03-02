import { Router, Request, Response } from 'express';
import { supabase } from '../lib/db';
import { logAudit } from '../lib/audit-logger';

const router = Router();

// POST /facilities
router.post('/', async (req: Request, res: Response) => {
  try {
    const { name, capacity_mw, subregion_code, cod } = req.body;

    if (!name || !capacity_mw || !subregion_code) {
      return res.status(400).json({ error: 'Missing required fields: name, capacity_mw, subregion_code', code: 'INVALID_INPUT' });
    }
    if (capacity_mw <= 0) {
      return res.status(400).json({ error: 'capacity_mw must be > 0', code: 'INVALID_INPUT' });
    }

    // Insert facility
    const { data: facility, error: facError } = await supabase
      .from('facilities')
      .insert({ name, capacity_mw, subregion_code, cod: cod || null })
      .select()
      .single();
    if (facError) throw facError;

    // Look up emission factor from active dataset
    const { data: dataset } = await supabase
      .from('datasets')
      .select('*')
      .eq('is_active', true)
      .single();

    let emission_factor = null;
    if (dataset) {
      const { data: rate } = await supabase
        .from('emission_rates')
        .select('lbs_per_mwh')
        .eq('dataset_id', dataset.id)
        .eq('subregion_code', subregion_code)
        .single();
      if (rate) {
        emission_factor = {
          lbs_per_mwh: parseFloat(rate.lbs_per_mwh),
          dataset_version: dataset.version,
        };
      }
    }

    await logAudit('facility_created', 'facility', facility.id, { name, capacity_mw, subregion_code });

    return res.status(201).json({ ...facility, emission_factor });
  } catch (err: any) {
    console.error('POST /facilities error:', err);
    return res.status(500).json({ error: 'Internal error', code: 'INTERNAL_ERROR' });
  }
});

// GET /facilities/:id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { data: facility, error } = await supabase
      .from('facilities')
      .select('*')
      .eq('id', id)
      .single();
    if (error || !facility) {
      return res.status(404).json({ error: 'Facility not found', code: 'NOT_FOUND' });
    }

    // Load emission factor
    const { data: dataset } = await supabase
      .from('datasets')
      .select('*')
      .eq('is_active', true)
      .single();

    let emission_factor = null;
    if (dataset) {
      const { data: rate } = await supabase
        .from('emission_rates')
        .select('lbs_per_mwh')
        .eq('dataset_id', dataset.id)
        .eq('subregion_code', facility.subregion_code)
        .single();
      if (rate) {
        emission_factor = {
          lbs_per_mwh: parseFloat(rate.lbs_per_mwh),
          dataset_version: dataset.version,
        };
      }
    }

    return res.json({ ...facility, emission_factor });
  } catch (err: any) {
    console.error('GET /facilities/:id error:', err);
    return res.status(500).json({ error: 'Internal error', code: 'INTERNAL_ERROR' });
  }
});

export default router;
