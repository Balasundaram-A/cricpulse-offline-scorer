import React, { useState } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { Avatar, Button, Card, ConfirmDialog, Input, Select } from '../components/ui/Primitives';
import { usePlayerStore } from '../store/usePlayerStore';
import { useTeamStore } from '../store/useTeamStore';
import { useAppStore } from '../store/useAppStore';
import {
  BATTING_STYLE_LABELS,
  BOWLING_STYLE_LABELS,
  PLAYING_ROLE_LABELS,
} from '../engine/constants';
import type { BattingStyle, BowlingStyle, PlayingRole } from '../engine/types';
import { Trash2 } from 'lucide-react';

export function CreatePlayerScreen({
  playerId,
  preselectTeamId,
}: {
  playerId?: string;
  preselectTeamId?: string;
}) {
  const players = usePlayerStore((s) => s.players);
  const createPlayer = usePlayerStore((s) => s.createPlayer);
  const updatePlayer = usePlayerStore((s) => s.updatePlayer);
  const deletePlayer = usePlayerStore((s) => s.deletePlayer);
  const teams = useTeamStore((s) => s.teams);
  const loadTeams = useTeamStore((s) => s.loadTeams);
  const goBack = useAppStore((s) => s.goBack);
  const showToast = useAppStore((s) => s.showToast);

  const existing = players.find((p) => p.id === playerId);

  const [fullName, setFullName] = useState(existing?.fullName ?? '');
  const [profileImage, setProfileImage] = useState<string | null>(existing?.profileImage ?? null);
  const [jerseyNumber, setJerseyNumber] = useState(
    existing?.jerseyNumber !== null && existing?.jerseyNumber !== undefined ? String(existing.jerseyNumber) : ''
  );
  const [battingStyle, setBattingStyle] = useState<BattingStyle>(existing?.battingStyle ?? 'right_hand');
  const [bowlingStyle, setBowlingStyle] = useState<BowlingStyle>(existing?.bowlingStyle ?? 'right_arm_medium');
  const [playingRole, setPlayingRole] = useState<PlayingRole>(existing?.playingRole ?? 'batsman');
  const [dateOfBirth, setDateOfBirth] = useState(existing?.dateOfBirth ?? '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [teamId, setTeamId] = useState(preselectTeamId ?? teams[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setProfileImage(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Player full name is required.');
      return;
    }
    const parsedJersey = jerseyNumber.trim() ? Number.parseInt(jerseyNumber.trim(), 10) : null;

    if (existing) {
      await updatePlayer({
        id: existing.id,
        fullName,
        profileImage,
        jerseyNumber: Number.isNaN(parsedJersey) ? null : parsedJersey,
        battingStyle,
        bowlingStyle,
        playingRole,
        dateOfBirth: dateOfBirth || null,
        notes,
      });
      await loadTeams();
      showToast('Player updated');
    } else {
      await createPlayer({
        fullName,
        profileImage,
        jerseyNumber: Number.isNaN(parsedJersey) ? null : parsedJersey,
        battingStyle,
        bowlingStyle,
        playingRole,
        dateOfBirth: dateOfBirth || null,
        notes,
        teamId: teamId || null,
      });
      await loadTeams();
      showToast('Player created');
    }
    goBack();
  };

  return (
    <div className="pb-16">
      <TopBar
        title={existing ? 'Edit Player' : 'New Player'}
        onBack={() => goBack()}
        rightAction={
          existing && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete player"
              className="p-2 rounded-xl text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )
        }
      />

      <form onSubmit={handleSave} className="mx-auto max-w-lg p-4 space-y-4">
        <Card className="p-4 flex items-center gap-4">
          <Avatar name={fullName || 'PL'} image={profileImage} size="xl" />
          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Profile Photo</p>
            <div className="flex gap-2">
              <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-emeraldDeep-50 dark:bg-emeraldDeep-900/40 text-emeraldDeep-800 dark:text-limeAccent-400 text-xs font-bold">
                Choose Photo
                <input type="file" accept="image/*" onChange={handleImage} className="hidden" />
              </label>
              {profileImage && (
                <button type="button" onClick={() => setProfileImage(null)} className="text-xs text-rose-600">
                  Clear
                </button>
              )}
            </div>
          </div>
        </Card>

        <Card className="p-4 space-y-4">
          <Input
            label="Full Name *"
            placeholder="e.g. Aarav Kulkarni"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={error ?? undefined}
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Jersey Number"
              type="number"
              min={0}
              max={999}
              placeholder="18"
              value={jerseyNumber}
              onChange={(e) => setJerseyNumber(e.target.value)}
            />
            <Select
              label="Playing Role"
              value={playingRole}
              onChange={(e) => setPlayingRole(e.target.value as PlayingRole)}
            >
              {Object.entries(PLAYING_ROLE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </div>

          <Select
            label="Batting Style"
            value={battingStyle}
            onChange={(e) => setBattingStyle(e.target.value as BattingStyle)}
          >
            {Object.entries(BATTING_STYLE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>

          <Select
            label="Bowling Style"
            value={bowlingStyle}
            onChange={(e) => setBowlingStyle(e.target.value as BowlingStyle)}
          >
            {Object.entries(BOWLING_STYLE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>

          {!existing && teams.length > 0 && (
            <Select label="Assign to Team (optional)" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
              <option value="">Free Agent / No Team</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.shortName})
                </option>
              ))}
            </Select>
          )}

          <Input
            label="Date of Birth (optional)"
            type="date"
            value={dateOfBirth}
            onChange={(e) => setDateOfBirth(e.target.value)}
          />

          <label className="block space-y-1.5">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Player Notes</span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opening batter, death overs yorker specialist, etc."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-navyDark-900 px-3.5 py-2.5 text-sm"
            />
          </label>
        </Card>

        <Button type="submit" size="xl" className="w-full">
          {existing ? 'Save Player Changes' : 'Create Player'}
        </Button>
      </form>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete Player?"
        message="This removes the player profile from squads. Past match scorecards keep their snapshot name."
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (existing) {
            await deletePlayer(existing.id);
            await loadTeams();
            showToast('Player deleted');
            goBack();
          }
        }}
      />
    </div>
  );
}

