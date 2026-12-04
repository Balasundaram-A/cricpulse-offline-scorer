import { useEffect, useState } from 'react';
import { CheckCircle2, Database, Download, Upload } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Button, Card, ConfirmDialog } from '../components/ui/Primitives';
import { backupManager } from '../db/backupManager';
import { useAppStore } from '../store/useAppStore';
import { useTeamStore } from '../store/useTeamStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useMatchStore } from '../store/useMatchStore';

export function BackupRestoreScreen() {
  const goBack = useAppStore((s) => s.goBack);
  const showToast = useAppStore((s) => s.showToast);
  const loadTeams = useTeamStore((s) => s.loadTeams);
  const loadPlayers = usePlayerStore((s) => s.loadPlayers);
  const loadMatches = useMatchStore((s) => s.loadMatches);

  const [stats, setStats] = useState<{
    teams: number;
    players: number;
    matches: number;
    deliveries: number;
    driverName: string;
  } | null>(null);
  const [restoreJson, setRestoreJson] = useState('');
  const [validatedSummary, setValidatedSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const refreshStats = () => {
    backupManager.getStorageStats().then(setStats);
  };

  useEffect(() => {
    refreshStats();
  }, []);

  const handleExportJson = async () => {
    const pkg = await backupManager.exportFullBackupJson();
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cricpulse-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Full JSON backup downloaded');
  };

  const handleExportSqlite = async () => {
    const bytes = await backupManager.exportSqliteBinary();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: 'application/x-sqlite3' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cricpulse-db-${new Date().toISOString().slice(0, 10)}.sqlite`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('SQLite database file exported');
  };

  const handleValidate = async () => {
    setError(null);
    setValidatedSummary(null);
    try {
      const pkg = await backupManager.validateBackupJson(restoreJson);
      setValidatedSummary(
        `Valid backup (${pkg.data.teams.length} teams, ${pkg.data.players.length} players, ${pkg.data.matches.length} matches)`
      );
      setConfirmOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid backup file');
    }
  };

  const handleConfirmRestore = async () => {
    const res = await backupManager.restoreFullBackupJson(restoreJson);
    await Promise.all([loadTeams(), loadPlayers(), loadMatches()]);
    refreshStats();
    setConfirmOpen(false);
    setRestoreJson('');
    setValidatedSummary(null);
    showToast(`Restored ${res.restoredTeams} teams and ${res.restoredMatches} matches`);
  };

  return (
    <div className="pb-16">
      <TopBar title="Backup & Restore" subtitle="Local SQLite Data Management" onBack={() => goBack()} />

      <div className="mx-auto max-w-lg p-4 space-y-4">
        {stats && (
          <Card className="p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Database className="w-4 h-4" /> SQLite Engine ({stats.driverName})
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center pt-1">
              {[
                ['Teams', stats.teams],
                ['Players', stats.players],
                ['Matches', stats.matches],
                ['Balls', stats.deliveries],
              ].map(([k, v]) => (
                <div key={String(k)} className="p-2 rounded-xl bg-slate-50 dark:bg-navyDark-900">
                  <div className="text-base font-black">{v}</div>
                  <div className="text-[10px] text-slate-500">{k}</div>
                </div>
              ))}
            </div>
          </Card>
        )}

        <Card className="p-4 space-y-3">
          <h3 className="font-bold text-sm">Export Local Backup</h3>
          <p className="text-xs text-slate-500">
            Save a complete checksummed JSON backup or raw SQLite binary snapshot locally on your device.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <Button variant="primary" onClick={handleExportJson}>
              <Download className="w-4 h-4" /> JSON Backup
            </Button>
            <Button variant="outline" onClick={handleExportSqlite}>
              <Download className="w-4 h-4" /> .sqlite DB
            </Button>
          </div>
        </Card>

        <Card className="p-4 space-y-3">
          <h3 className="font-bold text-sm">Restore From Backup</h3>
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) f.text().then(setRestoreJson);
            }}
            className="block w-full text-xs text-slate-500"
          />
          <textarea
            rows={5}
            value={restoreJson}
            onChange={(e) => setRestoreJson(e.target.value)}
            placeholder="Paste CricPulse full backup JSON..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navyDark-900 p-3 text-xs font-mono"
          />
          {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
          {validatedSummary && (
            <p className="text-xs text-emeraldDeep-700 dark:text-limeAccent-400 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" /> {validatedSummary}
            </p>
          )}
          <Button variant="secondary" className="w-full" disabled={!restoreJson.trim()} onClick={handleValidate}>
            <Upload className="w-4 h-4" /> Validate & Restore Backup
          </Button>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Restore Full Backup?"
        message={`${validatedSummary ?? ''}. This replaces current local database contents atomically inside a transaction.`}
        confirmLabel="Restore Data"
        danger
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmRestore}
      />
    </div>
  );
}

