import { z } from 'zod';
import { getDatabase } from './adapter';
import { nowIso, sha256Hex } from '../utils/id';

const BackupDataSchema = z.object({
  teams: z.array(z.record(z.unknown())),
  players: z.array(z.record(z.unknown())),
  team_players: z.array(z.record(z.unknown())),
  matches: z.array(z.record(z.unknown())),
  match_teams: z.array(z.record(z.unknown())),
  match_players: z.array(z.record(z.unknown())),
  innings: z.array(z.record(z.unknown())),
  overs: z.array(z.record(z.unknown())),
  deliveries: z.array(z.record(z.unknown())),
  wickets: z.array(z.record(z.unknown())),
  partnerships: z.array(z.record(z.unknown())),
  interruptions: z.array(z.record(z.unknown())),
  match_results: z.array(z.record(z.unknown())),
  app_settings: z.array(z.record(z.unknown())),
});

const FullBackupSchema = z.object({
  schemaVersion: z.literal(1),
  kind: z.literal('cricpulse_full_backup'),
  exportedAt: z.string(),
  checksum: z.string().min(8),
  data: BackupDataSchema,
});

export type FullBackupPackage = z.infer<typeof FullBackupSchema>;

const TABLE_ORDER = [
  'teams',
  'players',
  'team_players',
  'matches',
  'match_teams',
  'match_players',
  'innings',
  'overs',
  'deliveries',
  'wickets',
  'partnerships',
  'interruptions',
  'match_results',
  'app_settings',
] as const;

export const backupManager = {
  async exportFullBackupJson(): Promise<FullBackupPackage> {
    const db = await getDatabase();
    const data: Record<string, Array<Record<string, unknown>>> = {};
    for (const table of TABLE_ORDER) {
      data[table] = await db.query(`SELECT * FROM ${table}`);
    }
    const typedData = data as FullBackupPackage['data'];
    const checksum = await sha256Hex(JSON.stringify(typedData));
    return {
      schemaVersion: 1,
      kind: 'cricpulse_full_backup',
      exportedAt: nowIso(),
      checksum,
      data: typedData,
    };
  },

  async validateBackupJson(rawJson: string): Promise<FullBackupPackage> {
    const parsed = FullBackupSchema.parse(JSON.parse(rawJson));
    const expected = await sha256Hex(JSON.stringify(parsed.data));
    if (expected !== parsed.checksum) {
      throw new Error('Backup integrity checksum mismatch.');
    }
    return parsed;
  },

  async restoreFullBackupJson(rawJson: string): Promise<{ restoredMatches: number; restoredTeams: number }> {
    const parsed = await this.validateBackupJson(rawJson);
    const db = await getDatabase();

    await db.transaction(async () => {
      // Clear tables in reverse foreign-key dependency order
      for (const table of [...TABLE_ORDER].reverse()) {
        await db.execute(`DELETE FROM ${table}`);
      }

      for (const table of TABLE_ORDER) {
        const rows = parsed.data[table];
        for (const row of rows) {
          const keys = Object.keys(row);
          if (keys.length === 0) continue;
          const placeholders = keys.map(() => '?').join(', ');
          const values = keys.map((k) => {
            const val = row[k];
            if (val === undefined) return null;
            if (typeof val === 'boolean') return val ? 1 : 0;
            return val as string | number | null;
          });
          await db.execute(
            `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`,
            values
          );
        }
      }
    });

    return {
      restoredMatches: parsed.data.matches.length,
      restoredTeams: parsed.data.teams.length,
    };
  },

  async exportSqliteBinary(): Promise<Uint8Array> {
    const db = await getDatabase();
    return db.exportBytes();
  },

  async getStorageStats(): Promise<{
    teams: number;
    players: number;
    matches: number;
    deliveries: number;
    driverName: string;
  }> {
    const db = await getDatabase();
    const t = await db.queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM teams');
    const p = await db.queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM players');
    const m = await db.queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM matches');
    const d = await db.queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM deliveries WHERE is_voided = 0');
    return {
      teams: Number(t?.c ?? 0),
      players: Number(p?.c ?? 0),
      matches: Number(m?.c ?? 0),
      deliveries: Number(d?.c ?? 0),
      driverName: db.driverName,
    };
  },
};

