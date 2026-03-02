import { readFileSync } from 'fs';
import { join } from 'path';
import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: join(__dirname, '../../.env') });

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || '';
const supabase = createClient(supabaseUrl, supabaseKey);

async function migrate() {
  const schemaPath = join(__dirname, '../../schema.sql');
  const sql = readFileSync(schemaPath, 'utf-8');

  console.log('Applying schema.sql...');
  const { error } = await supabase.rpc('exec_sql', { sql_string: sql });

  if (error) {
    console.log('Note: rpc exec_sql not available. Apply schema.sql manually via Supabase SQL Editor or psql.');
    console.log(`  psql $DATABASE_URL -f ${schemaPath}`);
  } else {
    console.log('Schema applied successfully.');
  }
}

migrate().catch(console.error);
