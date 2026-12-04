import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Badge, Button, Card } from '../components/ui/Primitives';
import { useAppStore } from '../store/useAppStore';
import { useSyncStore } from '../store/useSyncStore';
import { formatRelativeTime } from '../utils/formatters';

export function SyncStatusScreen({ matchId }: { matchId?: string }) {
  const goBack = useAppStore((s) => s.goBack);
  const navigate = useAppStore((s) => s.navigate);
  const { session, devices, reconnect, stopSync } = useSyncStore();

  return (
    <div className="pb-16">
      <TopBar title="Sync Status" subtitle="Peer-to-Peer Connections" onBack={() => goBack()} />

      <div className="mx-auto max-w-lg p-4 space-y-4">
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {session.connectionStatus === 'connected' ? (
                <Wifi className="w-5 h-5 text-emeraldDeep-700 dark:text-limeAccent-400" />
              ) : (
                <WifiOff className="w-5 h-5 text-slate-400" />
              )}
              <div>
                <h3 className="font-bold text-sm capitalize">{session.mode} Mode</h3>
                <p className="text-[11px] text-slate-500">
                  Last synced: {formatRelativeTime(session.lastSyncedAt)} • v{session.lastSyncedVersion}
                </p>
              </div>
            </div>
            <Badge tone={session.connectionStatus === 'connected' ? 'emerald' : 'amber'}>
              {session.connectionStatus}
            </Badge>
          </div>

          {session.error && <p className="text-xs text-rose-600 font-semibold">{session.error}</p>}

          <div className="flex gap-2">
            {session.mode === 'viewing' && (
              <Button size="sm" variant="primary" className="flex-1" onClick={() => reconnect()}>
                <RefreshCw className="w-3.5 h-3.5" /> Reconnect & Catch Up
              </Button>
            )}
            {matchId && (
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => navigate({ name: 'qr_pairing', matchId, initialMode: 'join' })}
              >
                Pair Device
              </Button>
            )}
            {session.mode !== 'idle' && (
              <Button size="sm" variant="danger" onClick={() => stopSync()}>
                Disconnect
              </Button>
            )}
          </div>
        </Card>

        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Paired Devices ({devices.length})
        </h3>

        {devices.length === 0 ? (
          <Card className="p-6 text-center text-xs text-slate-500">No paired peer devices recorded yet.</Card>
        ) : (
          <div className="space-y-2">
            {devices.map((d) => (
              <Card key={d.deviceId} className="p-3.5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold">{d.deviceName}</p>
                  <p className="text-[11px] text-slate-500">
                    Role: {d.role} • Last synced {formatRelativeTime(d.lastSyncedAt)}
                  </p>
                </div>
                <Badge tone={d.connectionStatus === 'connected' ? 'emerald' : 'neutral'}>
                  {d.connectionStatus}
                </Badge>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

