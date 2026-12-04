import { getDatabase } from '../db/adapter';
import { matchRepo } from '../db/repositories/matchRepo';
import { syncRepo } from '../db/repositories/syncRepo';
import { generateId, nowIso } from '../utils/id';
import { createSyncTransport, type SyncTransport } from './localSyncPlugin';
import { matchTransferManager } from './matchTransferManager';
import type { QrPairingPayload, SyncEnvelope } from './types';

export interface SyncSessionState {
  mode: 'idle' | 'hosting' | 'viewing';
  matchId: string | null;
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'reconnecting';
  pairingPayload: QrPairingPayload | null;
  lastSyncedAt: string | null;
  lastSyncedVersion: number;
  connectedPeersCount: number;
  error: string | null;
}

export class SynchronizationManager {
  private customTransport: SyncTransport | null = null;
  private transport: SyncTransport | null = null;
  private unsubTransport: (() => void) | null = null;
  private localDeviceId = 'local-device';
  private localDeviceName = 'Scorer Device';
  private activePin = '';
  private session: SyncSessionState = {
    mode: 'idle',
    matchId: null,
    connectionStatus: 'disconnected',
    pairingPayload: null,
    lastSyncedAt: null,
    lastSyncedVersion: 0,
    connectedPeersCount: 0,
    error: null,
  };
  private listeners = new Set<(s: SyncSessionState) => void>();
  private matchUpdatedListeners = new Set<(matchId: string) => void>();

  constructor(customTransport?: SyncTransport) {
    if (customTransport) {
      this.customTransport = customTransport;
      this.transport = customTransport;
    }
  }

  setDeviceIdentity(deviceId: string, deviceName: string) {
    this.localDeviceId = deviceId;
    this.localDeviceName = deviceName;
  }

  getState(): SyncSessionState {
    return { ...this.session };
  }

