import archiver from 'archiver';
import { sha256 } from './storage';
import type { AuditLog } from '@carbonlens/types';

interface ExportFiles {
  pdfBuffer: Buffer;
  jsonBuffer: Buffer;
  csvBuffer: Buffer;
  auditLogs: AuditLog[];
}

export async function buildExportZip(files: ExportFiles): Promise<{ zipBuffer: Buffer; zipSha256: string }> {
  const pdfHash = sha256(files.pdfBuffer);
  const jsonHash = sha256(files.jsonBuffer);
  const csvHash = sha256(files.csvBuffer);

  const auditTrailBuffer = Buffer.from(JSON.stringify(files.auditLogs, null, 2));
  const auditHash = sha256(auditTrailBuffer);

  const manifestLines = [
    'SHA-256 Manifest — CarbonLens Export',
    `Generated: ${new Date().toISOString()}`,
    '',
    `${pdfHash}  monitoring_report.pdf`,
    `${jsonHash}  monitoring_report.json`,
    `${csvHash}  generation_data.csv`,
    `${auditHash}  audit_trail.json`,
    '',
    'Verification (Linux/Mac): sha256sum -c manifest.txt',
    'Verification (Windows):   CertUtil -hashfile <file> SHA256',
  ];
  const manifestBuffer = Buffer.from(manifestLines.join('\n'));

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const archive = archiver('zip', { zlib: { level: 9 } });

    archive.on('data', (chunk: Buffer) => chunks.push(chunk));
    archive.on('end', () => {
      const zipBuffer = Buffer.concat(chunks);
      resolve({ zipBuffer, zipSha256: sha256(zipBuffer) });
    });
    archive.on('error', reject);

    archive.append(files.pdfBuffer, { name: 'monitoring_report.pdf' });
    archive.append(files.jsonBuffer, { name: 'monitoring_report.json' });
    archive.append(files.csvBuffer, { name: 'generation_data.csv' });
    archive.append(auditTrailBuffer, { name: 'audit_trail.json' });
    archive.append(manifestBuffer, { name: 'manifest.txt' });

    archive.finalize();
  });
}
