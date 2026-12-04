import { useMemo } from 'react';
import { TopBar } from '../components/layout/TopBar';
import { Avatar, Badge, Card } from '../components/ui/Primitives';
import { useTeamStore } from '../store/useTeamStore';
import { useMatchStore } from '../store/useMatchStore';
import { useAppStore } from '../store/useAppStore';
import { calculateTeamStats } from '../engine/statisticsCalculator';

export function TeamStatsScreen({ teamId }: { teamId: string }) {
  const teams = useTeamStore((s) => s.teams);
  const matches = useMatchStore((s) => s.matches);
  const goBack = useAppStore((s) => s.goBack);

  const team = teams.find((t) => t.id === teamId);
  const stats = useMemo(() => calculateTeamStats(teamId, matches), [teamId, matches]);

  if (!team) {
    return (
      <div>
        <TopBar title="Team Statistics" onBack={() => goBack()} />
        <div className="p-6 text-center text-xs text-slate-500">Team not found.</div>
      </div>
    );
  }

  return (
    <div className="pb-16">
      <TopBar title={team.name} subtitle="Team Performance Analytics" onBack={() => goBack()} />

      <div className="mx-auto max-w-lg p-4 space-y-4">
        <Card className="p-4 flex items-center gap-3.5">
          <Avatar name={team.shortName} image={team.logoData} color={team.color} size="lg" />
          <div>
            <h2 className="text-lg font-black">{team.name}</h2>
            <Badge tone="emerald">{stats.winPercentage}% Win Rate</Badge>
          </div>
        </Card>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          {[
            ['Played', stats.matchesPlayed],
            ['Wins', stats.wins],
            ['Losses', stats.losses],
            ['Ties', stats.ties],
            ['Highest', stats.highestScore],
            ['Lowest', stats.lowestScore],
          ].map(([label, value]) => (
            <Card key={String(label)} className="p-3">
              <div className="text-xl font-black tabular-nums text-emeraldDeep-800 dark:text-limeAccent-400">
                {value}
              </div>
              <div className="text-[11px] font-bold text-slate-500 mt-0.5">{label}</div>
            </Card>
          ))}
        </div>

        <Card className="p-4 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Tournament Breakdown
          </h3>
          {stats.tournamentPerformance.length === 0 ? (
            <p className="text-xs text-slate-500">No matches played yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.tournamentPerformance.map((tp) => (
                <div key={tp.tournament} className="py-2 flex items-center justify-between text-xs">
                  <span className="font-bold truncate pr-2">{tp.tournament}</span>
                  <span className="font-mono text-slate-600 dark:text-slate-300">
                    P:{tp.played} W:{tp.won} L:{tp.lost} T:{tp.tied}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