  onStateChange(fn: (s: SyncSessionState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onMatchSynced(fn: (matchId: string) => void): () => void {
    this.matchUpdatedListeners.add(fn);
    return () => this.matchUpdatedListeners.delete(fn);
  }

  private updateSession(patch: Partial<SyncSessionState>) {
    this.session = { ...this.session, ...patch };
    for (const l of this.listeners) l(this.getState());
  }

  private makePin(): string {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  async startHosting(matchId: string, port = 8765): Promise<QrPairingPayload> {
    await this.stop();
    const bundle = await matchRepo.getFullMatchBundle(matchId);
    if (!bundle) throw new Error('Match not found');

    if (bundle.match.ownerDeviceId !== this.localDeviceId) {
      throw new Error('Only the active scoring owner can host live sync.');
    }

    this.transport = this.customTransport ?? createSyncTransport();
    const info = await this.transport.startHost(matchId, port);
    this.activePin = this.makePin();

    const pairingPayload: QrPairingPayload = {
      v: 1,
      matchId,
      matchTitle: bundle.match.title,
      host: info.host,
      port: info.port,
      pin: this.activePin,
      hostDeviceId: this.localDeviceId,
      hostDeviceName: this.localDeviceName,
      transport: info.transport,
    };

    this.unsubTransport = this.transport.onMessage((env) => {
      this.handleIncomingEnvelope(env);
    });

    this.updateSession({
      mode: 'hosting',
      matchId,
      connectionStatus: 'connected',
      pairingPayload,
      lastSyncedAt: nowIso(),
      lastSyncedVersion: bundle.match.syncVersion,
      error: null,
    });

    return pairingPayload;
  }

  async joinAsViewer(pairing: QrPairingPayload): Promise<void> {
    await this.stop();
    this.transport = this.customTransport ?? createSyncTransport();
    this.activePin = pairing.pin;
    this.updateSession({
      mode: 'viewing',
      matchId: pairing.matchId,
      connectionStatus: 'connecting',
      pairingPayload: pairing,
      error: null,
    });

    this.unsubTransport = this.transport.onMessage((env) => {
      this.handleIncomingEnvelope(env);
    });

    await this.transport.connectClient(pairing.host, pairing.port, pairing.matchId);

    await syncRepo.upsertDevice({
      deviceId: pairing.hostDeviceId,
      deviceName: pairing.hostDeviceName,
      role: 'scorer',
      lastHost: pairing.host,
      lastPort: pairing.port,
      connectionStatus: 'paired',
    });

    await this.transport.send({
      eventId: generateId(),
      matchId: pairing.matchId,
      sequenceNo: 0,
      syncVersion: 0,
      sourceDeviceId: this.localDeviceId,
      sourceDeviceName: this.localDeviceName,
      type: 'PAIR_REQUEST',
      timestamp: nowIso(),
      payload: { pin: pairing.pin },
    });
  }

  async reconnectViewer(): Promise<void> {
    if (!this.session.pairingPayload || !this.transport) return;
    const p = this.session.pairingPayload;
    this.updateSession({ connectionStatus: 'reconnecting', error: null });
    await this.transport.connectClient(p.host, p.port, p.matchId);
    await this.transport.send({
      eventId: generateId(),
      matchId: p.matchId,
      sequenceNo: 0,
      syncVersion: this.session.lastSyncedVersion,
      sourceDeviceId: this.localDeviceId,
      sourceDeviceName: this.localDeviceName,
      type: 'SYNC_RESUME',
      timestamp: nowIso(),
      payload: { lastVersion: this.session.lastSyncedVersion, pin: p.pin },
    });
  }

  simulateConnectionDrop() {
    this.updateSession({ connectionStatus: 'disconnected' });
  }

  async broadcastMatchUpdate(matchId: string): Promise<void> {
    if (!this.transport || this.session.mode !== 'hosting' || this.session.matchId !== matchId) return;
    const bundle = await matchRepo.getFullMatchBundle(matchId);
    if (!bundle) return;

    const env: SyncEnvelope = {
      eventId: generateId(),
      matchId,
      sequenceNo: bundle.deliveries.length,
      syncVersion: bundle.match.syncVersion,
      sourceDeviceId: this.localDeviceId,
      sourceDeviceName: this.localDeviceName,
      type: 'SYNC_EVENT',
      timestamp: nowIso(),
      payload: { bundle },
    };
    await syncRepo.recordSyncEvent({
      eventId: env.eventId,
      matchId,
      sequenceNo: env.sequenceNo,
      sourceDeviceId: env.sourceDeviceId,
      eventType: env.type,
      payloadJson: JSON.stringify({ syncVersion: env.syncVersion }),
      createdAt: env.timestamp,
    });
    await this.transport.send(env);
    this.updateSession({ lastSyncedAt: env.timestamp, lastSyncedVersion: bundle.match.syncVersion });
  }

  async transferOwnership(matchId: string, targetDeviceId: string): Promise<void> {
    const db = await getDatabase();
    const bundle = await matchRepo.getFullMatchBundle(matchId);
    if (!bundle) throw new Error('Match not found');
    if (bundle.match.ownerDeviceId !== this.localDeviceId) {
      throw new Error('Only current scoring owner can transfer ownership.');
    }

    const ts = nowIso();
    await db.execute(
      'UPDATE matches SET owner_device_id = ?, sync_version = sync_version + 1, updated_at = ? WHERE id = ?',
      [targetDeviceId, ts, matchId]
    );
    const updated = await matchRepo.getFullMatchBundle(matchId);
    if (!updated) return;

    if (this.transport) {
      await this.transport.send({
        eventId: generateId(),
        matchId,
        sequenceNo: updated.deliveries.length,
        syncVersion: updated.match.syncVersion,
        sourceDeviceId: this.localDeviceId,
        sourceDeviceName: this.localDeviceName,
        type: 'TRANSFER_OWNERSHIP',
        timestamp: ts,
        payload: {
          targetDeviceId,
          bundle: updated,
        },
      });
    }

    this.updateSession({ mode: 'viewing', lastSyncedAt: ts, lastSyncedVersion: updated.match.syncVersion });
    for (const l of this.matchUpdatedListeners) l(matchId);
  }

  async handleIncomingEnvelope(env: SyncEnvelope): Promise<{ applied: boolean; duplicate?: boolean }> {
    if (env.sourceDeviceId === this.localDeviceId) {
      return { applied: false };
    }

    // Deduplicate every sync envelope by unique eventId
    const isNew = await syncRepo.recordSyncEvent({
      eventId: env.eventId,
      matchId: env.matchId,
      sequenceNo: env.sequenceNo,
      sourceDeviceId: env.sourceDeviceId,
      eventType: env.type,
      payloadJson: JSON.stringify({ syncVersion: env.syncVersion }),
      createdAt: env.timestamp,
    });

    if (!isNew) {
      return { applied: false, duplicate: true };
    }

    if (env.type === 'PAIR_REQUEST' && this.session.mode === 'hosting' && env.matchId === this.session.matchId) {
      if (env.payload.pin !== this.activePin) {
        await this.transport?.send({
          eventId: generateId(),
          matchId: env.matchId,
          sequenceNo: 0,
          syncVersion: 0,
          sourceDeviceId: this.localDeviceId,
          sourceDeviceName: this.localDeviceName,
          type: 'PAIR_REJECTED',
          timestamp: nowIso(),
          payload: { reason: 'Invalid pairing PIN' },
        });
        return { applied: false };
      }

      await syncRepo.upsertDevice({
        deviceId: env.sourceDeviceId,
        deviceName: env.sourceDeviceName,
        role: 'viewer',
        connectionStatus: 'connected',
      });
      this.updateSession({ connectedPeersCount: this.session.connectedPeersCount + 1 });

      const bundle = await matchRepo.getFullMatchBundle(env.matchId);
      if (bundle) {
        await this.transport?.send({
          eventId: generateId(),
          matchId: env.matchId,
          sequenceNo: bundle.deliveries.length,
          syncVersion: bundle.match.syncVersion,
          sourceDeviceId: this.localDeviceId,
          sourceDeviceName: this.localDeviceName,
          type: 'MATCH_SNAPSHOT',
          timestamp: nowIso(),
          payload: { bundle },
        });
      }
      return { applied: true };
    }

    if (env.type === 'SYNC_RESUME' && this.session.mode === 'hosting' && env.matchId === this.session.matchId) {
      const bundle = await matchRepo.getFullMatchBundle(env.matchId);
      if (bundle) {
        await this.transport?.send({
          eventId: generateId(),
          matchId: env.matchId,
          sequenceNo: bundle.deliveries.length,
          syncVersion: bundle.match.syncVersion,
          sourceDeviceId: this.localDeviceId,
          sourceDeviceName: this.localDeviceName,
          type: 'MATCH_SNAPSHOT',
          timestamp: nowIso(),
          payload: { bundle },
        });
      }
      return { applied: true };
    }

    if (env.type === 'PAIR_REJECTED') {
      this.updateSession({ connectionStatus: 'disconnected', error: env.payload.reason || 'Pairing rejected' });
      return { applied: true };
    }

    if (
      (env.type === 'MATCH_SNAPSHOT' || env.type === 'SYNC_EVENT' || env.type === 'TRANSFER_OWNERSHIP') &&
      env.payload.bundle
    ) {
      const incomingBundle = env.payload.bundle;
      const existing = await matchRepo.getFullMatchBundle(env.matchId);

      // Single-writer guard: only apply updates from current authoritative owner (or ownership transfer)
      if (
        existing &&
        env.type !== 'TRANSFER_OWNERSHIP' &&
        existing.match.ownerDeviceId !== env.sourceDeviceId
      ) {
        return { applied: false };
      }

      // Skip stale snapshots
      if (
        existing &&
        env.type === 'SYNC_EVENT' &&
        incomingBundle.match.syncVersion < existing.match.syncVersion
      ) {
        return { applied: false };
      }

      await matchTransferManager.importBundleAtomic(incomingBundle);
      await syncRepo.upsertDevice({
        deviceId: env.sourceDeviceId,
        deviceName: env.sourceDeviceName,
        role: env.type === 'TRANSFER_OWNERSHIP' ? 'viewer' : 'scorer',
        connectionStatus: 'connected',
      });

      const becameOwner =
        env.type === 'TRANSFER_OWNERSHIP' && env.payload.targetDeviceId === this.localDeviceId;

      this.updateSession({
        mode: becameOwner ? 'hosting' : 'viewing',
        connectionStatus: 'connected',
        lastSyncedAt: nowIso(),
        lastSyncedVersion: incomingBundle.match.syncVersion,
        error: null,
      });

      for (const l of this.matchUpdatedListeners) l(env.matchId);
      return { applied: true };
    }

    return { applied: false };
  }

  async stop(): Promise<void> {
    if (this.unsubTransport) {
      this.unsubTransport();
      this.unsubTransport = null;
    }
    if (this.transport) {
      await this.transport.close();
      this.transport = null;
    }
    this.updateSession({
      mode: 'idle',
      connectionStatus: 'disconnected',
      pairingPayload: null,
      connectedPeersCount: 0,
    });
  }
}

export const synchronizationManager = new SynchronizationManager();
