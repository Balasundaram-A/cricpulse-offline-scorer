import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import type { DatabaseAdapter, SqlParam, SqlQueryResult } from './migrations';

const DB_NAME = 'cricpulse_db';

export class CapacitorSqliteAdapter implements DatabaseAdapter {
  readonly driverName = 'capacitor-sqlite' as const;
  private sqlite = new SQLiteConnection(CapacitorSQLite);
  private db: SQLiteDBConnection | null = null;
  private txDepth = 0;

  async init(): Promise<void> {
    if (this.db) return;
    const retCC = await this.sqlite.checkConnectionsConsistency();
    const isConn = (await this.sqlite.isConnection(DB_NAME, false)).result;
    if (retCC.result && isConn) {
      this.db = await this.sqlite.retrieveConnection(DB_NAME, false);
    } else {
      this.db = await this.sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false);
    }
    await this.db.open();
    await this.db.execute('PRAGMA foreign_keys = ON;');
  }

  private ensureDb(): SQLiteDBConnection {
    if (!this.db) {
      throw new Error('CapacitorSqliteAdapter not initialized');
    }
    return this.db;
  }

  async execute(sql: string, params: SqlParam[] = []): Promise<SqlQueryResult> {
    const db = this.ensureDb();
    if (params.length === 0) {
      const res = await db.execute(sql, this.txDepth === 0);
      return { rows: [], changes: res.changes?.changes ?? 0 };
    }
    const res = await db.run(sql, params as unknown[], this.txDepth === 0);
    return { rows: [], changes: res.changes?.changes ?? 0 };
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const db = this.ensureDb();
    const res = await db.query(sql, params as unknown[]);
    return (res.values ?? []) as T[];
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  async transaction<T>(fn: () => Promise<T>): Promise<T> {
    const db = this.ensureDb();
    const isOuter = this.txDepth === 0;
    this.txDepth += 1;
    if (isOuter) {
      await db.beginTransaction();
    }
    try {
      const result = await fn();
      if (isOuter) {
        await db.commitTransaction();
      }
      this.txDepth -= 1;
      return result;
    } catch (error) {
      if (isOuter) {
        try {
          await db.rollbackTransaction();
        } catch {
          // ignore
        }
      }
      this.txDepth -= 1;
      throw error;
    }
  }

  async exportBytes(): Promise<Uint8Array> {
    const db = this.ensureDb();
    const jsonExport = await db.exportToJson('full');
    return new TextEncoder().encode(JSON.stringify(jsonExport));
  }

  async importBytes(bytes: Uint8Array): Promise<void> {
    const text = new TextDecoder().decode(bytes);
    await this.sqlite.importFromJson(text);
  }

  async close(): Promise<void> {
    if (this.db) {
      await this.db.close();
      await this.sqlite.closeConnection(DB_NAME, false);
      this.db = null;
    }
  }
}

