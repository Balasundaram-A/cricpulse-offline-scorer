import React, { useEffect, useState } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { Avatar, Button, Card, Input } from '../components/ui/Primitives';
import { useTeamStore } from '../store/useTeamStore';
import { useAppStore } from '../store/useAppStore';

const TEAM_COLORS = [
  '#0f2557',
  '#0b1220',
  '#1d4ed8',
  '#b91c1c',
  '#7c3aed',
  '#d97706',
  '#0f766e',
  '#be185d',
];

export function CreateTeamScreen({ teamId }: { teamId?: string }) {
  const teams = useTeamStore((s) => s.teams);
  const createTeam = useTeamStore((s) => s.createTeam);
  const updateTeam = useTeamStore((s) => s.updateTeam);
  const goBack = useAppStore((s) => s.goBack);
  const showToast = useAppStore((s) => s.showToast);

  const existing = teams.find((t) => t.id === teamId);

  const [name, setName] = useState(existing?.name ?? '');
  const [shortName, setShortName] = useState(existing?.shortName ?? '');
  const [color, setColor] = useState(existing?.color ?? TEAM_COLORS[0]);
  const [logoData, setLogoData] = useState<string | null>(existing?.logoData ?? null);
  const [homeGround, setHomeGround] = useState(existing?.homeGround ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!existing && name && !shortName) {
      const auto = name
        .trim()
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 3);
      if (auto.length >= 2) {
        setShortName(auto);
      }
    }
  }, [name, existing, shortName]);

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setLogoData(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Team name is required.');
      return;
    }
    const cleanShort = (shortName.trim() || name.trim().slice(0, 3)).toUpperCase().slice(0, 6);
    setSaving(true);
    try {
      if (existing) {
        await updateTeam({
          id: existing.id,
          name,
          shortName: cleanShort,
          color,
          logoData,
          homeGround,
          description,
        });
        showToast('Team updated');
      } else {
        await createTeam({
          name,
          shortName: cleanShort,
          color,
          logoData,
          homeGround,
          description,
        });
        showToast('Team created');
      }
      goBack();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pb-12">
      <TopBar title={existing ? 'Edit Team' : 'Create Team'} onBack={() => goBack()} />

      <form onSubmit={handleSubmit} className="mx-auto max-w-lg p-4 space-y-4">
        <Card className="p-5 flex items-center gap-4">
          <Avatar name={shortName || name || 'TM'} image={logoData} color={color} size="xl" />
          <div className="space-y-2 flex-1">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Team Logo / Crest</p>
            <div className="flex flex-wrap gap-2">
              <label className="cursor-pointer inline-flex items-center px-3 py-1.5 rounded-xl bg-emeraldDeep-50 dark:bg-emeraldDeep-900/40 text-emeraldDeep-800 dark:text-limeAccent-400 text-xs font-bold">
                Upload Image
                <input type="file" accept="image/*" onChange={handleLogoFile} className="hidden" />
              </label>
              {logoData && (
                <button
                  type="button"
                  onClick={() => setLogoData(null)}
                  className="text-xs text-rose-600 font-semibold px-2"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        </Card>

        <Card className="p-4 space-y-4">
          <Input
            label="Team Name *"
            placeholder="e.g. Emerald Strikers"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={error ?? undefined}
          />
          <Input
            label="Short Name (2–6 chars) *"
            placeholder="e.g. EMS"
            maxLength={6}
            value={shortName}
            onChange={(e) => setShortName(e.target.value.toUpperCase())}
          />

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Team Jersey Color</span>
            <div className="flex flex-wrap gap-2.5">
              {TEAM_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Color ${c}`}
                  style={{ backgroundColor: c }}
                  className={`w-9 h-9 rounded-xl transition-transform ${
                    color === c ? 'ring-2 ring-offset-2 ring-limeAccent-400 scale-110' : ''
                  }`}
                />
              ))}
            </div>
          </div>

          <Input
            label="Home Ground (optional)"
            placeholder="e.g. Central Oval"
            value={homeGround}
            onChange={(e) => setHomeGround(e.target.value)}
          />

          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Description (optional)
            </span>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Club bio, captain notes, or league group..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-navyDark-900 px-3.5 py-2.5 text-sm"
            />
          </label>
        </Card>

        <Button type="submit" size="xl" className="w-full" disabled={saving}>
          {saving ? 'Saving...' : existing ? 'Save Team Changes' : 'Create Team'}
        </Button>
      </form>
    </div>
  );
}

