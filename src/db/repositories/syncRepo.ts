import { getDatabase } from '../adapter';
import type { SyncDeviceRecord, SyncEventRecord } from '../types';
import { generateId, nowIso } from '../../utils/id';

function mapDeviceRow(row: Record<string, unknown>): SyncDeviceRecord {
  return {
    id: String(row.id),
    deviceId: String(row.device_id),
    deviceName: String(row.device_name),
    role: row.role as 'scorer' | 'viewer',
    lastHost: row.last_host ? String(row.last_host) : null,
    lastPort: row.last_port !== null && row.last_port !== undefined ? Number(row.last_port) : null,
    connectionStatus: row.connection_status as SyncDeviceRecord['connectionStatus'],
    lastSyncedAt: row.last_synced_at ? String(row.last_synced_at) : null,
    createdAt: String(row.created_at),
  };
}

function mapSyncEventRow(row: Record<string, unknown>): SyncEventRecord {
  return {
    id: String(row.id),
    eventId: String(row.event_id),
    matchId: String(row.match_id),
    sequenceNo: Number(row.sequence_no),
    sourceDeviceId: String(row.source_device_id),
    eventType: String(row.event_type),
    payloadJson: String(row.payload_json),
    createdAt: String(row.created_at),
    appliedAt: String(row.applied_at),
  };
}

export const syncRepo = {
  async listDevices(): Promise<SyncDeviceRecord[]> {
    const db = await getDatabase();
    const rows = await db.query('SELECT * FROM sync_devices ORDER BY last_synced_at DESC, created_at DESC');
    return rows.map(mapDeviceRow);
  },

  async upsertDevice(params: {
    deviceId: string;
    deviceName: string;
    role: 'scorer' | 'viewer';
    lastHost?: string | null;
    lastPort?: number | null;
    connectionStatus: 'connected' | 'disconnected' | 'paired';
    lastSyncedAt?: string | null;
  }): Promise<void> {
    const db = await getDatabase();
    const ts = nowIso();
    await db.execute(
      `INSERT INTO sync_devices (id, device_id, device_name, role, last_host, last_port, connection_status, last_synced_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(device_id) DO UPDATE SET
         device_name = excluded.device_name,
         role = excluded.role,
         last_host = COALESCE(excluded.last_host, sync_devices.last_host),
         last_port = COALESCE(excluded.last_port, sync_devices.last_port),
         connection_status = excluded.connection_status,
         last_synced_at = COALESCE(excluded.last_synced_at, sync_devices.last_synced_at)`,
      [
        generateId(),
        params.deviceId,
        params.deviceName,
        params.role,
        params.lastHost ?? null,
        params.lastPort ?? null,
        params.connectionStatus,
        params.lastSyncedAt ?? ts,
        ts,
      ]
    );
  },

  async hasEvent(eventId: string): Promise<boolean> {
    const db = await getDatabase();
    const row = await db.queryOne('SELECT id FROM sync_events WHERE event_id = ?', [eventId]);
    return Boolean(row);
  },

  async recordSyncEvent(params: {
    eventId: string;
    matchId: string;
    sequenceNo: number;
    sourceDeviceId: string;
    eventType: string;
    payloadJson: string;
    createdAt: string;
  }): Promise<boolean> {
    const db = await getDatabase();
    const already = await this.hasEvent(params.eventId);
    if (already) return false;
    await db.execute(
      `INSERT OR IGNORE INTO sync_events (id, event_id, match_id, sequence_no, source_device_id, event_type, payload_json, created_at, applied_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        generateId(),
        params.eventId,
        params.matchId,
        params.sequenceNo,
        params.sourceDeviceId,
        params.eventType,
        params.payloadJson,
        params.createdAt,
        nowIso(),
      ]
    );
    return true;
  },

  async listSyncEvents(matchId: string): Promise<SyncEventRecord[]> {
    const db = await getDatabase();
    const rows = await db.query(
      'SELECT * FROM sync_events WHERE match_id = ? ORDER BY sequence_no ASC, applied_at ASC',
      [matchId]
    );
    return rows.map(mapSyncEventRow);
  },
};

