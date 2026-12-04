import { Capacitor, registerPlugin } from '@capacitor/core';
import type { SyncEnvelope } from './types';

export interface LocalSyncNativePlugin {
  startHost(options: { port: number; matchId: string; serviceName: string }): Promise<{
    host: string;
    port: number;
    transport: 'lan-ws' | 'wifi-direct';
  }>;
  stopHost(): Promise<void>;
  startWifiDirectGroup(): Promise<{ host: string; port: number }>;
  discoverPeers(): Promise<{ peers: Array<{ name: string; host: string; port: number }> }>;
  connectToHost(options: { host: string; port: number }): Promise<{ connected: boolean }>;
  sendMessage(options: { message: string }): Promise<void>;
  disconnect(): Promise<void>;
  addListener(
    eventName: 'onSyncMessage' | 'onConnectionChanged',
    listenerFunc: (data: { message?: string; status?: string }) => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const NativeLocalSync = registerPlugin<LocalSyncNativePlugin>('LocalSync');

export interface SyncTransport {
  readonly transportKind: 'lan-ws' | 'wifi-direct' | 'broadcast';
  startHost(matchId: string, port?: number): Promise<{ host: string; port: number; transport: 'lan-ws' | 'wifi-direct' | 'broadcast' }>;
  connectClient(host: string, port: number, matchId: string): Promise<void>;
  send(envelope: SyncEnvelope): Promise<void>;
  onMessage(handler: (envelope: SyncEnvelope) => void): () => void;
  close(): Promise<void>;
}

/**
 * In-memory / BroadcastChannel transport used on Web & Vitest multi-device simulations.
 */
class WebBroadcastOrSocketTransport implements SyncTransport {
  transportKind: 'lan-ws' | 'broadcast' = 'broadcast';
  private channel: BroadcastChannel | null = null;
  private ws: WebSocket | null = null;
  private listeners = new Set<(env: SyncEnvelope) => void>();
  private static virtualBusListeners = new Map<string, Set<(env: SyncEnvelope) => void>>();
  private activeMatchId: string | null = null;

  async startHost(matchId: string, port = 8765) {
    this.activeMatchId = matchId;
    this.attachChannel(matchId);
    const hostIp = typeof window !== 'undefined' ? window.location.hostname || 'localhost' : '127.0.0.1';
    return {
      host: hostIp,
      port,
      transport: 'broadcast' as const,
    };
  }

  async connectClient(host: string, port: number, matchId: string): Promise<void> {
    this.activeMatchId = matchId;
    this.attachChannel(matchId);

    // If connecting to an Android/LAN WebSocket host on a different IP, open native browser WebSocket
    const isLocalSameHost =
      host === 'localhost' || host === '127.0.0.1' || (typeof window !== 'undefined' && host === window.location.hostname);

    if (!isLocalSameHost && typeof WebSocket !== 'undefined') {
      this.transportKind = 'lan-ws';
      await new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://${host}:${port}`);
        const timeout = setTimeout(() => {
          ws.close();
          reject(new Error('WebSocket connection timeout'));
        }, 5000);
        ws.onopen = () => {
          clearTimeout(timeout);
          this.ws = ws;
          resolve();
        };
        ws.onerror = () => {
          clearTimeout(timeout);
          reject(new Error(`Unable to reach scorer device at ws://${host}:${port}`));
        };
        ws.onmessage = (evt) => {
          try {
            const env = JSON.parse(String(evt.data)) as SyncEnvelope;
            this.emit(env);
          } catch {
            // ignore malformed frame
          }
        };
      });
    }
  }

  private attachChannel(matchId: string) {
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel?.close();
      this.channel = new BroadcastChannel(`cricpulse_sync_${matchId}`);
      this.channel.onmessage = (evt) => {
        if (evt.data) this.emit(evt.data as SyncEnvelope);
      };
    }
    if (!WebBroadcastOrSocketTransport.virtualBusListeners.has(matchId)) {
      WebBroadcastOrSocketTransport.virtualBusListeners.set(matchId, new Set());
    }
    WebBroadcastOrSocketTransport.virtualBusListeners.get(matchId)!.add(this.handleVirtualBus);
  }

  private handleVirtualBus = (env: SyncEnvelope) => {
    this.emit(env);
  };

  private emit(env: SyncEnvelope) {
    for (const l of this.listeners) l(env);
  }

  async send(envelope: SyncEnvelope): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(envelope));
    }
    if (this.channel) {
      this.channel.postMessage(envelope);
    }
    // Also dispatch on virtual bus for same-process automated multi-device tests
    const set = WebBroadcastOrSocketTransport.virtualBusListeners.get(envelope.matchId);
    if (set) {
      for (const listener of set) {
        if (listener !== this.handleVirtualBus) {
          listener(envelope);
        }
      }
    }
  }

  onMessage(handler: (envelope: SyncEnvelope) => void): () => void {
    this.listeners.add(handler);
    return () => this.listeners.delete(handler);
  }

  async close(): Promise<void> {
    this.ws?.close();
    this.ws = null;
    this.channel?.close();
    this.channel = null;
    if (this.activeMatchId) {
      WebBroadcastOrSocketTransport.virtualBusListeners
        .get(this.activeMatchId)
        ?.delete(this.handleVirtualBus);
    }
    this.listeners.clear();
  }
}

class NativeCapacitorSyncTransport implements SyncTransport {
  transportKind: 'lan-ws' | 'wifi-direct' = 'lan-ws';
  private listeners = new Set<(env: SyncEnvelope) => void>();
  private subRemove: (() => Promise<void>) | null = null;

  private async attachNativeListener() {
    if (this.subRemove) return;
    const handle = await NativeLocalSync.addListener('onSyncMessage', (data) => {
      if (!data.message) return;
      try {
        const env = JSON.parse(data.message) as SyncEnvelope;
        for (const l of this.listeners) l(env);
      } catch {
        // ignore invalid json
      }
    });
    this.subRemove = handle.remove;
  }

  async startHost(matchId: string, port = 8765) {
    await this.attachNativeListener();
    const res = await NativeLocalSync.startHost({
      port,
      matchId,
      serviceName: `CricPulse-${matchId.slice(0, 6)}`,
    });
    this.transportKind = res.transport;
    return res;
  }

  async connectClient(host: string, port: number) {
    await this.attachNativeListener();
    await NativeLocalSync.connectToHost({ host, port });
  }

  async send(envelope: SyncEnvelope): Promise<void> {
    await NativeLocalSync.sendMessage({ message: JSON.stringify(envelope) });
  }

  onMessage(handler: (envelope: SyncEnvelope) => void): () => void {
    this.listeners.add(handler);
    return () => this.listeners.delete(handler);
  }

  async close(): Promise<void> {
    await NativeLocalSync.disconnect().catch(() => {});
    await NativeLocalSync.stopHost().catch(() => {});
    if (this.subRemove) {
      await this.subRemove();
      this.subRemove = null;
    }
    this.listeners.clear();
  }
}

export function createSyncTransport(): SyncTransport {
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('LocalSync')) {
    return new NativeCapacitorSyncTransport();
  }
  return new WebBroadcastOrSocketTransport();
}

