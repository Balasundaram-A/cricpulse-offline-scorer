import { useMemo, useState } from 'react';
import { Check, ChevronRight, Crown, Plus, Shield, Sliders, Users } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Avatar, Badge, Button, Card, Input, Select } from '../components/ui/Primitives';
import { useTeamStore } from '../store/useTeamStore';
import { useMatchStore } from '../store/useMatchStore';
import { useAppStore } from '../store/useAppStore';
import {
  BALL_TYPE_LABELS,
  MATCH_TYPE_LABELS,
  PLAYING_ROLE_LABELS,
  createRulesPreset,
} from '../engine/constants';
import type { BallType, MatchFormat, MatchRules, MatchType, PowerplayPeriod } from '../engine/types';
import type { TeamWithRoster } from '../db/types';
import { generateId } from '../utils/id';

const FORMATS: MatchFormat[] = ['T10', 'T20', 'T25', 'T30', 'ODI', 'TEST', 'CUSTOM'];

export function MatchWizardScreen() {
  const teams = useTeamStore((s) => s.teams);
  const createMatch = useMatchStore((s) => s.createMatch);
  const settings = useAppStore((s) => s.settings);
  const goBack = useAppStore((s) => s.goBack);
  const replaceRoute = useAppStore((s) => s.replaceRoute);
  const navigate = useAppStore((s) => s.navigate);
  const showToast = useAppStore((s) => s.showToast);

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Match Info
  const [title, setTitle] = useState('');
  const [tournamentName, setTournamentName] = useState('');
  const [matchDate, setMatchDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [venue, setVenue] = useState('Central Turf Ground');
  const [format, setFormat] = useState<MatchFormat>('T20');
  const [customOversInput, setCustomOversInput] = useState('12');
  const [customOversError, setCustomOversError] = useState<string | null>(null);
  const [ballType, setBallType] = useState<BallType>('leather_white');
  const [matchType, setMatchType] = useState<MatchType>('friendly');

  // Step 2: Teams & Playing Squad
  const [teamAId, setTeamAId] = useState(teams[0]?.id ?? '');
  const [teamBId, setTeamBId] = useState(teams[1]?.id ?? '');

  const teamA = useMemo(() => teams.find((t) => t.id === teamAId) ?? null, [teams, teamAId]);
  const teamB = useMemo(() => teams.find((t) => t.id === teamBId) ?? null, [teams, teamBId]);

  const [playingAIds, setPlayingAIds] = useState<string[]>(() =>
    (teams[0]?.players ?? []).filter((p) => p.isPlayingXiDefault).map((p) => p.id)
  );
  const [playingBIds, setPlayingBIds] = useState<string[]>(() =>
    (teams[1]?.players ?? []).filter((p) => p.isPlayingXiDefault).map((p) => p.id)
  );
  const [captainAId, setCaptainAId] = useState<string>(teams[0]?.players[0]?.id ?? '');
  const [wkAId, setWkAId] = useState<string>(
    teams[0]?.players.find((p) => p.playingRole === 'wicketkeeper')?.id ?? teams[0]?.players[1]?.id ?? ''
  );
  const [captainBId, setCaptainBId] = useState<string>(teams[1]?.players[0]?.id ?? '');
  const [wkBId, setWkBId] = useState<string>(
    teams[1]?.players.find((p) => p.playingRole === 'wicketkeeper')?.id ?? teams[1]?.players[1]?.id ?? ''
  );

  // Step 3: Rules
  const [rules, setRules] = useState<MatchRules>(() => createRulesPreset('T20', 11));
  const [creating, setCreating] = useState(false);

  const syncTeamDefaults = (side: 'A' | 'B', team: TeamWithRoster | undefined) => {
    if (!team) return;
    const defaults = team.players.filter((p) => p.isPlayingXiDefault).map((p) => p.id);
    const active = defaults.length >= 2 ? defaults : team.players.map((p) => p.id);
    const cap = active[0] ?? '';
    const wk = team.players.find((p) => active.includes(p.id) && p.playingRole === 'wicketkeeper')?.id ?? active[1] ?? '';
    if (side === 'A') {
      setPlayingAIds(active);
      setCaptainAId(cap);
      setWkAId(wk);
    } else {
      setPlayingBIds(active);
      setCaptainBId(cap);
      setWkBId(wk);
    }
  };

  const parsedCustomOvers = Number.parseInt(customOversInput.trim(), 10);
  const isCustomOversValid =
    customOversInput.trim() !== '' &&
    /^\d+$/.test(customOversInput.trim()) &&
    parsedCustomOvers >= 1 &&
    parsedCustomOvers <= 200;

  const applyFormatPreset = (
    nextFormat: MatchFormat,
    nextCustomOvers = isCustomOversValid ? parsedCustomOvers : 12
  ) => {
    setFormat(nextFormat);
    setCustomOversError(null);
    const count = Math.max(2, Math.min(playingAIds.length || 11, playingBIds.length || 11));
    setRules(createRulesPreset(nextFormat, count, nextCustomOvers));
  };

  const handleStep1Next = () => {
    if (format === 'CUSTOM' && !isCustomOversValid) {
      setCustomOversError('Please enter custom overs (1–200)');
      showToast('Enter custom overs before continuing');
      return;
    }
    setCustomOversError(null);
    setStep(2);
  };

  const togglePlaying = (side: 'A' | 'B', playerId: string) => {
    if (side === 'A') {
      setPlayingAIds((prev) =>
        prev.includes(playerId) ? prev.filter((id) => id !== playerId) : [...prev, playerId]
      );
    } else {
      setPlayingBIds((prev) =>
        prev.includes(playerId) ? prev.filter((id) => id !== playerId) : [...prev, playerId]
      );
    }
  };

  const goToStep3 = () => {
    if (!teamA || !teamB || teamA.id === teamB.id) {
      showToast('Select two distinct teams');
      return;
    }
    if (playingAIds.length < 2 || playingBIds.length < 2) {
      showToast('Each side needs at least 2 playing players');
      return;
    }
    const minCount = Math.min(playingAIds.length, playingBIds.length);
    setRules((prev) => ({
      ...prev,
      maxWickets: Math.max(1, minCount - 1),
      superOverMaxWickets: Math.min(2, Math.max(1, minCount - 1)),
    }));
    setStep(3);
  };

  const handleFinish = async (proceedToToss: boolean) => {
    if (!teamA || !teamB) return;
    setCreating(true);
    try {
      const matchTitle = title.trim() || `${teamA.shortName} vs ${teamB.shortName}`;
      const buildPlayers = (team: TeamWithRoster, activeIds: string[]) => {
        const activeSet = new Set(activeIds);
        return team.players.map((p, idx) => ({
          playerId: p.id,
          fullName: p.fullName,
          jerseyNumber: p.jerseyNumber,
          battingStyle: p.battingStyle,
          bowlingStyle: p.bowlingStyle,
          playingRole: p.playingRole,
          isPlaying: activeSet.has(p.id),
          isSubstitute: !activeSet.has(p.id),
          battingOrderHint: idx + 1,
        }));
      };

      const bundle = await createMatch({
        title: matchTitle,
        tournamentName,
        matchDate,
        venue: venue.trim() || teamA.homeGround || 'Local Ground',
        format,
        oversPerInnings: rules.oversPerInnings,
        ballType,
        matchType,
        rules,
        ownerDeviceId: settings?.deviceId ?? 'local-device',
        teamA: {
          teamId: teamA.id,
          teamName: teamA.name,
          shortName: teamA.shortName,
          color: teamA.color,
          captainPlayerId: captainAId || null,
          wicketkeeperPlayerId: wkAId || null,
          players: buildPlayers(teamA, playingAIds),
        },
        teamB: {
          teamId: teamB.id,
          teamName: teamB.name,
          shortName: teamB.shortName,
          color: teamB.color,
          captainPlayerId: captainBId || null,
          wicketkeeperPlayerId: wkBId || null,
          players: buildPlayers(teamB, playingBIds),
        },
      });

      showToast('Match created!');
      if (proceedToToss) {
        replaceRoute({ name: 'toss', matchId: bundle.match.id });
      } else {
        replaceRoute({ name: 'matches' });
      }
    } finally {
      setCreating(false);
    }
  };

  if (teams.length < 2) {
    return (
      <div>
        <TopBar title="New Match Wizard" onBack={() => goBack()} />
        <div className="mx-auto max-w-lg p-6 text-center space-y-4">
          <Card className="p-6 space-y-3">
            <Shield className="w-10 h-10 text-emeraldDeep-700 mx-auto" />
            <h2 className="text-lg font-extrabold">Need At Least 2 Teams</h2>
            <p className="text-xs text-slate-500">
              Create at least two teams with 2+ players each before configuring a match.
            </p>
            <Button onClick={() => navigate({ name: 'team_create' })}>
              <Plus className="w-4 h-4" /> Create Team
            </Button>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-16">
      <TopBar
        title="New Match Wizard"
        subtitle={`Step ${step} of 3 • ${step === 1 ? 'Match Info' : step === 2 ? 'Squads & Playing XI' : 'Rules'}`}
        onBack={() => (step === 1 ? goBack() : setStep((s) => (s === 3 ? 2 : 1)))}
      />

      <div className="mx-auto max-w-lg p-4 space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-emeraldDeep-700 dark:bg-limeAccent-400' : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <Card className="p-4 space-y-3.5">
              <Input
                label="Match Title (optional)"
                placeholder="e.g. Weekend Premier Clash"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Input
                label="Tournament / Series (optional)"
                placeholder="e.g. Monsoon Cup 2026"
                value={tournamentName}
                onChange={(e) => setTournamentName(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-3">
                <Input label="Match Date" type="date" value={matchDate} onChange={(e) => setMatchDate(e.target.value)} />
                <Select label="Match Type" value={matchType} onChange={(e) => setMatchType(e.target.value as MatchType)}>
                  {Object.entries(MATCH_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </div>
              <Input label="Ground / Venue" value={venue} onChange={(e) => setVenue(e.target.value)} />
              <Select label="Ball Type" value={ballType} onChange={(e) => setBallType(e.target.value as BallType)}>
                {Object.entries(BALL_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Card>

            <Card className="p-4 space-y-3">
              <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">Match Format</span>
              <div className="grid grid-cols-4 gap-2">
                {FORMATS.map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => applyFormatPreset(fmt)}
                    className={`py-2.5 rounded-xl text-xs font-extrabold border transition-all ${
                      format === fmt
                        ? 'bg-emeraldDeep-800 text-white border-emeraldDeep-800 shadow-sm'
                        : 'bg-slate-50 dark:bg-navyDark-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
              {format === 'CUSTOM' && (
                <Input
                  label="Custom Overs per Innings *"
                  type="text"
                  inputMode="numeric"
                  placeholder="Enter overs (e.g. 8, 12, 15)"
                  value={customOversInput}
                  error={
                    customOversError ??
                    (customOversInput.trim() === '' ? 'Custom overs is required to proceed' : undefined)
                  }
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/[^0-9]/g, '');
                    setCustomOversInput(cleaned);
                    const n = Number.parseInt(cleaned, 10);
                    if (cleaned !== '' && !Number.isNaN(n) && n >= 1 && n <= 200) {
                      setCustomOversError(null);
                      applyFormatPreset('CUSTOM', n);
                    } else {
                      setCustomOversError('Enter a valid number of overs (1–200)');
                    }
                  }}
                />
              )}
            </Card>

            <Button
              size="xl"
              className="w-full"
              disabled={format === 'CUSTOM' && !isCustomOversValid}
              onClick={handleStep1Next}
            >
              Select Teams & Squads <ChevronRight className="w-5 h-5" />
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <Card className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Select
                  label="Team A"
                  value={teamAId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTeamAId(id);
                    syncTeamDefaults('A', teams.find((t) => t.id === id));
                  }}
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.shortName})
                    </option>
                  ))}
                </Select>
                <Select
                  label="Team B"
                  value={teamBId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTeamBId(id);
                    syncTeamDefaults('B', teams.find((t) => t.id === id));
                  }}
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.shortName})
                    </option>
                  ))}
                </Select>
              </div>
              {teamAId === teamBId && (
                <p className="text-xs text-rose-600 font-semibold">Team A and Team B must be different teams.</p>
              )}
            </Card>

            {[
              { side: 'A' as const, team: teamA, playingIds: playingAIds, capId: captainAId, wkId: wkAId },
              { side: 'B' as const, team: teamB, playingIds: playingBIds, capId: captainBId, wkId: wkBId },
            ].map(
              ({ side, team, playingIds, capId, wkId }) =>
                team && (
                  <Card key={side} className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={team.shortName} image={team.logoData} color={team.color} size="sm" />
                        <div>
                          <h3 className="font-bold text-sm">{team.name}</h3>
                          <p className="text-[11px] text-slate-500">
                            {playingIds.length} playing • {team.players.length - playingIds.length} subs
                          </p>
                        </div>
                      </div>
                      <Badge tone={playingIds.length >= 2 ? 'emerald' : 'rose'}>
                        <Users className="w-3 h-3" /> {playingIds.length} Selected
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Select
                        label="Captain"
                        value={capId}
                        onChange={(e) => (side === 'A' ? setCaptainAId(e.target.value) : setCaptainBId(e.target.value))}
                      >
                        <option value="">None</option>
                        {team.players
                          .filter((p) => playingIds.includes(p.id))
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.fullName}
                            </option>
                          ))}
                      </Select>
                      <Select
                        label="Wicketkeeper"
                        value={wkId}
                        onChange={(e) => (side === 'A' ? setWkAId(e.target.value) : setWkBId(e.target.value))}
                      >
                        <option value="">None</option>
                        {team.players
                          .filter((p) => playingIds.includes(p.id))
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.fullName}
                            </option>
                          ))}
                      </Select>
                    </div>

                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {team.players.map((p) => {
                        const selected = playingIds.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => togglePlaying(side, p.id)}
                            className="w-full py-2 flex items-center justify-between text-left"
                          >
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                {p.fullName}
                                {capId === p.id && <Crown className="w-3 h-3 text-amber-500" />}
                                {wkId === p.id && <Badge tone="sky">WK</Badge>}
                              </span>
                              <span className="text-[11px] text-slate-500">{PLAYING_ROLE_LABELS[p.playingRole]}</span>
                            </div>
                            <div
                              className={`w-6 h-6 rounded-lg flex items-center justify-center border ${
                                selected
                                  ? 'bg-emeraldDeep-700 border-emeraldDeep-700 text-white'
                                  : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {selected && <Check className="w-3.5 h-3.5" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </Card>
                )
            )}

            <Button size="xl" className="w-full" onClick={goToStep3}>
              Configure Match Rules <ChevronRight className="w-5 h-5" />
            </Button>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <Card className="p-4 space-y-3.5">
              <div className="flex items-center gap-2 text-emeraldDeep-800 dark:text-limeAccent-400">
                <Sliders className="w-4 h-4" />
                <h3 className="font-bold text-sm">Innings & Over Limits</h3>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Overs / Innings (empty = Test)"
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={rules.oversPerInnings ?? ''}
                  onChange={(e) =>
                    setRules((r) => ({
                      ...r,
                      oversPerInnings: e.target.value ? Math.max(1, Number.parseInt(e.target.value, 10)) : null,
                    }))
                  }
                />
                <Input
                  label="Balls per Over"
                  type="number"
                  min={1}
                  max={12}
                  value={rules.ballsPerOver}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, ballsPerOver: Math.max(1, Number.parseInt(e.target.value || '6', 10)) }))
                  }
                />
                <Input
                  label="Max Overs / Bowler"
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={rules.maxOversPerBowler ?? ''}
                  onChange={(e) =>
                    setRules((r) => ({
                      ...r,
                      maxOversPerBowler: e.target.value ? Math.max(1, Number.parseInt(e.target.value, 10)) : null,
                    }))
                  }
                />
                <Input
                  label="Max Wickets"
                  type="number"
                  min={1}
                  max={15}
                  value={rules.maxWickets}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, maxWickets: Math.max(1, Number.parseInt(e.target.value || '10', 10)) }))
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Select
                  label="Number of Innings"
                  value={String(rules.numberOfInnings)}
                  onChange={(e) =>
                    setRules((r) => ({
                      ...r,
                      numberOfInnings: Number(e.target.value) === 4 ? 4 : 2,
                      followOnMargin: Number(e.target.value) === 4 ? r.followOnMargin ?? 200 : null,
                    }))
                  }
                >
                  <option value="2">2 Innings (Limited Overs)</option>
                  <option value="4">4 Innings (Test / Multi-day)</option>
                </Select>
                {rules.numberOfInnings === 4 && (
                  <Input
                    label="Follow-on Margin"
                    type="number"
                    min={1}
                    value={rules.followOnMargin ?? 200}
                    onChange={(e) =>
                      setRules((r) => ({
                        ...r,
                        followOnMargin: Math.max(1, Number.parseInt(e.target.value || '200', 10)),
                      }))
                    }
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Wide Penalty Runs"
                  type="number"
                  min={0}
                  max={10}
                  value={rules.widePenalty}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, widePenalty: Math.max(0, Number.parseInt(e.target.value || '1', 10)) }))
                  }
                />
                <Input
                  label="No-Ball Penalty Runs"
                  type="number"
                  min={0}
                  max={10}
                  value={rules.noBallPenalty}
                  onChange={(e) =>
                    setRules((r) => ({ ...r, noBallPenalty: Math.max(0, Number.parseInt(e.target.value || '1', 10)) }))
                  }
                />
              </div>
            </Card>

            <Card className="p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">Powerplay Periods ({rules.powerplays.length})</h3>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setRules((r) => ({
                      ...r,
                      powerplays: [
                        ...r.powerplays,
                        {
                          id: generateId(),
                          name: `Powerplay ${r.powerplays.length + 1}`,
                          startOver: 1,
                          endOver: Math.min(6, r.oversPerInnings ?? 6),
                          maxFieldersOutside: 2,
                        },
                      ],
                    }))
                  }
                >
                  + Add
                </Button>
              </div>
              {rules.powerplays.map((pp: PowerplayPeriod, idx: number) => (
                <div key={pp.id} className="grid grid-cols-12 gap-2 items-end bg-slate-50 dark:bg-navyDark-900 p-2.5 rounded-xl">
                  <div className="col-span-5">
                    <Input
                      label="Name"
                      value={pp.name}
                      onChange={(e) =>
                        setRules((r) => ({
                          ...r,
                          powerplays: r.powerplays.map((item, i) =>
                            i === idx ? { ...item, name: e.target.value } : item
                          ),
                        }))
                      }
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      label="Start"
                      type="number"
                      min={1}
                      value={pp.startOver}
                      onChange={(e) =>
                        setRules((r) => ({
                          ...r,
                          powerplays: r.powerplays.map((item, i) =>
                            i === idx ? { ...item, startOver: Math.max(1, Number(e.target.value || 1)) } : item
                          ),
                        }))
                      }
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      label="End"
                      type="number"
                      min={1}
                      value={pp.endOver}
                      onChange={(e) =>
                        setRules((r) => ({
                          ...r,
                          powerplays: r.powerplays.map((item, i) =>
                            i === idx ? { ...item, endOver: Math.max(1, Number(e.target.value || 1)) } : item
                          ),
                        }))
                      }
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setRules((r) => ({
                        ...r,
                        powerplays: r.powerplays.filter((_, i) => i !== idx),
                      }))
                    }
                    className="col-span-1 text-rose-500 text-xs font-bold pb-2.5"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </Card>

            <Card className="p-4 space-y-2.5">
              <h3 className="font-bold text-sm">Cricket Rule Switches</h3>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {(
                  [
                    ['byesEnabled', 'Byes Enabled'],
                    ['legByesEnabled', 'Leg Byes Enabled'],
                    ['freeHitEnabled', 'Free Hit on No-Ball'],
                    ['lbwEnabled', 'LBW Dismissals'],
                    ['retiredHurtAllowed', 'Retired Hurt Allowed'],
                    ['superOverEnabled', 'Super Over on Tie'],
                    ['dlsEnabled', 'DLS Rain Rules'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-navyDark-900">
                    <input
                      type="checkbox"
                      checked={Boolean(rules[key])}
                      onChange={(e) => setRules((r) => ({ ...r, [key]: e.target.checked }))}
                      className="rounded border-slate-300"
                    />
                    <span className="font-semibold">{label}</span>
                  </label>
                ))}
              </div>
            </Card>

            <div className="space-y-2.5">
              <Button size="xl" variant="accent" className="w-full" disabled={creating} onClick={() => handleFinish(true)}>
                {creating ? 'Creating Match...' : 'Proceed to Toss & Openers'}
              </Button>
              <Button size="lg" variant="outline" className="w-full" disabled={creating} onClick={() => handleFinish(false)}>
                Save as Upcoming Fixture
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

