import { useMemo, useState } from 'react';
import { Plus, Search, Shield, Users, MapPin, Upload } from 'lucide-react';
import { useTeamStore } from '../store/useTeamStore';
import { useAppStore } from '../store/useAppStore';
import { TopBar } from '../components/layout/TopBar';
import { Avatar, Badge, BottomSheet, Button, Card, EmptyState, Input } from '../components/ui/Primitives';

export function TeamsScreen() {
  const teams = useTeamStore((s) => s.teams);
  const importSquadJson = useTeamStore((s) => s.importSquadJson);
  const navigate = useAppStore((s) => s.navigate);
  const showToast = useAppStore((s) => s.showToast);

  const [query, setQuery] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importJson, setImportJson] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.shortName.toLowerCase().includes(q) ||
        (t.homeGround ?? '').toLowerCase().includes(q)
    );
  }, [teams, query]);

  const handleImport = async () => {
    setImportError(null);
    try {
      const res = await importSquadJson(importJson);
      setImportOpen(false);
      setImportJson('');
      showToast(`Imported squad with ${res.importedPlayers} players`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid squad JSON package');
    }
  };

  return (
    <div className="pb-24">
      <TopBar
        title="Teams & Squads"
        subtitle={`${teams.length} registered clubs`}
        rightAction={
          <div className="flex gap-1.5">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="w-3.5 h-3.5" /> Import
            </Button>
            <Button size="sm" variant="primary" onClick={() => navigate({ name: 'team_create' })}>
              <Plus className="w-3.5 h-3.5" /> New
            </Button>
          </div>
        }
      />

      <div className="mx-auto max-w-lg p-4 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <Input
            placeholder="Search teams, short code, or home ground..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Shield className="w-7 h-7" />}
            title="No Teams Yet"
            description="Create your cricket club or import a squad JSON file to start organizing matches."
            action={
              <Button onClick={() => navigate({ name: 'team_create' })}>
                <Plus className="w-4 h-4" /> Create First Team
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((team) => {
              const xiCount = team.players.filter((p) => p.isPlayingXiDefault).length;
              return (
                <Card
                  key={team.id}
                  onClick={() => navigate({ name: 'team_detail', teamId: team.id })}
                  className="p-4 flex items-center gap-3.5"
                >
                  <Avatar name={team.shortName} image={team.logoData} color={team.color} size="lg" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900 dark:text-white truncate">{team.name}</h3>
                      <Badge tone="neutral">{team.shortName}</Badge>
                    </div>
                    {team.homeGround && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="w-3 h-3 shrink-0" /> {team.homeGround}
                      </p>
                    )}
                    <div className="flex items-center gap-2 mt-2">
                      <Badge tone="emerald">
                        <Users className="w-3 h-3" /> {team.players.length} Players
                      </Badge>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {xiCount} Playing XI
                      </span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <BottomSheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Team Squad"
        subtitle="Paste a CricPulse squad JSON file or upload from device"
      >
        <div className="space-y-3">
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              file.text().then(setImportJson);
            }}
            className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-emeraldDeep-50 file:text-emeraldDeep-800 file:font-semibold"
          />
          <textarea
            rows={6}
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            placeholder='{"schemaVersion": 1, "kind": "cricpulse_squad", ...}'
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-navyDark-900 p-3 text-xs font-mono"
          />
          {importError && <p className="text-xs text-rose-600 font-medium">{importError}</p>}
          <Button className="w-full" onClick={handleImport} disabled={!importJson.trim()}>
            Validate & Import Squad
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
}

