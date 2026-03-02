import { Router, Request, Response } from 'express';
import { supabase } from '../lib/db';
import { logAudit } from '../lib/audit-logger';
import { validateCsv } from '../lib/csv-validator';
import { sha256, getSignedUploadUrl, downloadFile } from '../lib/storage';

const router = Router();

// POST /uploads - returns signed upload URL
router.post('/', async (req: Request, res: Response) => {
  try {
    const { facility_id, filename } = req.body;
    if (!facility_id || !filename) {
      return res.status(400).json({ error: 'Missing facility_id or filename', code: 'INVALID_INPUT' });
    }

    // Check facility exists
    const { data: facility } = await supabase
      .from('facilities')
      .select('id')
      .eq('id', facility_id)
      .single();
    if (!facility) {
      return res.status(404).json({ error: 'Facility not found', code: 'NOT_FOUND' });
    }

    const storageKey = `uploads/${facility_id}/${Date.now()}_${filename}`;

    // Create upload record (uncommitted)
    const { data: upload, error: uploadErr } = await supabase
      .from('uploads')
      .insert({
        facility_id,
        original_name: filename,
        file_sha256: '0'.repeat(64), // placeholder until validate-commit
        storage_key: storageKey,
        byte_size: 0,
        committed: false,
      })
      .select()
      .single();
    if (uploadErr) throw uploadErr;

    const signedUrl = await getSignedUploadUrl(storageKey);

    return res.status(201).json({
      upload_id: upload.id,
      storage_key: storageKey,
      signed_url: signedUrl,
    });
  } catch (err: any) {
    console.error('POST /uploads error:', err);
    return res.status(500).json({ error: 'Internal error', code: 'INTERNAL_ERROR' });
  }
});

// POST /uploads/:id/validate-commit
router.post('/:id/validate-commit', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Load upload
    const { data: upload } = await supabase
      .from('uploads')
      .select('*')
      .eq('id', id)
      .single();
    if (!upload) {
      return res.status(404).json({ error: 'Upload not found', code: 'NOT_FOUND' });
    }
    if (upload.committed) {
      return res.status(409).json({ error: 'Upload already committed', code: 'ALREADY_COMMITTED' });
    }

    // Load facility for capacity
    const { data: facility } = await supabase
      .from('facilities')
      .select('*')
      .eq('id', upload.facility_id)
      .single();
    if (!facility) {
      return res.status(404).json({ error: 'Facility not found', code: 'NOT_FOUND' });
    }

    // Download file from storage
    const fileBuffer = await downloadFile(upload.storage_key);
    const csvContent = fileBuffer.toString('utf-8');
    const fileSha256 = sha256(fileBuffer);

    // Validate CSV
    const result = await validateCsv(csvContent, parseFloat(facility.capacity_mw));

    if (!result.valid) {
      return res.status(422).json({
        error: 'Validation failed',
        code: 'VALIDATION_FAILED',
        issues: result.issues.filter(i => i.severity === 'BLOCKING'),
      });
    }

    // Insert generation_periods
    const periods = result.rows.map(r => ({
      upload_id: upload.id,
      facility_id: upload.facility_id,
      period_start: r.period_start,
      period_end: r.period_end,
      generation_mwh: r.generation_mwh,
    }));

    const { error: periodErr } = await supabase
      .from('generation_periods')
      .insert(periods);
    if (periodErr) throw periodErr;

    // Update upload record
    const { error: updateErr } = await supabase
      .from('uploads')
      .update({
        committed: true,
        file_sha256: fileSha256,
        byte_size: fileBuffer.length,
      })
      .eq('id', id);
    if (updateErr) throw updateErr;

    await logAudit('generation_data_uploaded', 'upload', upload.facility_id, {
      upload_id: id,
      file_sha256: fileSha256,
      record_count: result.rows.length,
    });

    // Compute summary
    const totalMwh = result.rows.reduce((sum, r) => sum + r.generation_mwh, 0);
    const sorted = [...result.rows].sort((a, b) => a.period_start.localeCompare(b.period_start));

    return res.json({
      upload_id: id,
      file_sha256: fileSha256,
      warnings: result.issues.filter(i => i.severity === 'WARNING'),
      summary: {
        record_count: result.rows.length,
        total_mwh: totalMwh,
        period_start: sorted[0].period_start,
        period_end: sorted[sorted.length - 1].period_end,
      },
    });
  } catch (err: any) {
    console.error('POST /uploads/:id/validate-commit error:', err);
    return res.status(500).json({ error: 'Internal error', code: 'INTERNAL_ERROR' });
  }
});

export default router;
