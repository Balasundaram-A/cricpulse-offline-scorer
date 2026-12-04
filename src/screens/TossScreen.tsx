import { useEffect, useState } from 'react';
import { Coins, Play } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Avatar, Button, Card, Select } from '../components/ui/Primitives';
import { matchRepo } from '../db/repositories/matchRepo';
import type { FullMatchBundle } from '../db/types';
import { useMatchStore } from '../store/useMatchStore';
import { useAppStore } from '../store/useAppStore';
import type { TeamSide, TossDecision } from '../engine/types';

export function TossScreen({ matchId }: { matchId: string }) {
  const setupToss = useMatchStore((s) => s.setupToss);
  const goBack = useAppStore((s) => s.goBack);
  const replaceRoute = useAppStore((s) => s.replaceRoute);
  const showToast = useAppStore((s) => s.showToast);

  const [bundle, setBundle] = useState<FullMatchBundle | null>(null);
  const [tossWinnerSide, setTossWinnerSide] = useState<TeamSide>('A');
  const [decision, setDecision] = useState<TossDecision>('bat');
  const [strikerId, setStrikerId] = useState('');
  const [nonStrikerId, setNonStrikerId] = useState('');
  const [bowlerId, setBowlerId] = useState('');
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    matchRepo.getFullMatchBundle(matchId).then((b) => {
      if (b) {
        setBundle(b);
      }
    });
  }, [matchId]);

  const teamA = bundle?.teams.find((t) => t.side === 'A');
  const teamB = bundle?.teams.find((t) => t.side === 'B');

  const battingSide: TeamSide =
    decision === 'bat' ? tossWinnerSide : tossWinnerSide === 'A' ? 'B' : 'A';
  const bowlingSide: TeamSide = battingSide === 'A' ? 'B' : 'A';

  const battingPlayers = (bundle?.players ?? []).filter((p) => p.side === battingSide && p.isPlaying);
  const bowlingPlayers = (bundle?.players ?? []).filter((p) => p.side === bowlingSide && p.isPlaying);

  useEffect(() => {
    if (battingPlayers.length >= 2) {
      setStrikerId(battingPlayers[0].playerId);
      setNonStrikerId(battingPlayers[1].playerId);
    }
    if (bowlingPlayers.length >= 1) {
      const preferredBowler =
        bowlingPlayers.find((p) => p.playingRoleSnapshot === 'bowler' || p.playingRoleSnapshot === 'all_rounder') ??
        bowlingPlayers[0];
      setBowlerId(preferredBowler.playerId);
    }
  }, [battingSide, bundle?.match.id]);

  if (!bundle || !teamA || !teamB) {
    return (
      <div>
        <TopBar title="Toss & Openers" onBack={() => goBack()} />
        <div className="p-6 text-center text-sm text-slate-500">Loading match setup...</div>
      </div>
    );
  }

  const tossWinnerTeamId = tossWinnerSide === 'A' ? teamA.teamId : teamB.teamId;

  const handleStart = async () => {
    if (!strikerId || !nonStrikerId || strikerId === nonStrikerId) {
      showToast('Select two distinct opening batters');
      return;
    }
    if (!bowlerId) {
      showToast('Select an opening bowler');
      return;
    }
    setStarting(true);
    try {
      await setupToss({
        matchId: bundle.match.id,
        tossWinnerTeamId,
        tossDecision: decision,
        openingStrikerId: strikerId,
        openingNonStrikerId: nonStrikerId,
        openingBowlerId: bowlerId,
      });
      replaceRoute({ name: 'live_scoring', matchId: bundle.match.id });
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="pb-16">
      <TopBar title="Toss & Opening Setup" subtitle={bundle.match.title} onBack={() => goBack()} />

      <div className="mx-auto max-w-lg p-4 space-y-4">
        <Card className="p-4 space-y-3">
          <div className="flex items-center gap-2 text-emeraldDeep-800 dark:text-limeAccent-400">
            <Coins className="w-4 h-4" />
            <h3 className="font-bold text-sm">Who Won the Toss?</h3>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[teamA, teamB].map((t) => {
              const selected = tossWinnerSide === t.side;
              return (
                <button
                  key={t.side}
                  type="button"
                  onClick={() => setTossWinnerSide(t.side)}
                  className={`p-3 rounded-2xl border flex items-center gap-2.5 text-left transition-all ${
                    selected
                      ? 'border-emeraldDeep-700 bg-emeraldDeep-50 dark:bg-emeraldDeep-900/30 ring-2 ring-emeraldDeep-600/20'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <Avatar name={t.shortNameSnapshot} color={t.colorSnapshot} size="sm" />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold truncate">{t.teamNameSnapshot}</p>
                    <p className="text-[11px] text-slate-500">{t.shortNameSnapshot}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-2">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              Elected to
            </span>
            <div className="grid grid-cols-2 gap-3">
              {(['bat', 'bowl'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setDecision(opt)}
                  className={`py-2.5 rounded-xl text-sm font-bold border transition-colors ${
                    decision === opt
                      ? 'bg-navyDark-900 text-white border-navyDark-900 dark:bg-limeAccent-400 dark:text-navyDark-950'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt === 'bat' ? 'Bat First' : 'Bowl First'}
                </button>
              ))}
            </div>
          </div>
        </Card>

        <Card className="p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">
              Opening Batters ({battingSide === 'A' ? teamA.shortNameSnapshot : teamB.shortNameSnapshot})
            </h3>
            <span className="text-[11px] font-semibold text-emeraldDeep-700 dark:text-limeAccent-400">
              Bowling: {bowlingSide === 'A' ? teamA.shortNameSnapshot : teamB.shortNameSnapshot}
            </span>
          </div>

          <Select label="Striker *" value={strikerId} onChange={(e) => setStrikerId(e.target.value)}>
            {battingPlayers.map((p) => (
              <option key={p.playerId} value={p.playerId}>
                {p.fullNameSnapshot}
              </option>
            ))}
          </Select>

          <Select label="Non-Striker *" value={nonStrikerId} onChange={(e) => setNonStrikerId(e.target.value)}>
            {battingPlayers.map((p) => (
              <option key={p.playerId} value={p.playerId}>
                {p.fullNameSnapshot}
              </option>
            ))}
          </Select>

          <Select
            label={`Opening Bowler (${bowlingSide === 'A' ? teamA.shortNameSnapshot : teamB.shortNameSnapshot}) *`}
            value={bowlerId}
            onChange={(e) => setBowlerId(e.target.value)}
          >
            {bowlingPlayers.map((p) => (
              <option key={p.playerId} value={p.playerId}>
                {p.fullNameSnapshot}
              </option>
            ))}
          </Select>
        </Card>

        <Button variant="accent" size="xl" className="w-full" disabled={starting} onClick={handleStart}>
          <Play className="w-5 h-5 fill-current" />
          {starting ? 'Initializing Match...' : 'Start Live Scoring'}
        </Button>
      </div>
    </div>
  );
}

