import { MIGRATIONS } from './schema';
import { nowIso } from '../utils/id';

export type SqlParam = string | number | null | Uint8Array;

export interface SqlQueryResult {
  rows: Array<Record<string, unknown>>;
  changes: number;
}

export interface DatabaseAdapter {
  readonly driverName: 'web-sqljs' | 'capacitor-sqlite' | 'memory-sqljs';
  init(): Promise<void>;
  execute(sql: string, params?: SqlParam[]): Promise<SqlQueryResult>;
  query<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: SqlParam[]): Promise<T | null>;
  transaction<T>(fn: () => Promise<T>): Promise<T>;
  exportBytes(): Promise<Uint8Array>;
  importBytes(bytes: Uint8Array): Promise<void>;
  close(): Promise<void>;
}

export async function runMigrations(db: DatabaseAdapter): Promise<number[]> {
  await db.execute('PRAGMA foreign_keys = ON;');
  await db.execute(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
  );`);

  const existing = await db.query<{ version: number }>('SELECT version FROM schema_migrations ORDER BY version ASC');
  const appliedSet = new Set(existing.map((r) => Number(r.version)));
  const newlyApplied: number[] = [];

  for (const migration of MIGRATIONS) {
    if (appliedSet.has(migration.version)) {
      continue;
    }
    await db.transaction(async () => {
      for (const stmt of migration.statements) {
        await db.execute(stmt);
      }
      await db.execute('INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [
        migration.version,
        migration.name,
        nowIso(),
      ]);
    });
    newlyApplied.push(migration.version);
  }

  return newlyApplied;
}

