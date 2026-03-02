import { readFileSync } from 'fs';
import { join } from 'path';
import { createHash } from 'crypto';
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: join(__dirname, '../../.env') });

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

async function seedEgrid() {
  const jsonPath = process.env.EGRID_JSON_PATH || join(__dirname, '../../data/egrid_2023_rev2.json');
  console.log(`Reading eGRID data from: ${jsonPath}`);

  const fileBuffer = readFileSync(jsonPath);
  const sourceSha256 = createHash('sha256').update(fileBuffer).digest('hex');
  console.log(`Source SHA-256: ${sourceSha256}`);

  const data = JSON.parse(fileBuffer.toString('utf-8'));

  // Deactivate all existing datasets
  await supabase.from('datasets').update({ is_active: false }).neq('id', '00000000-0000-0000-0000-000000000000');

  // Insert dataset
  const { data: dataset, error: dsError } = await supabase
    .from('datasets')
    .upsert(
      {
        version: data.version,
        source_sha256: sourceSha256,
        published_date: data.published_date,
        is_active: true,
      },
      { onConflict: 'version' }
    )
    .select()
    .single();

  if (dsError) {
    console.error('Failed to insert dataset:', dsError);
    process.exit(1);
  }
  console.log(`Dataset inserted: ${dataset.id} (${dataset.version})`);

  // Delete existing emission rates for this dataset (for idempotent re-runs)
  await supabase.from('emission_rates').delete().eq('dataset_id', dataset.id);

  // Insert emission rates
  const rates = data.subregions.map((sub: { code: string; lbs_per_mwh: number }) => ({
    dataset_id: dataset.id,
    subregion_code: sub.code,
    lbs_per_mwh: sub.lbs_per_mwh,
  }));

  const { error: rateError } = await supabase.from('emission_rates').insert(rates);
  if (rateError) {
    console.error('Failed to insert emission rates:', rateError);
    process.exit(1);
  }

  console.log(`Inserted ${rates.length} emission rate rows`);

  // Verify
  const { count } = await supabase
    .from('emission_rates')
    .select('*', { count: 'exact', head: true })
    .eq('dataset_id', dataset.id);

  console.log(`Verification: ${count} emission_rate rows for dataset ${dataset.version}`);
  console.log('Seed complete.');
}

seedEgrid().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
