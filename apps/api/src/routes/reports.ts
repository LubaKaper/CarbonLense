import { Router, Request, Response } from 'express';
import { supabase } from '../lib/db';
import { logAudit } from '../lib/audit-logger';
import { renderReport } from '../lib/report-engine';
import { uploadFile, sha256 } from '../lib/storage';
import type { MonitoringReport } from '@carbonlens/types';

const router = Router();

// POST /reports
router.post('/', async (req: Request, res: Response) => {
  try {
    const { calculation_id, readiness_id } = req.body;
    if (!calculation_id || !readiness_id) {
      return res.status(400).json({ error: 'Missing calculation_id or readiness_id', code: 'INVALID_INPUT' });
    }

    // Check readiness status
    const { data: readinessCheck } = await supabase
      .from('readiness_checks')
      .select('*')
      .eq('id', readiness_id)
      .single();
    if (!readinessCheck) {
      return res.status(404).json({ error: 'Readiness check not found', code: 'NOT_FOUND' });
    }
    if (readinessCheck.status !== 'READY_FOR_REPORT') {
      return res.status(422).json({ error: 'Readiness check status is NOT_READY', code: 'NOT_READY' });
    }

    // Load calculation run
    const { data: calcRun } = await supabase
      .from('calculation_runs')
      .select('*')
      .eq('id', calculation_id)
      .single();
    if (!calcRun) {
      return res.status(404).json({ error: 'Calculation not found', code: 'NOT_FOUND' });
    }

    // Load facility
    const { data: facility } = await supabase
      .from('facilities')
      .select('*')
      .eq('id', calcRun.facility_id)
      .single();

    // Load upload
    const { data: upload } = await supabase
      .from('uploads')
      .select('*')
      .eq('id', calcRun.upload_id)
      .single();

    // Load dataset
    const { data: dataset } = await supabase
      .from('datasets')
      .select('*')
      .eq('id', calcRun.dataset_id)
      .single();

    // Load generation periods
    const { data: periods } = await supabase
      .from('generation_periods')
      .select('*')
      .eq('facility_id', calcRun.facility_id)
      .order('period_start', { ascending: true });

    // Load audit logs
    const { data: auditLogs } = await supabase
      .from('audit_logs')
      .select('event_type, created_at')
      .eq('resource_id', calcRun.facility_id)
      .order('created_at', { ascending: true });

    const totalMwh = parseFloat(calcRun.total_mwh);
    const adjustedMt = parseFloat(calcRun.adjusted_mt);

    const reportData: MonitoringReport = {
      meta: {
        template_version: 'cdm-ams-id/v1.0.0',
        generated_at: new Date().toISOString(),
        formula_version: calcRun.formula_version,
        dataset_version: calcRun.dataset_version,
        dataset_source_sha256: dataset?.source_sha256 || '',
        upload_sha256: upload?.file_sha256 || '',
      },
      facility: {
        id: facility!.id,
        name: facility!.name,
        capacity_mw: parseFloat(facility!.capacity_mw),
        subregion_code: facility!.subregion_code,
      },
      monitoring: {
        period_start: periods?.[0]?.period_start || '',
        period_end: periods?.[periods.length - 1]?.period_end || '',
        total_mwh: totalMwh,
        record_count: periods?.length || 0,
      },
      emission: {
        lbs_per_mwh: parseFloat(calcRun.lbs_per_mwh),
        subregion_code: facility!.subregion_code,
        dataset_version: calcRun.dataset_version,
      },
      calculation: {
        raw_mt: parseFloat(calcRun.raw_mt),
        adjustment_factor: parseFloat(calcRun.adjustment_factor),
        adjusted_mt: adjustedMt,
        formula_version: calcRun.formula_version,
      },
      readiness: {
        status: readinessCheck.status,
        blocking_count: readinessCheck.blocking_count,
        advisory_count: readinessCheck.advisory_count,
        checks: readinessCheck.issues,
      },
      revenue: [
        {
          price_per_mt: 7,
          platform_fee_pct: 15,
          gross_revenue: Math.round(adjustedMt * 7 * 100) / 100,
          net_revenue: Math.round(adjustedMt * 7 * 0.85 * 100) / 100,
        },
        {
          price_per_mt: 20,
          platform_fee_pct: 15,
          gross_revenue: Math.round(adjustedMt * 20 * 100) / 100,
          net_revenue: Math.round(adjustedMt * 20 * 0.85 * 100) / 100,
        },
      ],
      audit: (auditLogs || []).map(l => ({
        event_type: l.event_type,
        created_at: l.created_at,
      })),
    };

    const { pdfBuffer, pdfSha256, jsonBuffer, jsonSha256 } = await renderReport(
      'cdm-ams-id/v1.0.0',
      reportData
    );

    // Upload to storage
    const pdfKey = `reports/${calcRun.facility_id}/${calcRun.id}/monitoring_report.pdf`;
    const jsonKey = `reports/${calcRun.facility_id}/${calcRun.id}/monitoring_report.json`;
    await uploadFile(pdfKey, pdfBuffer, 'application/pdf');
    await uploadFile(jsonKey, jsonBuffer, 'application/json');

    // Insert report artifact
    const { data: artifact, error } = await supabase
      .from('report_artifacts')
      .insert({
        calculation_id,
        readiness_id,
        template_version: 'cdm-ams-id/v1.0.0',
        pdf_key: pdfKey,
        pdf_sha256: pdfSha256,
        json_key: jsonKey,
        json_sha256: jsonSha256,
      })
      .select()
      .single();
    if (error) throw error;

    await logAudit('report_generated', 'report_artifact', artifact.id, {
      facility_id: calcRun.facility_id,
      pdf_sha256: pdfSha256,
    });

    return res.status(201).json(artifact);
  } catch (err: any) {
    console.error('POST /reports error:', err);
    return res.status(500).json({ error: 'Internal error', code: 'INTERNAL_ERROR' });
  }
});

export default router;
