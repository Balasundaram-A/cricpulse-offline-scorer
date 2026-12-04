import type { FullMatchBundle } from '../db/types';

export interface QrPairingPayload {
  v: 1;
  matchId: string;
  matchTitle: string;
  host: string;
  port: number;
  pin: string;
  hostDeviceId: string;
  hostDeviceName: string;
  transport: 'lan-ws' | 'wifi-direct' | 'broadcast';
}

export type SyncMessageType =
  | 'PAIR_REQUEST'
  | 'PAIR_ACCEPTED'
  | 'PAIR_REJECTED'
  | 'SYNC_RESUME'
  | 'MATCH_SNAPSHOT'
  | 'SYNC_EVENT'
  | 'TRANSFER_OWNERSHIP'
  | 'OWNERSHIP_ACK';

export interface SyncEnvelope {
  eventId: string;
  matchId: string;
  sequenceNo: number;
  syncVersion: number;
  sourceDeviceId: string;
  sourceDeviceName: string;
  type: SyncMessageType;
  timestamp: string;
  payload: {
    pin?: string;
    lastVersion?: number;
    targetDeviceId?: string;
    bundle?: FullMatchBundle;
    reason?: string;
  };
}

export interface MatchTransferPackage {
  schemaVersion: 1;
  kind: 'cricpulse_match_transfer';
  exportedAt: string;
  exportedByDeviceId: string;
  checksum: string;
  bundle: FullMatchBundle;
}

