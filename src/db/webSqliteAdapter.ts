import initSqlJs, { Database as SqlJsDatabase, SqlJsStatic } from 'sql.js';
import type { DatabaseAdapter, SqlParam, SqlQueryResult } from './migrations';

const IDB_NAME = 'cricpulse_offline_storage';
const IDB_STORE = 'sqlite_blobs';
const IDB_KEY = 'main_db_v1';

async function readIndexedDbBlob(storageKey: string): Promise<Uint8Array | null> {
  if (typeof indexedDB === 'undefined') return null;
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const getReq = store.get(storageKey);
        getReq.onsuccess = () => {
          const val = getReq.result;
          resolve(val instanceof Uint8Array ? val : val ? new Uint8Array(val) : null);
        };
        getReq.onerror = () => resolve(null);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeIndexedDbBlob(storageKey: string, data: Uint8Array): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        store.put(data, storageKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      };
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

let cachedSqlJs: SqlJsStatic | null = null;

async function getSqlJs(): Promise<SqlJsStatic> {
  if (cachedSqlJs) return cachedSqlJs;
  const isNodeLike =
    typeof process !== 'undefined' &&
    Boolean(process.versions?.node);

  if (isNodeLike) {
    cachedSqlJs = await initSqlJs();
  } else {
    cachedSqlJs = await initSqlJs({
      locateFile: (file: string) => `./${file}`,
    });
  }
  return cachedSqlJs;
}

export class WebSqliteAdapter implements DatabaseAdapter {
  readonly driverName: 'web-sqljs' | 'memory-sqljs';
  private db: SqlJsDatabase | null = null;
  private txDepth = 0;
  private readonly persistToIdb: boolean;
  private readonly storageKey: string;
  private initialBytes: Uint8Array | null;

  constructor(options?: { persistToIdb?: boolean; storageKey?: string; initialBytes?: Uint8Array | null }) {
    this.persistToIdb = options?.persistToIdb ?? true;
    this.storageKey = options?.storageKey ?? IDB_KEY;
    this.initialBytes = options?.initialBytes ?? null;
    this.driverName = this.persistToIdb ? 'web-sqljs' : 'memory-sqljs';
  }

  async init(): Promise<void> {
    if (this.db) return;
    const SQL = await getSqlJs();
    let seedBytes = this.initialBytes;
    if (!seedBytes && this.persistToIdb) {
      seedBytes = await readIndexedDbBlob(this.storageKey);
    }
    this.db = seedBytes ? new SQL.Database(seedBytes) : new SQL.Database();
    this.db.run('PRAGMA foreign_keys = ON;');
  }

  private ensureDb(): SqlJsDatabase {
    if (!this.db) {
      throw new Error('WebSqliteAdapter is not initialized. Call init() first.');
    }
    return this.db;
  }

  private async persist(): Promise<void> {
    if (!this.persistToIdb || !this.db || this.txDepth > 0) return;
    const exported = this.db.export();
    await writeIndexedDbBlob(this.storageKey, exported);
  }

  async execute(sql: string, params: SqlParam[] = []): Promise<SqlQueryResult> {
    const db = this.ensureDb();
    if (params.length === 0) {
      db.run(sql);
      const changes = db.getRowsModified();
      await this.persist();
      return { rows: [], changes };
    }
    const stmt = db.prepare(sql);
    try {
      stmt.bind(params);
      while (stmt.step()) {
        // consume if statement yields rows
      }
    } finally {
      stmt.free();
    }
    const changes = db.getRowsModified();
    await this.persist();
    return { rows: [], changes };
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParam[] = []): Promise<T[]> {
    const db = this.ensureDb();
    const stmt = db.prepare(sql);
    const rows: T[] = [];
    try {
      if (params.length > 0) {
        stmt.bind(params);
      }
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
    } finally {
      stmt.free();
    }
    return rows;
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
      db.run('BEGIN TRANSACTION;');
    }
    try {
      const result = await fn();
      if (isOuter) {
        db.run('COMMIT;');
      }
      this.txDepth -= 1;
      if (isOuter) {
        await this.persist();
      }
      return result;
    } catch (error) {
      if (isOuter) {
        try {
          db.run('ROLLBACK;');
        } catch {
          // ignore rollback errors if already rolled back
        }
      }
      this.txDepth -= 1;
      throw error;
    }
  }

  async exportBytes(): Promise<Uint8Array> {
    const db = this.ensureDb();
    return db.export();
  }

  async importBytes(bytes: Uint8Array): Promise<void> {
    const SQL = await getSqlJs();
    if (this.db) {
      this.db.close();
    }
    this.db = new SQL.Database(bytes);
    this.db.run('PRAGMA foreign_keys = ON;');
    this.txDepth = 0;
    await this.persist();
  }

  async close(): Promise<void> {
    if (this.db) {
      await this.persist();
      this.db.close();
      this.db = null;
    }
  }
}

