import { create } from 'zustand';
import { syncRepo } from '../db/repositories/syncRepo';
import type { SyncDeviceRecord } from '../db/types';
import { synchronizationManager, type SyncSessionState } from '../sync/synchronizationManager';
import type { QrPairingPayload } from '../sync/types';

interface SyncStoreState {
  session: SyncSessionState;
  devices: SyncDeviceRecord[];
  initialized: boolean;
  initSyncListeners: (deviceId: string, deviceName: string, onMatchUpdated: (matchId: string) => void) => void;
  loadDevices: () => Promise<void>;
  startHosting: (matchId: string) => Promise<QrPairingPayload>;
  joinViewer: (pairing: QrPairingPayload) => Promise<void>;
  reconnect: () => Promise<void>;
  stopSync: () => Promise<void>;
  transferOwnership: (matchId: string, targetDeviceId: string) => Promise<void>;
  notifyMatchChanged: (matchId: string) => Promise<void>;
}

export const useSyncStore = create<SyncStoreState>((set, get) => ({
  session: synchronizationManager.getState(),
  devices: [],
  initialized: false,

  initSyncListeners: (deviceId, deviceName, onMatchUpdated) => {
    synchronizationManager.setDeviceIdentity(deviceId, deviceName);
    if (get().initialized) return;
    synchronizationManager.onStateChange((session) => {
      set({ session });
      get().loadDevices();
    });
    synchronizationManager.onMatchSynced(onMatchUpdated);
    set({ initialized: true });
    get().loadDevices();
  },

  loadDevices: async () => {
    const devices = await syncRepo.listDevices();
    set({ devices });
  },

  startHosting: async (matchId) => {
    const payload = await synchronizationManager.startHosting(matchId);
    set({ session: synchronizationManager.getState() });
    return payload;
  },

  joinViewer: async (pairing) => {
    await synchronizationManager.joinAsViewer(pairing);
    set({ session: synchronizationManager.getState() });
    await get().loadDevices();
  },

  reconnect: async () => {
    await synchronizationManager.reconnectViewer();
    set({ session: synchronizationManager.getState() });
  },

  stopSync: async () => {
    await synchronizationManager.stop();
    set({ session: synchronizationManager.getState() });
  },

  transferOwnership: async (matchId, targetDeviceId) => {
    await synchronizationManager.transferOwnership(matchId, targetDeviceId);
    set({ session: synchronizationManager.getState() });
  },

  notifyMatchChanged: async (matchId) => {
    await synchronizationManager.broadcastMatchUpdate(matchId);
  },
}));

