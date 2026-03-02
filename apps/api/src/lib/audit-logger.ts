import { supabase } from './db';
import type { AuditEventType } from '@carbonlens/types';

export async function logAudit(
  eventType: AuditEventType,
  resourceType: string,
  resourceId: string,
  payload: Record<string, unknown> = {}
): Promise<void> {
  const { error } = await supabase.from('audit_logs').insert({
    event_type: eventType,
    resource_type: resourceType,
    resource_id: resourceId,
    payload,
  });
  if (error) {
    console.error('Audit log failed:', error);
    throw new Error(`Audit log insert failed: ${error.message}`);
  }
}
