import { ChevronRight, DatabaseBackup, QrCode, Radio, Settings, ShieldCheck } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Card } from '../components/ui/Primitives';
import { useAppStore } from '../store/useAppStore';

export function MoreScreen() {
  const navigate = useAppStore((s) => s.navigate);
  const settings = useAppStore((s) => s.settings);

  const items = [
    {
      icon: QrCode,
      title: 'Join Match via QR Pairing',
      subtitle: 'Pair with a live scorer over local Wi-Fi or Wi-Fi Direct',
      onClick: () => navigate({ name: 'qr_pairing', initialMode: 'join' }),
    },
    {
      icon: Radio,
      title: 'Sync Status & Paired Devices',
      subtitle: 'Check live sync connections and transfer history',
      onClick: () => navigate({ name: 'sync_status' }),
    },
    {
      icon: DatabaseBackup,
      title: 'Backup & Restore (SQLite / JSON)',
      subtitle: 'Export full app database or restore from backup file',
      onClick: () => navigate({ name: 'backup_restore' }),
    },
    {
      icon: Settings,
      title: 'Settings & Preferences',
      subtitle: 'Theme, haptics, device identity, and offline rules docs',
      onClick: () => navigate({ name: 'settings' }),
    },
  ];

  return (
    <div className="pb-24">
      <TopBar title="More & Tools" subtitle="Offline Storage & Peer Sync" />
      <div className="mx-auto max-w-lg p-4 space-y-3">
        <Card className="p-4 bg-gradient-to-r from-emeraldDeep-700 via-emeraldDeep-800 to-navyDark-900 text-white border-0 flex items-center gap-3">
          <ShieldCheck className="w-8 h-8 text-limeAccent-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-extrabold text-sm">100% Local-First Architecture</h2>
            <p className="text-[11px] text-sky-100/80 truncate">
              Device: {settings?.deviceName ?? 'Scorer'} • ID: {settings?.deviceId.slice(0, 8)}...
            </p>
          </div>
        </Card>

        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title} onClick={item.onClick} className="p-4 flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emeraldDeep-50 dark:bg-emeraldDeep-900/40 text-emeraldDeep-800 dark:text-limeAccent-400 flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-sm">{item.title}</h3>
                <p className="text-xs text-slate-500">{item.subtitle}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </Card>
          );
        })}

        <p className="pt-4 text-center text-xs font-bold text-slate-400 dark:text-slate-500">
          CricPulse Offline Scorer v1.0 • Developed by Bala
        </p>
      </div>
    </div>
  );
}

