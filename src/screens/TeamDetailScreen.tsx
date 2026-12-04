import { useState } from 'react';
import {
  ArrowRightLeft,
  BarChart3,
  CheckCircle2,
  Download,
  Edit3,
  MapPin,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Avatar, Badge, BottomSheet, Button, Card, ConfirmDialog, Select } from '../components/ui/Primitives';
import { useTeamStore } from '../store/useTeamStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useAppStore } from '../store/useAppStore';
import { PLAYING_ROLE_LABELS } from '../engine/constants';
import { teamRepo } from '../db/repositories/teamRepo';

export function TeamDetailScreen({ teamId }: { teamId: string }) {
  const teams = useTeamStore((s) => s.teams);
  const allPlayers = usePlayerStore((s) => s.players);
  const loadPlayers = usePlayerStore((s) => s.loadPlayers);
  const addPlayerToTeam = useTeamStore((s) => s.addPlayerToTeam);
  const removePlayerFromTeam = useTeamStore((s) => s.removePlayerFromTeam);
  const setPlayerDefaultXi = useTeamStore((s) => s.setPlayerDefaultXi);
  const transferPlayer = useTeamStore((s) => s.transferPlayer);
  const deleteTeam = useTeamStore((s) => s.deleteTeam);

  const navigate = useAppStore((s) => s.navigate);
  const goBack = useAppStore((s) => s.goBack);
  const showToast = useAppStore((s) => s.showToast);

  const [addExistingOpen, setAddExistingOpen] = useState(false);
  const [transferTarget, setTransferTarget] = useState<{ playerId: string; playerName: string } | null>(null);
  const [destTeamId, setDestTeamId] = useState('');
  const [keepInOld, setKeepInOld] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportText, setExportText] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const team = teams.find((t) => t.id === teamId);
  if (!team) {
    return (
      <div className="p-6 text-center">
        <p className="text-sm text-slate-500">Team not found.</p>
        <Button className="mt-4" onClick={() => goBack()}>
          Back
        </Button>
      </div>
    );
  }

  const squadIds = new Set(team.players.map((p) => p.id));
  const poolPlayers = allPlayers.filter((p) => !squadIds.has(p.id));
  const otherTeams = teams.filter((t) => t.id !== team.id);
  const playingXi = team.players.filter((p) => p.isPlayingXiDefault);
  const subs = team.players.filter((p) => !p.isPlayingXiDefault);

  const handleExport = async () => {
    const pkg = await teamRepo.exportSquadJson(team.id);
    setExportText(JSON.stringify(pkg, null, 2));
    setExportOpen(true);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([exportText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${team.shortName.toLowerCase()}-squad.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Squad JSON exported');
  };

  const handleTransfer = async () => {
    if (!transferTarget || !destTeamId) return;
    await transferPlayer(transferTarget.playerId, team.id, destTeamId, keepInOld);
    await loadPlayers();
    setTransferTarget(null);
    showToast(keepInOld ? 'Player added to target squad' : 'Player transferred');
  };

  return (
    <div className="pb-16">
      <TopBar
        title={team.name}
        subtitle={`${team.players.length} squad players`}
        onBack={() => goBack()}
        rightAction={
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => navigate({ name: 'team_create', teamId: team.id })}
              aria-label="Edit Team"
              className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete Team"
              className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        }
      />

      <div className="mx-auto max-w-lg p-4 space-y-4">
        <Card className="p-4 flex items-center gap-4">
          <Avatar name={team.shortName} image={team.logoData} color={team.color} size="xl" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white truncate">{team.name}</h2>
              <Badge tone="navy">{team.shortName}</Badge>
            </div>
            {team.homeGround && (
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-1">
                <MapPin className="w-3.5 h-3.5" /> {team.homeGround}
              </p>
            )}
            {team.description && <p className="text-xs text-slate-500 mt-1 line-clamp-2">{team.description}</p>}
          </div>
        </Card>

        <div className="grid grid-cols-3 gap-2">
          <Button
            size="sm"
            variant="primary"
            onClick={() => navigate({ name: 'player_create', preselectTeamId: team.id })}
          >
            <Plus className="w-3.5 h-3.5" /> New Player
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAddExistingOpen(true)}>
            <UserPlus className="w-3.5 h-3.5" /> Add Existing
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate({ name: 'team_stats', teamId: team.id })}>
            <BarChart3 className="w-3.5 h-3.5" /> Stats
          </Button>
        </div>

        <div className="flex justify-between items-center pt-1">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Default Playing XI ({playingXi.length})
          </h3>
          <Button size="sm" variant="ghost" onClick={handleExport}>
            <Download className="w-3.5 h-3.5" /> Export Squad
          </Button>
        </div>

        <div className="space-y-2">
          {playingXi.map((p) => (
            <Card key={p.id} className="p-3 flex items-center gap-3">
              <div
                onClick={() => navigate({ name: 'player_profile', playerId: p.id })}
                className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
              >
                <Avatar name={p.fullName} image={p.profileImage} color={team.color} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-900 dark:text-white truncate">{p.fullName}</span>
                    {p.jerseyNumber !== null && <span className="text-[11px] font-mono text-slate-400">#{p.jerseyNumber}</span>}
                  </div>
                  <p className="text-[11px] text-slate-500">{PLAYING_ROLE_LABELS[p.playingRole]}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setPlayerDefaultXi(team.id, p.id, false)}
                  className="px-2 py-1 rounded-lg bg-emeraldDeep-50 dark:bg-emeraldDeep-900/40 text-emeraldDeep-800 dark:text-limeAccent-400 text-[11px] font-bold"
                >
                  XI
                </button>
                {otherTeams.length > 0 && (
                  <button
                    type="button"
                    aria-label={`Transfer ${p.fullName}`}
                    onClick={() => {
                      setTransferTarget({ playerId: p.id, playerName: p.fullName });
                      setDestTeamId(otherTeams[0].id);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ArrowRightLeft className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${p.fullName}`}
                  onClick={async () => {
                    await removePlayerFromTeam(team.id, p.id);
                    await loadPlayers();
                    showToast('Removed from squad');
                  }}
                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </Card>
          ))}
        </div>

        {subs.length > 0 && (
          <>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 pt-2">
              Substitutes & Bench ({subs.length})
            </h3>
            <div className="space-y-2">
              {subs.map((p) => (
                <Card key={p.id} className="p-3 flex items-center gap-3 opacity-85">
                  <div
                    onClick={() => navigate({ name: 'player_profile', playerId: p.id })}
                    className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                  >
                    <Avatar name={p.fullName} image={p.profileImage} color="#475569" size="sm" />
                    <div className="min-w-0">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate block">
                        {p.fullName}
                      </span>
                      <p className="text-[11px] text-slate-500">{PLAYING_ROLE_LABELS[p.playingRole]}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPlayerDefaultXi(team.id, p.id, true)}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold"
                  >
                    Move to XI
                  </button>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>

      <BottomSheet
        open={addExistingOpen}
        onClose={() => setAddExistingOpen(false)}
        title="Add Existing Player"
        subtitle="Reuse players already registered in your local database"
      >
        <div className="space-y-2 max-h-72 overflow-y-auto">
          {poolPlayers.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">
              All registered players are already in this squad.
            </p>
          ) : (
            poolPlayers.map((p) => (
              <Card
                key={p.id}
                onClick={async () => {
                  await addPlayerToTeam(team.id, p.id, true);
                  await loadPlayers();
                  setAddExistingOpen(false);
                  showToast(`${p.fullName} added to ${team.shortName}`);
                }}
                className="p-3 flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <Avatar name={p.fullName} image={p.profileImage} size="sm" />
                  <div>
                    <p className="text-sm font-bold">{p.fullName}</p>
                    <p className="text-[11px] text-slate-500">{PLAYING_ROLE_LABELS[p.playingRole]}</p>
                  </div>
                </div>
                <CheckCircle2 className="w-5 h-5 text-emeraldDeep-600" />
              </Card>
            ))
          )}
        </div>
      </BottomSheet>

      <BottomSheet
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title={`Transfer ${transferTarget?.playerName ?? ''}`}
        subtitle="Move or share player with another club"
      >
        <div className="space-y-4">
          <Select label="Destination Team" value={destTeamId} onChange={(e) => setDestTeamId(e.target.value)}>
            {otherTeams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.shortName})
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={keepInOld}
              onChange={(e) => setKeepInOld(e.target.checked)}
              className="rounded border-slate-300"
            />
            Keep player in {team.shortName} as well (dual registration)
          </label>
          <Button className="w-full" onClick={handleTransfer}>
            Confirm Transfer
          </Button>
        </div>
      </BottomSheet>

      <BottomSheet open={exportOpen} onClose={() => setExportOpen(false)} title="Export Squad JSON">
        <div className="space-y-3">
          <textarea
            readOnly
            rows={7}
            value={exportText}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navyDark-900 p-3 text-xs font-mono"
          />
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                navigator.clipboard?.writeText(exportText);
                showToast('Copied squad JSON');
              }}
            >
              Copy JSON
            </Button>
            <Button className="flex-1" onClick={handleDownloadJson}>
              Download .json
            </Button>
          </div>
        </div>
      </BottomSheet>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete Team?"
        message={`This removes ${team.name} from your clubs list. Past match snapshots stay preserved in match history.`}
        confirmLabel="Delete Team"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteTeam(team.id);
          setConfirmDelete(false);
          showToast('Team deleted');
          goBack();
        }}
      />
    </div>
  );
}

