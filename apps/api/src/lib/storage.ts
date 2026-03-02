import { supabase } from './db';
import { createHash } from 'crypto';

const BUCKET = 'carbonlens-artifacts';

export function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

export async function getSignedUploadUrl(key: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUploadUrl(key);
  if (error) throw new Error(`Storage upload URL error: ${error.message}`);
  return data.signedUrl;
}

export async function getSignedDownloadUrl(key: string, expiresIn = 900): Promise<string> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(key, expiresIn);
  if (error) throw new Error(`Storage download URL error: ${error.message}`);
  return data.signedUrl;
}

export async function uploadFile(key: string, buffer: Buffer, contentType: string): Promise<void> {
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(key, buffer, { contentType, upsert: true });
  if (error) throw new Error(`Storage upload error: ${error.message}`);
}

export async function downloadFile(key: string): Promise<Buffer> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .download(key);
  if (error) throw new Error(`Storage download error: ${error.message}`);
  return Buffer.from(await data.arrayBuffer());
}
