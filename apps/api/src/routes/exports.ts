import { Router, Request, Response } from 'express';
import { supabase } from '../lib/db';
import { logAudit } from '../lib/audit-logger';
import { buildExportZip } from '../lib/export-packager';
import { downloadFile, uploadFile } from '../lib/storage';

const router = Router();

// POST /exports
router.post('/', async (req: Request, res: Response) => {
  try {
    const { artifact_id } = req.body;
    if (!artifact_id) {
      return res.status(400).json({ error: 'Missing artifact_id', code: 'INVALID_INPUT' });
    }

    // Load artifact
    const { data: artifact } = await supabase
      .from('report_artifacts')
      .select('*')
      .eq('id', artifact_id)
      .single();
    if (!artifact) {
      return res.status(404).json({ error: 'Report artifact not found', code: 'NOT_FOUND' });
    }

    // Load calculation
    const { data: calcRun } = await supabase
      .from('calculation_runs')
      .select('*')
      .eq('id', artifact.calculation_id)
      .single();
    if (!calcRun) {
      return res.status(404).json({ error: 'Calculation not found', code: 'NOT_FOUND' });
    }

    // Load upload for CSV
    const { data: upload } = await supabase
      .from('uploads')
      .select('*')
      .eq('id', calcRun.upload_id)
      .single();

    // Download files
    const pdfBuffer = await downloadFile(artifact.pdf_key);
    const jsonBuffer = await downloadFile(artifact.json_key);
    const csvBuffer = await downloadFile(upload!.storage_key);

    // Load audit logs
    const { data: auditLogs } = await supabase
      .from('audit_logs')
      .select('*')
      .eq('resource_id', calcRun.facility_id)
      .order('created_at', { ascending: true });

    // Build ZIP
    const { zipBuffer, zipSha256 } = await buildExportZip({
      pdfBuffer,
      jsonBuffer,
      csvBuffer,
      auditLogs: auditLogs || [],
    });

    // Upload ZIP
    const zipKey = `exports/${calcRun.facility_id}/${artifact.id}/export.zip`;
    await uploadFile(zipKey, zipBuffer, 'application/zip');

    // Update artifact
    await supabase
      .from('report_artifacts')
      .update({ zip_key: zipKey, zip_sha256: zipSha256 })
      .eq('id', artifact.id);

    await logAudit('export_created', 'report_artifact', artifact.id, {
      facility_id: calcRun.facility_id,
      zip_sha256: zipSha256,
    });

    return res.status(201).json({
      artifact_id: artifact.id,
      zip_sha256: zipSha256,
    });
  } catch (err: any) {
    console.error('POST /exports error:', err);
    return res.status(500).json({ error: 'Internal error', code: 'INTERNAL_ERROR' });
  }
});

export default router;
