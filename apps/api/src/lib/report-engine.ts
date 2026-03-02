import { readFileSync } from 'fs';
import { join } from 'path';
import Handlebars from 'handlebars';
import { sha256 } from './storage';
import type { MonitoringReport } from '@carbonlens/types';

const TEMPLATES_DIR = join(__dirname, '..', 'templates');

// Register Handlebars helpers
Handlebars.registerHelper('eq', function (a: unknown, b: unknown) {
  return a === b;
});

export async function renderReport(
  templateVersion: string,
  reportData: MonitoringReport
): Promise<{ pdfBuffer: Buffer; pdfSha256: string; jsonBuffer: Buffer; jsonSha256: string }> {
  const templatePath = join(TEMPLATES_DIR, templateVersion, 'report.hbs');
  const templateSource = readFileSync(templatePath, 'utf-8');
  const template = Handlebars.compile(templateSource);
  const html = template(reportData);

  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle' });
  const pdfBuffer = Buffer.from(await page.pdf({ format: 'A4', printBackground: true }));
  await browser.close();

  const pdfSha256 = sha256(pdfBuffer);

  const jsonBuffer = Buffer.from(JSON.stringify(reportData, null, 2));
  const jsonSha256 = sha256(jsonBuffer);

  return { pdfBuffer, pdfSha256, jsonBuffer, jsonSha256 };
}
