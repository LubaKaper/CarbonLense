/**
 * In-memory mock that implements the Supabase client API shape.
 * Used for local development without a real Supabase instance.
 */
import { randomUUID } from 'crypto';

// ── In-memory tables ──
const tables: Record<string, any[]> = {
  facilities: [],
  datasets: [],
  emission_rates: [],
  uploads: [],
  generation_periods: [],
  calculation_runs: [],
  readiness_checks: [],
  audit_logs: [],
  report_artifacts: [],
};

let auditSeq = 1;

// ── In-memory storage ──
const storageBuckets: Record<string, Record<string, Buffer>> = {
  'carbonlens-artifacts': {},
};

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

function matchesFilters(row: any, filters: Array<{ column: string; op: string; value: any }>): boolean {
  return filters.every(({ column, op, value }) => {
    const rowVal = row[column];
    switch (op) {
      case 'eq': return rowVal == value;
      case 'neq': return rowVal != value;
      case 'is': return (value === null) ? (rowVal === null || rowVal === undefined) : rowVal === value;
      case 'gt': return rowVal > value;
      case 'lt': return rowVal < value;
      case 'gte': return rowVal >= value;
      case 'lte': return rowVal <= value;
      default: return true;
    }
  });
}

class MockQueryBuilder {
  private table: string;
  private filters: Array<{ column: string; op: string; value: any }> = [];
  private orderBy: { column: string; ascending: boolean } | null = null;
  private selectColumns: string | null = null;
  private limitN: number | null = null;
  private isSingle = false;
  private isHead = false;
  private isCount = false;
  private countType: string | null = null;

  constructor(table: string) {
    this.table = table;
  }

  select(columns?: string, opts?: { count?: string; head?: boolean }) {
    this.selectColumns = columns || '*';
    if (opts?.count) { this.isCount = true; this.countType = opts.count; }
    if (opts?.head) this.isHead = true;
    return this;
  }

  eq(column: string, value: any) { this.filters.push({ column, op: 'eq', value }); return this; }
  neq(column: string, value: any) { this.filters.push({ column, op: 'neq', value }); return this; }
  is(column: string, value: any) { this.filters.push({ column, op: 'is', value }); return this; }
  gt(column: string, value: any) { this.filters.push({ column, op: 'gt', value }); return this; }
  lt(column: string, value: any) { this.filters.push({ column, op: 'lt', value }); return this; }

  order(column: string, opts?: { ascending?: boolean }) {
    this.orderBy = { column, ascending: opts?.ascending ?? true };
    return this;
  }

  limit(n: number) { this.limitN = n; return this; }

  single() {
    this.isSingle = true;
    return this.execute();
  }

  then(resolve: (val: any) => void, reject?: (err: any) => void) {
    const result = this.execute();
    resolve(result);
  }

  private execute(): { data: any; error: any; count?: number } {
    let rows = deepClone(tables[this.table] || []);
    rows = rows.filter(r => matchesFilters(r, this.filters));

    if (this.orderBy) {
      const { column, ascending } = this.orderBy;
      rows.sort((a, b) => {
        if (a[column] < b[column]) return ascending ? -1 : 1;
        if (a[column] > b[column]) return ascending ? 1 : -1;
        return 0;
      });
    }

    if (this.isCount && this.isHead) {
      return { data: null, error: null, count: rows.length };
    }

    if (this.limitN !== null) rows = rows.slice(0, this.limitN);

    if (this.isSingle) {
      if (rows.length === 0) return { data: null, error: { message: 'No rows found', code: 'PGRST116' } };
      return { data: rows[0], error: null };
    }

    return { data: rows, error: null };
  }
}

class MockInsertBuilder {
  private table: string;
  private rows: any[];
  private returnSelect = false;
  private isSingle = false;

  constructor(table: string, rows: any | any[]) {
    this.table = table;
    this.rows = Array.isArray(rows) ? rows : [rows];
  }

  select() { this.returnSelect = true; return this; }

  single() {
    this.isSingle = true;
    // Do the insert
    const inserted: any[] = [];
    for (const row of this.rows) {
      const newRow = { ...row };
      if (this.table === 'audit_logs') {
        newRow.id = auditSeq++;
      } else if (!newRow.id) {
        newRow.id = randomUUID();
      }
      if (!newRow.created_at && ['facilities', 'audit_logs'].includes(this.table)) {
        newRow.created_at = new Date().toISOString();
      }
      if (!newRow.uploaded_at && this.table === 'uploads') {
        newRow.uploaded_at = new Date().toISOString();
      }
      if (!newRow.calculated_at && this.table === 'calculation_runs') {
        newRow.calculated_at = new Date().toISOString();
      }
      if (!newRow.checked_at && this.table === 'readiness_checks') {
        newRow.checked_at = new Date().toISOString();
      }
      if (!newRow.generated_at && this.table === 'report_artifacts') {
        newRow.generated_at = new Date().toISOString();
      }
      if (!newRow.ingested_at && this.table === 'datasets') {
        newRow.ingested_at = new Date().toISOString();
      }
      tables[this.table].push(newRow);
      inserted.push(newRow);
    }
    if (this.isSingle) return { data: deepClone(inserted[0]), error: null };
    return { data: deepClone(inserted), error: null };
  }

