import { useState } from 'react';
import { Moon, Smartphone, Sparkles, Sun } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Button, Card, Input } from '../components/ui/Primitives';
import { useAppStore } from '../store/useAppStore';
import { useTeamStore } from '../store/useTeamStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { seedSampleTeamsIfEmpty } from '../db/seedData';

export function SettingsScreen() {
  const settings = useAppStore((s) => s.settings);
  const setTheme = useAppStore((s) => s.setTheme);
  const updateSetting = useAppStore((s) => s.updateSetting);
  const goBack = useAppStore((s) => s.goBack);
  const showToast = useAppStore((s) => s.showToast);
  const loadTeams = useTeamStore((s) => s.loadTeams);
  const loadPlayers = usePlayerStore((s) => s.loadPlayers);

  const [deviceName, setDeviceName] = useState(settings?.deviceName ?? 'Scorer Device');

  return (
    <div className="pb-16">
      <TopBar title="Settings" onBack={() => goBack()} />

      <div className="mx-auto max-w-lg p-4 space-y-4">
        <Card className="p-4 space-y-3">
          <h3 className="font-bold text-sm">Appearance</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`p-3 rounded-2xl border flex items-center justify-center gap-2 text-xs font-bold ${
                settings?.theme === 'light'
                  ? 'bg-emeraldDeep-800 text-white border-emeraldDeep-800'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              <Sun className="w-4 h-4" /> Light Mode
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`p-3 rounded-2xl border flex items-center justify-center gap-2 text-xs font-bold ${
                settings?.theme === 'dark'
                  ? 'bg-emeraldDeep-800 text-white border-emeraldDeep-800'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              <Moon className="w-4 h-4" /> Dark Mode
            </button>
          </div>
        </Card>

        <Card className="p-4 space-y-3">
          <h3 className="font-bold text-sm flex items-center gap-2">
            <Smartphone className="w-4 h-4" /> Device Identity & Scoring
          </h3>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <Input
                label="Local Device Name (for QR Pairing)"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
              />
            </div>
            <Button
              size="md"
              onClick={async () => {
                await updateSetting('device_name', deviceName.trim() || 'Scorer Device');
                showToast('Device name saved');
              }}
            >
              Save
            </Button>
          </div>
          <p className="text-[11px] text-slate-500 font-mono">Device UUID: {settings?.deviceId}</p>

          <label className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold">
            <span>Haptic Feedback on Scoring Taps</span>
            <input
              type="checkbox"
              checked={settings?.hapticsEnabled ?? true}
              onChange={(e) => updateSetting('haptics_enabled', e.target.checked ? 'true' : 'false')}
            />
          </label>
        </Card>

        <Card className="p-4 space-y-3">
          <h3 className="font-bold text-sm">Offline Data & Documentation</h3>
          <Button
            variant="outline"
            className="w-full"
            onClick={async () => {
              const seeded = await seedSampleTeamsIfEmpty();
              await loadTeams();
              await loadPlayers();
              showToast(seeded ? 'Added 2 sample clubs (22 players)' : 'Sample teams already exist');
            }}
          >
            <Sparkles className="w-4 h-4" /> Seed Starter Clubs (If Empty)
          </Button>
          <div className="text-[11px] text-slate-500 space-y-1.5 pt-1">
            <p>
              <strong>DLS Rain Rules:</strong> Uses published ICC D/L Standard Edition (G50=245) table with External
              Official Target override option.
            </p>
            <p>
              <strong>Local Sync Transport:</strong> Native Android supports embedded LAN WebSocket + NSD + Wi-Fi Direct
              via LocalSyncPlugin; Web browsers support LAN WebSocket client, BroadcastChannel, and JSON Match
              Transfer.
            </p>
          </div>
        </Card>

        <Card className="p-4 text-center space-y-1">
          <p className="text-xs font-extrabold text-emeraldDeep-800 dark:text-limeAccent-400">
            CricPulse Offline Cricket Scorer
          </p>
          <p className="text-[11px] font-semibold text-slate-500">Developed by Bala</p>
        </Card>
      </div>
    </div>
  );
}

