import express from 'express';
import cors from 'cors';
import facilitiesRouter from './routes/facilities';
import subregionsRouter from './routes/subregions';
import uploadsRouter from './routes/uploads';
import calculationsRouter from './routes/calculations';
import readinessRouter from './routes/readiness';
import reportsRouter from './routes/reports';
import exportsRouter from './routes/exports';
import artifactsRouter from './routes/artifacts';
import { supabase, isMockMode } from './lib/db';
import { setStorageFile, getStorageFile } from './lib/mock-db';
import { readFileSync } from 'fs';
import { join } from 'path';
import { createHash } from 'crypto';

const app = express();

// Middleware
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? [process.env.CORS_ORIGIN || 'https://carbonlens.vercel.app']
    : ['http://localhost:3000', 'http://localhost:3003'],
  methods: ['GET', 'POST', 'PUT', 'OPTIONS'],
}));
app.use(express.json());
app.use(express.raw({ type: 'text/csv', limit: '50mb' }));

// Health check
app.get('/health', async (_req, res) => {
  try {
    const { error } = await supabase.from('datasets').select('id').limit(1);
    if (error) throw error;
    res.json({ status: 'ok', db: isMockMode ? 'mock' : 'connected' });
  } catch {
    res.status(500).json({ status: 'error', db: 'disconnected' });
  }
});

// Mock storage routes (for local dev without Supabase Storage)
if (isMockMode) {
  // Handle PUT uploads to mock storage
  app.put('/_storage/upload/:key', express.raw({ type: '*/*', limit: '50mb' }), (req, res) => {
    const key = decodeURIComponent(req.params.key);
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body);
    setStorageFile('carbonlens-artifacts', key, buf);
    res.json({ Key: key });
  });

  // Handle GET downloads from mock storage
  app.get('/_storage/download/:key', (req, res) => {
    const key = decodeURIComponent(req.params.key);
    const buf = getStorageFile('carbonlens-artifacts', key);
    if (!buf) return res.status(404).json({ error: 'Not found' });
    res.setHeader('Content-Type', 'application/octet-stream');
    res.send(buf);
  });
}

// Routes
app.use('/v1/facilities', facilitiesRouter);
app.use('/v1/subregions', subregionsRouter);
app.use('/v1/uploads', uploadsRouter);
app.use('/v1/calculations', calculationsRouter);
app.use('/v1/readiness-checks', readinessRouter);
app.use('/v1/reports', reportsRouter);
app.use('/v1/exports', exportsRouter);
app.use('/v1/artifacts', artifactsRouter);

// Auto-seed eGRID data in mock mode
if (isMockMode) {
  (async () => {
    try {
      const jsonPath = join(__dirname, '..', 'data', 'egrid_2023_rev2.json');
      const fileBuffer = readFileSync(jsonPath);
      const sourceSha256 = createHash('sha256').update(fileBuffer).digest('hex');
      const data = JSON.parse(fileBuffer.toString('utf-8'));

      // Insert dataset
      const { data: dataset } = await supabase.from('datasets').insert({
        version: data.version,
        source_sha256: sourceSha256,
        published_date: data.published_date,
        is_active: true,
      }).select().single();

      // Insert emission rates
      const rates = data.subregions.map((sub: any) => ({
        dataset_id: dataset.id,
        subregion_code: sub.code,
        lbs_per_mwh: sub.lbs_per_mwh,
      }));
      await supabase.from('emission_rates').insert(rates);

      console.log(`✅ Auto-seeded ${data.subregions.length} eGRID subregions (${data.version})`);
    } catch (err) {
      console.error('Auto-seed failed:', err);
    }
  })();
}

export default app;
