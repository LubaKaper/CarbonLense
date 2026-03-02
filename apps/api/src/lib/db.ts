import { createClient } from '@supabase/supabase-js';
import { mockSupabase } from './mock-db';

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || '';

const USE_MOCK = !supabaseUrl || !supabaseKey;

if (USE_MOCK) {
  console.log('⚡ Running in LOCAL MOCK MODE (no Supabase credentials configured)');
}

export const supabase: any = USE_MOCK
  ? mockSupabase
  : createClient(supabaseUrl, supabaseKey);

export const isMockMode = USE_MOCK;
