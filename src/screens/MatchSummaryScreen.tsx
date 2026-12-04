import { useEffect, useState } from 'react';
import { Award, Edit3, FileSpreadsheet, Share2, Trophy } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Badge, BottomSheet, Button, Card, Input, Select } from '../components/ui/Primitives';
import { ManhattanChart, WormChart } from '../components/charts/CricketCharts';
import { matchRepo } from '../db/repositories/matchRepo';
import { computeAllInningsStates, scoringRepo } from '../db/repositories/scoringRepo';
import type { FullMatchBundle } from '../db/types';
import type { MatchResultSummary, TeamSide } from '../engine/types';
import { useAppStore } from '../store/useAppStore';
import { useMatchStore } from '../store/useMatchStore';

export function MatchSummaryScreen({ matchId }: { matchId: string }) {
  const goBack = useAppStore((s) => s.goBack);
  const navigate = useAppStore((s) => s.navigate);
  const showToast = useAppStore((s) => s.showToast);
  const upsertMatchBundle = useMatchStore((s) => s.upsertMatchBundle);

  const [bundle, setBundle] = useState<FullMatchBundle | null>(null);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideType, setOverrideType] = useState<MatchResultSummary['resultType']>('drawn');
  const [overrideWinnerSide, setOverrideWinnerSide] = useState<TeamSide | ''>('');
  const [overrideSummary, setOverrideSummary] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const load = async () => {
    const b = await matchRepo.getFullMatchBundle(matchId);
    if (b) {
      setBundle(b);
      upsertMatchBundle(b);
    }
  };

  useEffect(() => {
    setBundle(null);
    load();
  }, [matchId]);

  if (!bundle || bundle.match.id !== matchId) {
    return (
      <div>
        <TopBar title="Match Summary" onBack={() => goBack()} />
        <div className="p-6 text-center text-xs text-slate-500">Loading match summary...</div>
      </div>
    );
  }

  const states = computeAllInningsStates(bundle);
  const teamA = bundle.teams.find((t) => t.side === 'A')!;
  const teamB = bundle.teams.find((t) => t.side === 'B')!;

  // Compute top performers (runs & wickets across regular innings)
  const topBatters = states
    .filter((s) => s.inningsType === 'regular')
    .flatMap((s) => s.battingCard.filter((b) => b.status !== 'dnb'))
    .sort((a, b) => b.runs - a.runs)
    .slice(0, 3);
  const topBowlers = states
    .filter((s) => s.inningsType === 'regular')
    .flatMap((s) => s.bowlingCard)
    .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)
    .slice(0, 3);

  const handleSaveOverride = async () => {
    if (!overrideReason.trim() || !overrideSummary.trim()) {
      showToast('Enter both summary and reason for manual override');
      return;
    }
    const winnerTeamId =
      overrideWinnerSide === 'A' ? teamA.teamId : overrideWinnerSide === 'B' ? teamB.teamId : null;
    await scoringRepo.saveManualResultOverride({
      matchId: bundle.match.id,
      winnerTeamId,
      winnerSide: overrideWinnerSide || null,
      resultType: overrideType,
      summaryText: overrideSummary,
      reason: overrideReason,
    });
    setOverrideOpen(false);
    await load();
    showToast('Result override saved');
  };

  return (
    <div className="pb-16">
      <TopBar
        title="Match Summary"
        subtitle={bundle.match.title}
        onBack={() => goBack()}
        rightAction={
          <button
            type="button"
            onClick={() => navigate({ name: 'match_share', matchId: bundle.match.id })}
            aria-label="Share Match"
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Share2 className="w-4 h-4" />
          </button>
        }
      />

      <div className="mx-auto max-w-lg p-4 space-y-4">
        <Card className="p-5 bg-gradient-to-br from-emeraldDeep-900 to-navyDark-950 text-white border-0 shadow-elevated text-center space-y-2">
          <Trophy className="w-9 h-9 text-limeAccent-400 mx-auto" />
          <h2 className="text-lg font-black">{bundle.result?.summaryText ?? 'Match in progress'}</h2>
          <p className="text-xs text-slate-300">
            {bundle.match.format} • {bundle.match.venue} • {bundle.match.matchDate}
          </p>
          {bundle.result?.isManualOverride && (
            <Badge tone="amber">Manual Override: {bundle.result.overrideReason}</Badge>
          )}
        </Card>

        <Card className="p-4 space-y-2.5">
          {states.map((st) => {
            const team = st.battingSide === 'A' ? teamA : teamB;
            return (
              <div
                key={st.inningsId}
                className="flex items-center justify-between py-2 border-b last:border-0 border-slate-100 dark:border-slate-800"
              >
                <div>
                  <span className="font-extrabold text-sm">{team.teamNameSnapshot}</span>
                  <span className="text-[11px] text-slate-500 ml-2">
                    {st.inningsType === 'super_over' ? `Super Over #${st.superOverNumber}` : `Inn ${st.inningsNumber}`}
                  </span>
                </div>
                <div className="text-right font-mono">
                  <span className="text-base font-black tabular-nums">
                    {st.totalRuns}/{st.wickets}
                  </span>
                  <span className="text-xs text-slate-500 ml-1.5">({st.oversDisplay} ov)</span>
                </div>
              </div>
            );
          })}
        </Card>

        <div className="grid grid-cols-2 gap-2.5">
          <Button
            variant="primary"
            onClick={() => navigate({ name: 'match_scorecard', matchId: bundle.match.id })}
          >
            <FileSpreadsheet className="w-4 h-4" /> Full Scorecard
          </Button>
          <Button variant="outline" onClick={() => setOverrideOpen(true)}>
            <Edit3 className="w-4 h-4" /> Override Result
          </Button>
        </div>

        {(topBatters.length > 0 || topBowlers.length > 0) && (
          <Card className="p-4 space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-emeraldDeep-700" /> Top Performers
            </h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Batting</span>
                {topBatters.map((b, idx) => (
                  <div key={`${b.playerId}-${idx}`} className="flex justify-between">
                    <span className="font-semibold truncate pr-1">{b.playerName}</span>
                    <span className="font-extrabold tabular-nums">
                      {b.runs}({b.ballsFaced})
                    </span>
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Bowling</span>
                {topBowlers.map((b, idx) => (
                  <div key={`${b.playerId}-${idx}`} className="flex justify-between">
                    <span className="font-semibold truncate pr-1">{b.playerName}</span>
                    <span className="font-extrabold tabular-nums">
                      {b.wickets}/{b.runsConceded}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        )}

        <WormChart
          inningsList={states}
          teamLabels={states.map((s) => (s.battingSide === 'A' ? teamA.shortNameSnapshot : teamB.shortNameSnapshot))}
        />

        {states
          .filter((s) => s.inningsType === 'regular' && s.overSummaries.length > 0)
          .map((s) => (
            <ManhattanChart
              key={s.inningsId}
              innings={s}
              teamShortName={s.battingSide === 'A' ? teamA.shortNameSnapshot : teamB.shortNameSnapshot}
              color={s.battingSide === 'A' ? '#2563eb' : '#1b263b'}
            />
          ))}
      </div>

      <BottomSheet
        open={overrideOpen}
        onClose={() => setOverrideOpen(false)}
        title="Manual Result Correction"
        subtitle="Audit reason is saved permanently in SQLite"
      >
        <div className="space-y-3">
          <Select
            label="Result Type"
            value={overrideType}
            onChange={(e) => setOverrideType(e.target.value as MatchResultSummary['resultType'])}
          >
            <option value="won_by_runs">Won by runs</option>
            <option value="won_by_wickets">Won by wickets</option>
            <option value="tied">Match Tied</option>
            <option value="drawn">Match Drawn</option>
            <option value="no_result">No Result</option>
            <option value="abandoned">Abandoned</option>
          </Select>

          <Select
            label="Winning Team (if applicable)"
            value={overrideWinnerSide}
            onChange={(e) => setOverrideWinnerSide(e.target.value as TeamSide | '')}
          >
            <option value="">None (Draw / Tie / No Result)</option>
            <option value="A">{teamA.teamNameSnapshot}</option>
            <option value="B">{teamB.teamNameSnapshot}</option>
          </Select>

          <Input
            label="Result Summary Text *"
            placeholder="e.g. Match drawn due to bad light"
            value={overrideSummary}
            onChange={(e) => setOverrideSummary(e.target.value)}
          />
          <Input
            label="Reason for Correction *"
            placeholder="e.g. Referee official adjustment"
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
          />
          <Button className="w-full" onClick={handleSaveOverride}>
            Save Official Result Override
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
}

