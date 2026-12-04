import { useEffect, useState } from 'react';
import { Download, QrCode, Radio, ShieldCheck, Upload, ArrowRightLeft } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Badge, Button, Card } from '../components/ui/Primitives';
import { useAppStore } from '../store/useAppStore';
import { useMatchStore } from '../store/useMatchStore';
import { useSyncStore } from '../store/useSyncStore';
import { matchRepo } from '../db/repositories/matchRepo';
import { matchTransferManager } from '../sync/matchTransferManager';
import type { FullMatchBundle } from '../db/types';
import { formatRelativeTime } from '../utils/formatters';

export function MatchShareScreen({ matchId }: { matchId: string }) {
  const goBack = useAppStore((s) => s.goBack);
  const navigate = useAppStore((s) => s.navigate);
  const settings = useAppStore((s) => s.settings);
  const showToast = useAppStore((s) => s.showToast);

  const { session, devices, startHosting, stopSync, transferOwnership } = useSyncStore();

  const [bundle, setBundle] = useState<FullMatchBundle | null>(null);
  const [transferJson, setTransferJson] = useState('');
  const [importJson, setImportJson] = useState('');

  const load = async () => {
    const b = await matchRepo.getFullMatchBundle(matchId);
    if (b) setBundle(b);
  };

  useEffect(() => {
    load();
  }, [matchId]);

  const isOwner = bundle?.match.ownerDeviceId === settings?.deviceId;

  const handleExportPackage = async () => {
    const pkg = await matchTransferManager.exportMatchPackage(matchId, settings?.deviceId ?? 'local-device');
    const json = JSON.stringify(pkg, null, 2);
    setTransferJson(json);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cricpulse-match-${matchId.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Complete match JSON exported');
  };

  const handleImportPackage = async () => {
    try {
      const res = await matchTransferManager.importMatchPackage(
        importJson,
        settings?.deviceId ?? 'local-device',
        true
      );
      showToast(`Imported match (${res.importedDeliveries} deliveries). You are now scorer.`);
      setImportJson('');
      await useMatchStore.getState().loadMatches();
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid match transfer package');
    }
  };

  return (
    <div className="pb-16">
      <TopBar title="Share & Sync Match" subtitle={bundle?.match.title} onBack={() => goBack()} />

      <div className="mx-auto max-w-lg p-4 space-y-4">
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-emeraldDeep-700 dark:text-limeAccent-400" />
              <h3 className="font-bold text-sm">Mode A: Live Scoring Sync</h3>
            </div>
            <Badge tone={session.connectionStatus === 'connected' ? 'emerald' : 'neutral'}>
              {session.connectionStatus.toUpperCase()}
            </Badge>
          </div>
          <p className="text-xs text-slate-500">
            Single-writer architecture prevents concurrent split-brain edits. The active scorer hosts via local Wi-Fi /
            Wi-Fi Direct; viewers connect read-only via QR pairing.
          </p>

          <div className="rounded-xl bg-slate-50 dark:bg-navyDark-900 p-3 flex items-center justify-between text-xs">
            <span>This Device Role:</span>
            <Badge tone={isOwner ? 'lime' : 'amber'}>
              <ShieldCheck className="w-3 h-3" /> {isOwner ? 'Authoritative Scorer' : 'Read-Only Viewer'}
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {isOwner && (
              <Button
                variant="primary"
                onClick={async () => {
                  await startHosting(matchId);
                  navigate({ name: 'qr_pairing', matchId, initialMode: 'host' });
                }}
              >
                <QrCode className="w-4 h-4" /> Generate QR
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => navigate({ name: 'qr_pairing', matchId, initialMode: 'join' })}
            >
              <QrCode className="w-4 h-4" /> Scan / Join
            </Button>
          </div>

          {session.mode !== 'idle' && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <span className="text-slate-500">Last synced: {formatRelativeTime(session.lastSyncedAt)}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => navigate({ name: 'sync_status', matchId })}
                  className="font-bold text-emeraldDeep-700 dark:text-limeAccent-400"
                >
                  Sync Details
                </button>
                <button type="button" onClick={() => stopSync()} className="font-bold text-rose-600">
                  Stop
                </button>
              </div>
            </div>
          )}
        </Card>

        {isOwner && devices.filter((d) => d.role === 'viewer').length > 0 && (
          <Card className="p-4 space-y-2.5">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4" /> Transfer Scorer Ownership
            </h3>
            <p className="text-xs text-slate-500">
              Hand over live scoring control explicitly to a paired viewer device.
            </p>
            {devices
              .filter((d) => d.role === 'viewer')
              .map((d) => (
                <div key={d.deviceId} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-navyDark-900">
                  <div>
                    <p className="text-xs font-bold">{d.deviceName}</p>
                    <p className="text-[10px] text-slate-500 font-mono">{d.deviceId.slice(0, 12)}...</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await transferOwnership(matchId, d.deviceId);
                      showToast(`Ownership transferred to ${d.deviceName}`);
                      load();
                    }}
                  >
                    Hand Over
                  </Button>
                </div>
              ))}
          </Card>
        )}

        <Card className="p-4 space-y-3">
          <h3 className="font-bold text-sm">Mode B: Complete Match Transfer (JSON)</h3>
          <p className="text-xs text-slate-500">
            Export the full match (rules, squads, deliveries, wickets, DLS) as a checksummed JSON package so another
            device can continue scoring offline.
          </p>
          <Button variant="secondary" className="w-full" onClick={handleExportPackage}>
            <Download className="w-4 h-4" /> Export Match Package (.json)
          </Button>
          {transferJson && (
            <textarea
              readOnly
              rows={4}
              value={transferJson}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navyDark-900 p-2.5 text-[11px] font-mono"
            />
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <span className="block text-xs font-semibold">Import Match Transfer Package</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) f.text().then(setImportJson);
              }}
              className="block w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-emeraldDeep-50 file:text-emeraldDeep-800 file:font-semibold"
            />
            <textarea
              rows={3}
              value={importJson}
              onChange={(e) => setImportJson(e.target.value)}
              placeholder="Or paste match package JSON..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navyDark-900 p-2.5 text-[11px] font-mono"
            />
            <Button variant="outline" className="w-full" disabled={!importJson.trim()} onClick={handleImportPackage}>
              <Upload className="w-4 h-4" /> Validate & Import Match
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