  then(resolve: (val: any) => void) {
    // Non-single insert
    const inserted: any[] = [];
    for (const row of this.rows) {
      const newRow = { ...row };
      if (this.table === 'audit_logs') {
        newRow.id = auditSeq++;
      } else if (!newRow.id) {
        newRow.id = randomUUID();
      }
      if (!newRow.created_at && ['facilities', 'audit_logs'].includes(this.table)) {
        newRow.created_at = new Date().toISOString();
      }
      if (!newRow.uploaded_at && this.table === 'uploads') {
        newRow.uploaded_at = new Date().toISOString();
      }
      if (!newRow.calculated_at && this.table === 'calculation_runs') {
        newRow.calculated_at = new Date().toISOString();
      }
      if (!newRow.checked_at && this.table === 'readiness_checks') {
        newRow.checked_at = new Date().toISOString();
      }
      if (!newRow.generated_at && this.table === 'report_artifacts') {
        newRow.generated_at = new Date().toISOString();
      }
      if (!newRow.ingested_at && this.table === 'datasets') {
        newRow.ingested_at = new Date().toISOString();
      }
      tables[this.table].push(newRow);
      inserted.push(newRow);
    }
    resolve({ data: this.returnSelect ? deepClone(inserted) : null, error: null });
  }
}

class MockUpsertBuilder {
  private table: string;
  private rows: any[];
  private conflictCol: string | null = null;
  private returnSelect = false;
  private isSingle = false;

  constructor(table: string, rows: any | any[], opts?: { onConflict?: string }) {
    this.table = table;
    this.rows = Array.isArray(rows) ? rows : [rows];
    this.conflictCol = opts?.onConflict || null;
  }

  select() { this.returnSelect = true; return this; }

  single() {
    this.isSingle = true;
    const upserted: any[] = [];
    for (const row of this.rows) {
      let existing: any = null;
      if (this.conflictCol) {
        const idx = tables[this.table].findIndex(r => r[this.conflictCol!] === row[this.conflictCol!]);
        if (idx >= 0) {
          tables[this.table][idx] = { ...tables[this.table][idx], ...row };
          existing = tables[this.table][idx];
        }
      }
      if (!existing) {
        const newRow = { ...row };
        if (!newRow.id) newRow.id = randomUUID();
        if (!newRow.ingested_at && this.table === 'datasets') newRow.ingested_at = new Date().toISOString();
        tables[this.table].push(newRow);
        existing = newRow;
      }
      upserted.push(existing);
    }
    return { data: deepClone(upserted[0]), error: null };
  }
}

class MockUpdateBuilder {
  private table: string;
  private updates: any;
  private filters: Array<{ column: string; op: string; value: any }> = [];

  constructor(table: string, updates: any) {
    this.table = table;
    this.updates = updates;
  }

  eq(column: string, value: any) { this.filters.push({ column, op: 'eq', value }); return this; }
  neq(column: string, value: any) { this.filters.push({ column, op: 'neq', value }); return this; }

  then(resolve: (val: any) => void) {
    resolve(this.execute());
  }

  private execute() {
    let count = 0;
    for (const row of tables[this.table]) {
      if (matchesFilters(row, this.filters)) {
        Object.assign(row, this.updates);
        count++;
      }
    }
    return { data: null, error: null, count };
  }
}

class MockDeleteBuilder {
  private table: string;
  private filters: Array<{ column: string; op: string; value: any }> = [];

  constructor(table: string) {
    this.table = table;
  }

  eq(column: string, value: any) { this.filters.push({ column, op: 'eq', value }); return this; }

  then(resolve: (val: any) => void) {
    const before = tables[this.table].length;
    tables[this.table] = tables[this.table].filter(r => !matchesFilters(r, this.filters));
    resolve({ data: null, error: null, count: before - tables[this.table].length });
  }
}

class MockStorageBucket {
  private bucket: string;

  constructor(bucket: string) {
    this.bucket = bucket;
    if (!storageBuckets[bucket]) storageBuckets[bucket] = {};
  }

  async createSignedUploadUrl(key: string) {
    return { data: { signedUrl: `http://localhost:3001/_storage/upload/${encodeURIComponent(key)}` }, error: null };
  }

  async createSignedUrl(key: string, _expiresIn: number) {
    return { data: { signedUrl: `http://localhost:3001/_storage/download/${encodeURIComponent(key)}` }, error: null };
  }

  async upload(key: string, data: Buffer | Blob, _opts?: any) {
    const buf = data instanceof Buffer ? data : Buffer.from(await (data as Blob).arrayBuffer());
    storageBuckets[this.bucket][key] = buf;
    return { error: null };
  }

  async download(key: string) {
    const buf = storageBuckets[this.bucket][key];
    if (!buf) return { data: null, error: { message: `File not found: ${key}` } };
    const blob = new Blob([buf]);
    return { data: blob, error: null };
  }
}

// ── Public mock client ──
export const mockSupabase = {
  from(table: string) {
    return {
      select(columns?: string, opts?: any) {
        const qb = new MockQueryBuilder(table);
        return qb.select(columns, opts);
      },
      insert(rows: any) {
        return new MockInsertBuilder(table, rows);
      },
      upsert(rows: any, opts?: any) {
        return new MockUpsertBuilder(table, rows, opts);
      },
      update(updates: any) {
        return new MockUpdateBuilder(table, updates);
      },
      delete() {
        return new MockDeleteBuilder(table);
      },
    };
  },
  storage: {
    from(bucket: string) {
      return new MockStorageBucket(bucket);
    },
  },
  rpc(_fn: string, _params: any) {
    return { error: { message: 'RPC not supported in mock mode' } };
  },
};

// Expose for direct storage route access
export function getStorageFile(bucket: string, key: string): Buffer | undefined {
  return storageBuckets[bucket]?.[key];
}

export function setStorageFile(bucket: string, key: string, data: Buffer): void {
  if (!storageBuckets[bucket]) storageBuckets[bucket] = {};
  storageBuckets[bucket][key] = data;
}

export function getTables() {
  return tables;
}
