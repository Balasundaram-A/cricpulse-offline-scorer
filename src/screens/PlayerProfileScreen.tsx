import { useMemo } from 'react';
import { Edit3 } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Avatar, Badge, Card } from '../components/ui/Primitives';
import { usePlayerStore } from '../store/usePlayerStore';
import { useMatchStore } from '../store/useMatchStore';
import { useAppStore } from '../store/useAppStore';
import { calculatePlayerCareerStats } from '../engine/statisticsCalculator';
import {
  BATTING_STYLE_LABELS,
  BOWLING_STYLE_LABELS,
  PLAYING_ROLE_LABELS,
} from '../engine/constants';

export function PlayerProfileScreen({ playerId }: { playerId: string }) {
  const players = usePlayerStore((s) => s.players);
  const matches = useMatchStore((s) => s.matches);
  const goBack = useAppStore((s) => s.goBack);
  const navigate = useAppStore((s) => s.navigate);

  const player = players.find((p) => p.id === playerId);
  const stats = useMemo(() => calculatePlayerCareerStats(playerId, matches), [playerId, matches]);

  if (!player) {
    return (
      <div>
        <TopBar title="Player Profile" onBack={() => goBack()} />
        <div className="p-6 text-center text-xs text-slate-500">Player not found.</div>
      </div>
    );
  }

  return (
    <div className="pb-16">
      <TopBar
        title={player.fullName}
        subtitle={PLAYING_ROLE_LABELS[player.playingRole]}
        onBack={() => goBack()}
        rightAction={
          <button
            type="button"
            onClick={() => navigate({ name: 'player_create', playerId: player.id })}
            aria-label="Edit Player"
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Edit3 className="w-4 h-4" />
          </button>
        }
      />

      <div className="mx-auto max-w-lg p-4 space-y-4">
        <Card className="p-4 flex items-center gap-4">
          <Avatar
            name={player.fullName}
            image={player.profileImage}
            color={player.teams[0]?.color ?? '#06472d'}
            size="xl"
          />
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black truncate">{player.fullName}</h2>
              {player.jerseyNumber !== null && <Badge tone="navy">#{player.jerseyNumber}</Badge>}
            </div>
            <p className="text-xs text-slate-500">
              {BATTING_STYLE_LABELS[player.battingStyle]} • {BOWLING_STYLE_LABELS[player.bowlingStyle]}
            </p>
            <div className="flex flex-wrap gap-1 pt-1">
              {player.teams.map((t) => (
                <Badge key={t.teamId} tone="emerald">
                  {t.teamName}
                </Badge>
              ))}
            </div>
          </div>
        </Card>

        {player.notes && (
          <Card className="p-3.5 text-xs text-slate-600 dark:text-slate-300">
            <strong className="block text-[10px] uppercase tracking-wider text-slate-400 mb-1">Notes</strong>
            {player.notes}
          </Card>
        )}

        <Card className="p-4 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Career Batting (Excludes Super Overs)
          </h3>
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              ['Matches', stats.matchesPlayed],
              ['Runs', stats.runs],
              ['Avg', stats.battingAverage],
              ['SR', stats.strikeRate],
              ['HS', `${stats.highestScore}${stats.highestScoreNotOut ? '*' : ''}`],
              ['50s / 100s', `${stats.fifties}/${stats.hundreds}`],
              ['4s', stats.fours],
              ['6s', stats.sixes],
            ].map(([label, val]) => (
              <div key={String(label)} className="p-2 rounded-xl bg-slate-50 dark:bg-navyDark-900">
                <div className="text-base font-black tabular-nums">{val}</div>
                <div className="text-[10px] text-slate-500 font-semibold">{label}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-4 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Career Bowling</h3>
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              ['Overs', stats.oversDisplay],
              ['Wickets', stats.wickets],
              ['Avg', stats.bowlingAverage],
              ['Econ', stats.economy],
              ['Runs', stats.runsConceded],
              ['Best', stats.bestBowling],
              ['5W Hauls', stats.fiveWicketHauls],
              ['Innings', stats.inningsBowled],
            ].map(([label, val]) => (
              <div key={String(label)} className="p-2 rounded-xl bg-slate-50 dark:bg-navyDark-900">
                <div className="text-base font-black tabular-nums">{val}</div>
                <div className="text-[10px] text-slate-500 font-semibold">{label}</div>
              </div>
            ))}
          </div>
        </Card>

        {stats.recentMatches.length > 0 && (
          <Card className="p-4 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Recent Appearances</h3>
            {stats.recentMatches.map((rm) => (
              <div
                key={rm.matchId}
                onClick={() => navigate({ name: 'match_summary', matchId: rm.matchId })}
                className="flex items-center justify-between text-xs py-1.5 border-b last:border-0 border-slate-100 dark:border-slate-800 cursor-pointer"
              >
                <div>
                  <p className="font-bold">{rm.matchTitle}</p>
                  <p className="text-[10px] text-slate-400">
                    {rm.format} • {rm.date}
                  </p>
                </div>
                <div className="text-right font-mono font-bold">
                  {rm.batRuns !== null && <span>{rm.batRuns}({rm.batBalls}) </span>}
                  {rm.bowlWickets !== null && (
                    <span className="text-emeraldDeep-700 dark:text-limeAccent-400">
                      {rm.bowlWickets}/{rm.bowlRuns}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}

