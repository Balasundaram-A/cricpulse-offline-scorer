import { Capacitor } from '@capacitor/core';
import { CapacitorSqliteAdapter } from './capacitorSqliteAdapter';
import { DatabaseAdapter, runMigrations } from './migrations';
import { WebSqliteAdapter } from './webSqliteAdapter';

let activeAdapter: DatabaseAdapter | null = null;
let initPromise: Promise<DatabaseAdapter> | null = null;

export async function getDatabase(): Promise<DatabaseAdapter> {
  if (activeAdapter) return activeAdapter;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const isNative = Capacitor.isNativePlatform();
    const adapter: DatabaseAdapter = isNative
      ? new CapacitorSqliteAdapter()
      : new WebSqliteAdapter({ persistToIdb: true });
    await adapter.init();
    await runMigrations(adapter);
    activeAdapter = adapter;
    return adapter;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

export function setTestDatabase(adapter: DatabaseAdapter | null): void {
  activeAdapter = adapter;
  initPromise = null;
}

export async function createInMemoryTestDatabase(initialBytes?: Uint8Array | null): Promise<DatabaseAdapter> {
  const adapter = new WebSqliteAdapter({ persistToIdb: false, initialBytes: initialBytes ?? null });
  await adapter.init();
  await runMigrations(adapter);
  setTestDatabase(adapter);
  return adapter;
}

