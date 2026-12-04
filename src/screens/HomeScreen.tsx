import { useEffect, useMemo } from 'react';
import {
  Activity,
  ChevronRight,
  Play,
  Plus,
  QrCode,
  Shield,
  Trophy,
  Users,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useMatchStore } from '../store/useMatchStore';
import { useTeamStore } from '../store/useTeamStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { computeAllInningsStates } from '../db/repositories/scoringRepo';
import { Avatar, Badge, Button, Card } from '../components/ui/Primitives';
import { formatShortDate } from '../utils/formatters';

export function HomeScreen() {
  const navigate = useAppStore((s) => s.navigate);
  const setTab = useAppStore((s) => s.setTab);
  const matches = useMatchStore((s) => s.matches);
  const loadMatches = useMatchStore((s) => s.loadMatches);
  const teams = useTeamStore((s) => s.teams);
  const players = usePlayerStore((s) => s.players);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const liveMatches = useMemo(() => matches.filter((m) => m.match.status === 'live'), [matches]);
  const allPastOrUpcomingMatches = useMemo(
    () => matches.filter((m) => m.match.status !== 'live'),
    [matches]
  );
  const recentMatches = useMemo(
    () => allPastOrUpcomingMatches.slice(0, 2),
    [allPastOrUpcomingMatches]
  );
  const remainingMatchesCount = Math.max(0, allPastOrUpcomingMatches.length - recentMatches.length);

  const quickStats = useMemo(() => {
    let completed = 0;
    let totalBalls = 0;
    let totalRuns = 0;
    for (const m of matches) {
      if (m.match.status === 'completed') completed += 1;
      for (const d of m.deliveries) {
        if (!d.isVoided && d.eventKind === 'delivery') {
          if (d.isLegalDelivery) totalBalls += 1;
          totalRuns += d.totalRuns;
        }
      }
    }
    return {
      totalMatches: matches.length,
      completed,
      totalRuns,
      totalOvers: Math.floor(totalBalls / 6),
    };
  }, [matches]);

  const recentPlayers = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ playerId: string; fullName: string; role: string; color: string }> = [];
    for (const m of matches) {
      const teamColorMap = new Map(m.teams.map((t) => [t.side, t.colorSnapshot]));
      for (const p of m.players) {
        if (p.isPlaying && !seen.has(p.playerId)) {
          seen.add(p.playerId);
          list.push({
            playerId: p.playerId,
            fullName: p.fullNameSnapshot,
            role: p.playingRoleSnapshot,
            color: teamColorMap.get(p.side) ?? '#0f2557',
          });
        }
        if (list.length >= 6) return list;
      }
    }
    if (list.length === 0) {
      return players.slice(0, 6).map((p) => ({
        playerId: p.id,
        fullName: p.fullName,
        role: p.playingRole,
        color: p.teams[0]?.color ?? '#0f2557',
      }));
    }
    return list;
  }, [matches, players]);

  return (
    <div className="pb-24">
      {/* Welcome Hero Header */}
      <div className="bg-gradient-to-br from-emeraldDeep-700 via-emeraldDeep-800 to-navyDark-950 text-white px-4 pt-6 pb-7 rounded-b-[2rem] shadow-elevated safe-top">
        <div className="mx-auto max-w-lg space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-limeAccent-400">
                CricPulse Offline Scorer
              </p>
              <h1 className="text-2xl font-black tracking-tight font-display mt-0.5">Match Control Center</h1>
            </div>
            <button
              type="button"
              onClick={() => navigate({ name: 'qr_pairing', initialMode: 'join' })}
              className="px-3 py-2 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold flex items-center gap-1.5"
            >
              <QrCode className="w-4 h-4 text-limeAccent-400" /> Join Live
            </button>
          </div>

          <Button
            variant="accent"
            size="xl"
            className="w-full shadow-lg"
            onClick={() => navigate({ name: 'match_wizard' })}
          >
            <Plus className="w-5 h-5 stroke-[2.8]" /> Start New Match
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-lg p-4 space-y-5 -mt-2">
        {/* Continue Live Match */}
        {liveMatches.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" /> Continue Live Match
              </h2>
            </div>
            {liveMatches.map((m) => {
              const states = computeAllInningsStates(m);
              const active =
                states.find((s) => s.inningsNumber === m.match.currentInningsNumber) ?? states[states.length - 1];
              const tA = m.teams.find((t) => t.side === 'A');
              const tB = m.teams.find((t) => t.side === 'B');
              const batTeam = active ? m.teams.find((t) => t.side === active.battingSide) : tA;
              return (
                <Card
                  key={m.match.id}
                  onClick={() => navigate({ name: 'live_scoring', matchId: m.match.id })}
                  className="p-4 bg-gradient-to-r from-navyDark-900 to-navyDark-800 text-white border-0 shadow-elevated"
                >
                  <div className="flex items-center justify-between">
                    <Badge tone="rose">LIVE • {m.match.format}</Badge>
                    <span className="text-[11px] text-slate-300">{m.match.venue}</span>
                  </div>
                  <div className="flex items-center justify-between mt-3">
                    <div>
                      <p className="text-sm font-bold text-slate-200">
                        {tA?.shortNameSnapshot} vs {tB?.shortNameSnapshot}
                      </p>
                      {active && (
                        <p className="text-2xl font-black tabular-nums mt-0.5">
                          {batTeam?.shortNameSnapshot} {active.totalRuns}/{active.wickets}{' '}
                          <span className="text-xs font-semibold text-limeAccent-400">({active.oversDisplay} ov)</span>
                        </p>
                      )}
                    </div>
                    <div className="w-10 h-10 rounded-2xl bg-limeAccent-400 text-navyDark-950 flex items-center justify-center">
                      <Play className="w-5 h-5 fill-current" />
                    </div>
                  </div>
                </Card>
              );
            })}
          </section>
        )}

        {/* Quick Statistics */}
        <section className="grid grid-cols-4 gap-2">
          {[
            { label: 'Matches', value: quickStats.totalMatches },
            { label: 'Clubs', value: teams.length },
            { label: 'Players', value: players.length },
            { label: 'Runs Scored', value: quickStats.totalRuns },
          ].map((st) => (
            <Card key={st.label} className="p-3 text-center">
              <div className="text-lg font-black tabular-nums text-emeraldDeep-800 dark:text-limeAccent-400">
                {st.value}
              </div>
              <div className="text-[10px] font-bold text-slate-500 uppercase tracking-tight mt-0.5">{st.label}</div>
            </Card>
          ))}
        </section>

        {/* Recent Matches */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Recent Matches</h2>
            <button
              type="button"
              onClick={() => setTab('matches')}
              className="text-xs font-bold text-emeraldDeep-700 dark:text-limeAccent-400 flex items-center"
            >
              All <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentMatches.length === 0 ? (
            <Card className="p-4 text-center text-xs text-slate-500">
              No completed or upcoming matches yet. Tap <strong>Start New Match</strong> above!
            </Card>
          ) : (
            <div className="space-y-2.5">
              {recentMatches.map((m) => {
                const tA = m.teams.find((t) => t.side === 'A');
                const tB = m.teams.find((t) => t.side === 'B');
                const states = computeAllInningsStates(m).filter((s) => s.inningsType === 'regular');
                const scoreText =
                  states.length > 0
                    ? states
                        .map((s) => {
                          const tm = s.battingSide === 'A' ? tA : tB;
                          return `${tm?.shortNameSnapshot ?? ''} ${s.totalRuns}/${s.wickets}`;
                        })
                        .join(' vs ')
                    : m.match.venue;
                return (
                  <Card
                    key={m.match.id}
                    onClick={() =>
                      navigate(
                        m.match.status === 'upcoming'
                          ? { name: 'toss', matchId: m.match.id }
                          : { name: 'match_summary', matchId: m.match.id }
                      )
                    }
                    className="p-3.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge tone={m.match.status === 'completed' ? 'emerald' : 'amber'}>
                          {m.match.status.toUpperCase()}
                        </Badge>
                        <span className="text-[11px] text-slate-400">{formatShortDate(m.match.matchDate)}</span>
                        <span className="text-[10px] font-mono text-slate-400">{m.match.format}</span>
                      </div>
                      <p className="font-bold text-sm mt-1 truncate">
                        {tA?.teamNameSnapshot} vs {tB?.teamNameSnapshot}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {scoreText}
                      </p>
                      <p className="text-xs text-emeraldDeep-700 dark:text-limeAccent-400 font-semibold truncate mt-0.5">
                        {m.result?.summaryText ?? (m.match.status === 'upcoming' ? 'Tap to start toss' : m.match.venue)}
                      </p>
                    </div>
                    <Trophy className="w-4 h-4 text-slate-400 shrink-0" />
                  </Card>
                );
              })}

              {remainingMatchesCount > 0 && (
                <Button
                  variant="outline"
                  size="md"
                  className="w-full"
                  onClick={() => setTab('matches')}
                >
                  View {remainingMatchesCount} More Match{remainingMatchesCount === 1 ? '' : 'es'} (All {matches.length})
                  <ChevronRight className="w-4 h-4" />
                </Button>
              )}
            </div>
          )}
        </section>

        {/* My Teams */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">My Teams</h2>
            <button
              type="button"
              onClick={() => setTab('teams')}
              className="text-xs font-bold text-emeraldDeep-700 dark:text-limeAccent-400 flex items-center"
            >
              Manage <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {teams.map((t) => (
              <Card
                key={t.id}
                onClick={() => navigate({ name: 'team_detail', teamId: t.id })}
                className="p-3 min-w-[136px] shrink-0 space-y-2"
              >
                <Avatar name={t.shortName} image={t.logoData} color={t.color} size="md" />
                <div>
                  <p className="text-xs font-extrabold truncate">{t.name}</p>
                  <p className="text-[10px] text-slate-500">{t.players.length} players</p>
                </div>
              </Card>
            ))}
            <Card
              onClick={() => navigate({ name: 'team_create' })}
              className="p-3 min-w-[120px] shrink-0 flex flex-col items-center justify-center gap-1.5 border-dashed"
            >
              <Shield className="w-5 h-5 text-emeraldDeep-700" />
              <span className="text-xs font-bold">+ Add Team</span>
            </Card>
          </div>
        </section>

        {/* Recently Played Players */}
        {recentPlayers.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Activity className="w-3.5 h-3.5" /> Recently Played Players
              </h2>
              <button
                type="button"
                onClick={() => setTab('players')}
                className="text-xs font-bold text-emeraldDeep-700 dark:text-limeAccent-400 flex items-center"
              >
                Directory <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {recentPlayers.map((p) => (
                <Card
                  key={p.playerId}
                  onClick={() => navigate({ name: 'player_profile', playerId: p.playerId })}
                  className="p-2.5 flex items-center gap-2.5"
                >
                  <Avatar name={p.fullName} color={p.color} size="xs" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{p.fullName}</p>
                    <p className="text-[10px] text-slate-500 capitalize">{p.role.replace('_', ' ')}</p>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}

        {recentPlayers.length === 0 && (
          <Card
            onClick={() => navigate({ name: 'player_create' })}
            className="p-4 flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <Users className="w-5 h-5 text-emeraldDeep-700" />
              <div>
                <p className="text-sm font-bold">Build Your Player Pool</p>
                <p className="text-xs text-slate-500">Create reusable players for matches & stats</p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </Card>
        )}

        <p className="pt-2 text-center text-[11px] font-bold text-slate-400 dark:text-slate-500">
          CricPulse Offline Scorer • Developed by Bala
        </p>
      </div>
    </div>
  );
}

