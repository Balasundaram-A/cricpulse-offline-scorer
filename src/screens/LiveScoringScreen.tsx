import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CloudRain,
  FileSpreadsheet,
  Flag,
  Lock,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Share2,
  Trophy,
  UserCheck,
  Zap,
} from 'lucide-react';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { TopBar } from '../components/layout/TopBar';
import { Badge, BottomSheet, Button, Card, ConfirmDialog, Select } from '../components/ui/Primitives';
import { BallPill } from '../components/scoring/BallBadges';
import { WicketSelectionDialog } from '../components/scoring/WicketSelectionDialog';
import { ExtrasSelectionDialog } from '../components/scoring/ExtrasSelectionDialog';
import { BatterSelectionDialog } from '../components/scoring/BatterSelectionDialog';
import { BowlerSelectionDialog } from '../components/scoring/BowlerSelectionDialog';
import { EditBallDialog } from '../components/scoring/EditBallDialog';
import { DlsInterruptionDialog } from '../components/scoring/DlsInterruptionDialog';
import { SuperOverDialog } from '../components/scoring/SuperOverDialog';
import { analyzeTestMatchLead, evaluateFollowOn } from '../engine/testMatchManager';
import { useLiveScoringStore } from '../store/useLiveScoringStore';
import { useAppStore } from '../store/useAppStore';
import { toMatchPlayerSnapshots } from '../db/repositories/scoringRepo';
import type { ExtraType, TeamSide } from '../engine/types';

async function triggerTapHaptic(enabled: boolean) {
  if (!enabled) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // Web fallback ignores Capacitor Haptics cleanly
  }
}

export function LiveScoringScreen({ matchId }: { matchId: string }) {
  const {
    bundle,
    inningsStates,
    activeInnings,
    matchResult,
    busy,
    lastError,
    loadMatch,
    recordBall,
    undoLast,
    editDelivery,
    selectIncomingBatter,
    selectBowler,
    retireBatter,
    swapStrike,
    declareInnings,
    forfeitInnings,
    startNextInnings,
    applyRainInterruption,
  } = useLiveScoringStore();

  const settings = useAppStore((s) => s.settings);
  const goBack = useAppStore((s) => s.goBack);
  const navigate = useAppStore((s) => s.navigate);
  const replaceRoute = useAppStore((s) => s.replaceRoute);
  const showToast = useAppStore((s) => s.showToast);

  const [wicketOpen, setWicketOpen] = useState(false);
  const [wicketExtraContext, setWicketExtraContext] = useState<{
    extraType: ExtraType;
    additionalRuns: number;
  }>({ extraType: 'none', additionalRuns: 0 });
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [extrasInitialType, setExtrasInitialType] = useState<ExtraType>('wide');
  const [bowlerPickerOpen, setBowlerPickerOpen] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [editLastOpen, setEditLastOpen] = useState(false);
  const [nextInningsOpen, setNextInningsOpen] = useState(false);
  const [retireDialogOpen, setRetireDialogOpen] = useState(false);
  const [retireKind, setRetireKind] = useState<'retired_hurt' | 'retired_out'>('retired_hurt');
  const [retirePlayerId, setRetirePlayerId] = useState('');
  const [retireReplacementId, setRetireReplacementId] = useState('');
  const [confirmUndoOpen, setConfirmUndoOpen] = useState(false);
  const [dlsOpen, setDlsOpen] = useState(false);
  const [superOverOpen, setSuperOverOpen] = useState(false);

  // Next innings opener selections
  const [nextStriker, setNextStriker] = useState('');
  const [nextNonStriker, setNextNonStriker] = useState('');
  const [nextBowler, setNextBowler] = useState('');
  const [enforceFollowOn, setEnforceFollowOn] = useState(false);

  useEffect(() => {
    loadMatch(matchId);
  }, [matchId, loadMatch]);

  useEffect(() => {
    if (lastError) {
      showToast(lastError);
    }
  }, [lastError, showToast]);

  // Prompt next bowler automatically when over finishes
  useEffect(() => {
    if (
      activeInnings &&
      activeInnings.status === 'in_progress' &&
      activeInnings.needsNextBowler &&
      !activeInnings.needsNextBatter
    ) {
      setBowlerPickerOpen(true);
    }
  }, [activeInnings?.needsNextBowler, activeInnings?.legalBalls, activeInnings?.status]);

  if (!bundle || !activeInnings || bundle.match.id !== matchId) {
    return (
      <div>
        <TopBar title="Live Scoring" onBack={() => goBack()} />
        <div className="p-8 text-center text-sm text-slate-500">Loading match engine...</div>
      </div>
    );
  }

  const teamA = bundle.teams.find((t) => t.side === 'A')!;
  const teamB = bundle.teams.find((t) => t.side === 'B')!;
  const battingTeam = activeInnings.battingSide === 'A' ? teamA : teamB;
  const bowlingTeam = activeInnings.bowlingSide === 'A' ? teamA : teamB;
  const snapshots = toMatchPlayerSnapshots(bundle);
  const battingSquad = snapshots.filter((p) => p.side === activeInnings.battingSide && p.isPlaying);
  const bowlingSquad = snapshots.filter((p) => p.side === activeInnings.bowlingSide && p.isPlaying);

  const isOwner = bundle.match.ownerDeviceId === settings?.deviceId;
  const hapticsOn = settings?.hapticsEnabled ?? true;

  const strikerStats = activeInnings.battingCard.find((b) => b.playerId === activeInnings.strikerId);
  const nonStrikerStats = activeInnings.battingCard.find((b) => b.playerId === activeInnings.nonStrikerId);
  const bowlerStats = activeInnings.bowlingCard.find((b) => b.playerId === activeInnings.currentBowlerId);
  const bowlerName =
    bowlingSquad.find((p) => p.playerId === activeInnings.currentBowlerId)?.fullName ?? 'Select Bowler';

  const latestDelivery = bundle.deliveries
    .filter((d) => d.inningsId === activeInnings.inningsId && d.eventKind === 'delivery' && !d.isVoided)
    .slice(-1)[0] ?? null;

  const isInningsFinished =
    activeInnings.status === 'completed' ||
    activeInnings.status === 'declared' ||
    activeInnings.status === 'forfeited';

  const canScore =
    isOwner &&
    !busy &&
    !isInningsFinished &&
    Boolean(activeInnings.strikerId) &&
    Boolean(activeInnings.nonStrikerId) &&
    Boolean(activeInnings.currentBowlerId) &&
    !activeInnings.needsNextBatter;

  // Test Match Lead & Follow-On eligibility check after Innings 2
  const isTestMatch = bundle.match.rules.numberOfInnings === 4;
  const testLead = isTestMatch
    ? analyzeTestMatchLead({
        inningsStates,
        teamAName: teamA.shortNameSnapshot,
        teamBName: teamB.shortNameSnapshot,
      })
    : null;
  const followOnEval = isTestMatch
    ? evaluateFollowOn({ inningsStates, rules: bundle.match.rules })
    : null;
  const followOnEligible = Boolean(followOnEval?.canEnforceFollowOn);

  // Determine next innings sides
  const getNextInningsSides = (): { battingSide: TeamSide; bowlingSide: TeamSide } => {
    if (isTestMatch) {
      if (inningsStates.length === 2 && enforceFollowOn) {
        return {
          battingSide: activeInnings.battingSide,
          bowlingSide: activeInnings.bowlingSide,
        };
      }
      return {
        battingSide: activeInnings.bowlingSide,
        bowlingSide: activeInnings.battingSide,
      };
    }
    return {
      battingSide: activeInnings.bowlingSide,
      bowlingSide: activeInnings.battingSide,
    };
  };

  const openNextInningsModal = () => {
    const { battingSide, bowlingSide } = getNextInningsSides();
    const nextBatPlayers = snapshots.filter((p) => p.side === battingSide && p.isPlaying);
    const nextBowlPlayers = snapshots.filter((p) => p.side === bowlingSide && p.isPlaying);
    setNextStriker(nextBatPlayers[0]?.playerId ?? '');
    setNextNonStriker(nextBatPlayers[1]?.playerId ?? '');
    setNextBowler(
      nextBowlPlayers.find((p) => p.playingRole === 'bowler' || p.playingRole === 'all_rounder')?.playerId ??
        nextBowlPlayers[0]?.playerId ??
        ''
    );
    setNextInningsOpen(true);
  };

  const handleQuickRun = async (runs: number) => {
    if (!canScore) return;
    await triggerTapHaptic(hapticsOn);
    await recordBall({
      strikerId: activeInnings.strikerId!,
      nonStrikerId: activeInnings.nonStrikerId!,
      bowlerId: activeInnings.currentBowlerId!,
      batRuns: runs,
      extraType: 'none',
    });
  };

  const openRetireModal = (kind: 'retired_hurt' | 'retired_out') => {
    setRetireKind(kind);
    setRetirePlayerId(activeInnings.strikerId ?? '');
    setRetireReplacementId(activeInnings.availableNextBatters[0]?.playerId ?? '');
    setMoreActionsOpen(false);
    setRetireDialogOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface-light dark:bg-surface-dark pb-4">
      <TopBar
        title={`${teamA.shortNameSnapshot} vs ${teamB.shortNameSnapshot}`}
        subtitle={`${bundle.match.format} • ${bundle.match.venue}`}
        onBack={() => goBack()}
        rightAction={
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Full Scorecard"
              onClick={() => navigate({ name: 'match_scorecard', matchId: bundle.match.id })}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <FileSpreadsheet className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Share Match"
              onClick={() => navigate({ name: 'match_share', matchId: bundle.match.id })}
              className="p-2 rounded-xl text-emeraldDeep-700 dark:text-limeAccent-400 hover:bg-emeraldDeep-50 dark:hover:bg-slate-800"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>
        }
      />

      <div className="mx-auto max-w-lg w-full flex-1 flex flex-col justify-between p-3 gap-2.5">
        {/* Top Scoreboard Card */}
        <div className="space-y-2.5">
          {!isOwner && (
            <div className="rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 px-3 py-2 flex items-center justify-between text-xs text-amber-900 dark:text-amber-200">
              <span className="flex items-center gap-1.5 font-bold">
                <Lock className="w-3.5 h-3.5" /> Live Sync Viewer (Read-Only)
              </span>
              <button
                type="button"
                onClick={() => navigate({ name: 'sync_status', matchId: bundle.match.id })}
                className="underline font-bold"
              >
                Sync Status
              </button>
            </div>
          )}

          <div className="rounded-3xl bg-gradient-to-br from-emeraldDeep-700 via-emeraldDeep-800 to-navyDark-950 text-white p-4 shadow-elevated relative overflow-hidden">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-black tracking-wider uppercase flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
                    {activeInnings.inningsType === 'super_over'
                      ? `SUPER OVER #${activeInnings.superOverNumber}`
                      : `INN ${activeInnings.inningsNumber}`}
                  </span>
                  <span className="text-xs font-semibold text-slate-300">
                    vs {bowlingTeam.shortNameSnapshot}
                  </span>
                </div>
                <div className="flex items-baseline gap-2.5 mt-1.5">
                  <span className="text-sm font-extrabold tracking-wide text-sky-200">
                    {battingTeam.shortNameSnapshot}
                  </span>
                  <span className="text-4xl font-black tracking-tight tabular-nums font-display">
                    {activeInnings.totalRuns}/{activeInnings.wickets}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-0.5 tabular-nums font-semibold">
                  Overs: <strong className="text-white">{activeInnings.oversDisplay}</strong>
                  {activeInnings.maxOvers !== null ? ` / ${activeInnings.maxOvers}` : ''}
                </p>
              </div>

              <div className="text-right space-y-1">
                {activeInnings.target !== null && (
                  <div className="px-2.5 py-1 rounded-xl bg-white/10 backdrop-blur-xs">
                    <div className="text-[10px] uppercase tracking-wider text-sky-200 font-bold">Target</div>
                    <div className="text-base font-black tabular-nums">{activeInnings.target}</div>
                  </div>
                )}
                <div className="text-[11px] font-mono text-slate-300 tabular-nums">
                  CRR <strong className="text-white">{activeInnings.currentRunRate.toFixed(2)}</strong>
                </div>
                {activeInnings.requiredRunRate !== null && (
                  <div className="text-[11px] font-mono text-limeAccent-400 tabular-nums">
                    RRR <strong>{activeInnings.requiredRunRate.toFixed(2)}</strong>
                  </div>
                )}
              </div>
            </div>

            {activeInnings.target !== null && !isInningsFinished && (
              <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between text-xs">
                <span className="text-limeAccent-400 font-bold">
                  Need {activeInnings.remainingRuns} run{activeInnings.remainingRuns === 1 ? '' : 's'}
                  {activeInnings.remainingBalls !== null
                    ? ` from ${activeInnings.remainingBalls} ball${activeInnings.remainingBalls === 1 ? '' : 's'}`
                    : ''}
                </span>
                <span className="text-[11px] text-slate-300">
                  P&apos;ship {activeInnings.currentPartnership?.runs ?? 0}({activeInnings.currentPartnership?.balls ?? 0})
                </span>
              </div>
            )}

            {activeInnings.target === null && (
              <div className="mt-2.5 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-300">
                <span>
                  Partnership: <strong className="text-white">{activeInnings.currentPartnership?.runs ?? 0}</strong> (
                  {activeInnings.currentPartnership?.balls ?? 0}b)
                </span>
                <span>
                  Extras: <strong className="text-white">{activeInnings.extras.total}</strong>
                </span>
              </div>
            )}
            {testLead && (
              <div className="mt-1.5 text-[11px] font-bold text-limeAccent-400">
                {testLead.leadText}
              </div>
            )}
          </div>

          {/* Active Indicators (Free Hit & Powerplay) */}
          {(activeInnings.isNextBallFreeHit || activeInnings.powerplay.activePeriod) && (
            <div className="flex gap-2">
              {activeInnings.isNextBallFreeHit && (
                <div className="flex-1 rounded-xl bg-limeAccent-400 text-navyDark-950 px-3 py-1.5 flex items-center justify-center gap-1.5 text-xs font-black tracking-wider uppercase shadow-sm animate-pulse">
                  <Zap className="w-4 h-4 fill-current" /> FREE HIT
                </div>
              )}
              {activeInnings.powerplay.activePeriod && (
                <div className="flex-1 rounded-xl bg-emeraldDeep-800 text-white px-3 py-1.5 flex items-center justify-between text-[11px] font-bold">
                  <span>{activeInnings.powerplay.activePeriod.name}</span>
                  <span className="text-limeAccent-400 tabular-nums">
                    {activeInnings.powerplay.powerplayRuns}/{activeInnings.powerplay.powerplayWickets} (
                    {activeInnings.powerplay.oversRemainingInPowerplay} ov left)
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Batters & Bowler Strip */}
          <Card className="p-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              {[
                { stats: strikerStats, isStriker: true },
                { stats: nonStrikerStats, isStriker: false },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl p-2 border ${
                    item.isStriker
                      ? 'bg-emeraldDeep-50/70 dark:bg-emeraldDeep-900/30 border-emeraldDeep-500/40'
                      : 'bg-slate-50 dark:bg-navyDark-900 border-slate-200/70 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold truncate">
                      {item.stats?.playerName ?? 'Select Batter'}
                      {item.isStriker ? ' *' : ''}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1 tabular-nums">
                    <span className="text-base font-black text-slate-900 dark:text-white">
                      {item.stats?.runs ?? 0}
                      <span className="text-[11px] font-semibold text-slate-500 ml-0.5">
                        ({item.stats?.ballsFaced ?? 0})
                      </span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      SR {item.stats ? item.stats.strikeRate.toFixed(0) : '0'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => isOwner && setBowlerPickerOpen(true)}
                className="flex items-center gap-2 text-left min-w-0"
              >
                <Badge tone="navy">BOWL</Badge>
                <span className="text-xs font-bold truncate">{bowlerName}</span>
              </button>
              <span className="text-xs font-mono font-bold tabular-nums text-slate-700 dark:text-slate-300">
                {bowlerStats
                  ? `${bowlerStats.oversDisplay}-${bowlerStats.maidens}-${bowlerStats.runsConceded}-${bowlerStats.wickets}`
                  : '0.0-0-0-0'}
              </span>
            </div>
          </Card>

          {/* Last 6 Balls / Current Over */}
          <Card className="p-2.5 flex items-center justify-between gap-2 overflow-x-auto">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 shrink-0">
              This Over
            </span>
            <div className="flex items-center gap-1.5 flex-1 justify-end">
              {(activeInnings.currentOverBalls.length > 0
                ? activeInnings.currentOverBalls
                : activeInnings.lastSixBalls
              ).map((b) => (
                <BallPill
                  key={b.eventId}
                  ball={b}
                  onClick={() => {
                    if (isOwner) setEditLastOpen(true);
                  }}
                />
              ))}
              {activeInnings.lastSixBalls.length === 0 && (
                <span className="text-[11px] text-slate-400">Waiting for first ball...</span>
              )}
            </div>
          </Card>
        </div>

        {/* Status Banner when Innings or Match Ends */}
        {matchResult?.isDecided ? (
          <Card className="p-4 bg-gradient-to-br from-emeraldDeep-700 via-emeraldDeep-800 to-navyDark-950 text-white space-y-3 text-center">
            <Trophy className="w-8 h-8 text-limeAccent-400 mx-auto" />
            <div>
              <h3 className="text-lg font-black">{matchResult.summaryText}</h3>
              <p className="text-xs text-sky-200 mt-0.5">Match Completed</p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1 !bg-white/10 !border-white/20 !text-white"
                onClick={() => navigate({ name: 'match_scorecard', matchId: bundle.match.id })}
              >
                Full Scorecard
              </Button>
              <Button
                variant="accent"
                className="flex-1"
                onClick={() => replaceRoute({ name: 'match_summary', matchId: bundle.match.id })}
              >
                Match Summary
              </Button>
            </div>
          </Card>
        ) : matchResult?.needsSuperOver ? (
          <Card className="p-4 bg-navyDark-900 text-white space-y-3 text-center">
            <h3 className="text-base font-black">{matchResult.summaryText}</h3>
            <div className="flex gap-2">
              {isOwner && (
                <Button variant="accent" className="flex-1" onClick={() => setSuperOverOpen(true)}>
                  Start Super Over
                </Button>
              )}
              <Button
                variant="outline"
                className="flex-1 !bg-white/10 !border-white/20 !text-white"
                onClick={() => replaceRoute({ name: 'match_summary', matchId: bundle.match.id })}
              >
                View Summary
              </Button>
            </div>
          </Card>
        ) : isInningsFinished ? (
          <Card className="p-4 bg-gradient-to-br from-emeraldDeep-700 via-emeraldDeep-800 to-navyDark-950 text-white space-y-3 text-center">
            <h3 className="text-base font-black">
              Innings {activeInnings.inningsNumber} Complete ({activeInnings.totalRuns}/{activeInnings.wickets})
            </h3>
            {followOnEligible && (
              <p className="text-xs text-limeAccent-400 font-bold">
                Follow-on available! Lead is {inningsStates[0].totalRuns - inningsStates[1].totalRuns} runs.
              </p>
            )}
            {isOwner && (
              <div className="flex gap-2">
                <Button variant="outline" className="!bg-white/10 !border-white/20 !text-white" onClick={() => setConfirmUndoOpen(true)}>
                  Undo Last Ball
                </Button>
                <Button variant="accent" className="flex-1" onClick={openNextInningsModal}>
                  Start Innings {bundle.innings.length + 1}
                </Button>
              </div>
            )}
          </Card>
        ) : (
          /* One-Handed Scoring Keypad */
          <div className="space-y-2 pt-1">
            {activeInnings.needsNextBatter && isOwner && (
              <Button variant="accent" size="lg" className="w-full" onClick={() => {}}>
                Select Incoming Batter Below
              </Button>
            )}

            <div className="grid grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={!canScore}
                  onClick={() => handleQuickRun(r)}
                  className="h-14 rounded-2xl bg-white dark:bg-surface-darkCard border border-slate-200 dark:border-slate-700 text-xl font-black text-slate-900 dark:text-white shadow-xs active:scale-95 transition-transform disabled:opacity-45"
                >
                  {r}
                </button>
              ))}

              <button
                type="button"
                disabled={!canScore}
                onClick={() => handleQuickRun(4)}
                className="h-14 rounded-2xl bg-emeraldDeep-700 text-white text-xl font-black shadow-sm active:scale-95 transition-transform disabled:opacity-45"
              >
                4
              </button>
              <button
                type="button"
                disabled={!canScore}
                onClick={() => handleQuickRun(5)}
                className="h-14 rounded-2xl bg-white dark:bg-surface-darkCard border border-slate-200 dark:border-slate-700 text-xl font-black text-slate-900 dark:text-white shadow-xs active:scale-95 transition-transform disabled:opacity-45"
              >
                5
              </button>
              <button
                type="button"
                disabled={!canScore}
                onClick={() => handleQuickRun(6)}
                className="h-14 rounded-2xl bg-limeAccent-400 text-navyDark-950 text-xl font-black shadow-sm active:scale-95 transition-transform disabled:opacity-45"
              >
                6
              </button>
              <button
                type="button"
                disabled={!canScore}
                onClick={() => {
                  setWicketExtraContext({ extraType: 'none', additionalRuns: 0 });
                  setWicketOpen(true);
                }}
                className="h-14 rounded-2xl bg-rose-600 text-white text-sm font-black tracking-wide uppercase shadow-sm active:scale-95 transition-transform disabled:opacity-45"
              >
                OUT
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  ['wide', 'WD'],
                  ['noball', 'NB'],
                  ['bye', 'BYE'],
                  ['legbye', 'LB'],
                  ['penalty', 'PEN'],
                ] as const
              ).map(([type, label]) => (
                <button
                  key={type}
                  type="button"
                  disabled={!canScore}
                  onClick={() => {
                    setExtrasInitialType(type);
                    setExtrasOpen(true);
                  }}
                  className="h-11 rounded-xl bg-amber-100/90 dark:bg-amber-950/50 border border-amber-300/70 dark:border-amber-800 text-amber-950 dark:text-amber-200 text-xs font-extrabold active:scale-95 transition-transform disabled:opacity-45"
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                disabled={!isOwner || busy}
                onClick={() => setConfirmUndoOpen(true)}
                className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Undo
              </button>
              <button
                type="button"
                disabled={!isOwner || !latestDelivery}
                onClick={() => setEditLastOpen(true)}
                className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-40"
              >
                <Pencil className="w-3.5 h-3.5" /> Edit
              </button>
              <button
                type="button"
                disabled={!isOwner || busy}
                onClick={() => swapStrike()}
                className="h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-40"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" /> Strike
              </button>
              <button
                type="button"
                onClick={() => setMoreActionsOpen(true)}
                className="h-10 rounded-xl bg-navyDark-900 dark:bg-slate-700 text-white text-xs font-bold flex items-center justify-center gap-1"
              >
                <MoreHorizontal className="w-4 h-4" /> More
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Wicket Dialog */}
      <WicketSelectionDialog
        open={wicketOpen}
        onClose={() => setWicketOpen(false)}
        innings={activeInnings}
        battingSquad={battingSquad}
        bowlingSquad={bowlingSquad}
        rules={bundle.match.rules}
        extraType={wicketExtraContext.extraType}
        onConfirm={async ({ wicket, batRuns, additionalExtraRuns }) => {
          await triggerTapHaptic(hapticsOn);
          await recordBall({
            strikerId: activeInnings.strikerId!,
            nonStrikerId: activeInnings.nonStrikerId!,
            bowlerId: activeInnings.currentBowlerId!,
            batRuns: batRuns ?? 0,
            extraType: wicketExtraContext.extraType,
            additionalExtraRuns: additionalExtraRuns || wicketExtraContext.additionalRuns,
            wicket,
          });
        }}
      />

      {/* Extras Dialog */}
      <ExtrasSelectionDialog
        open={extrasOpen}
        initialType={extrasInitialType}
        rules={bundle.match.rules}
        onClose={() => setExtrasOpen(false)}
        onSubmit={async (payload) => {
          await triggerTapHaptic(hapticsOn);
          await recordBall({
            strikerId: activeInnings.strikerId!,
            nonStrikerId: activeInnings.nonStrikerId!,
            bowlerId: activeInnings.currentBowlerId!,
            batRuns: payload.batRuns,
            extraType: payload.extraType,
            additionalExtraRuns: payload.additionalExtraRuns,
            penaltyRuns: payload.penaltyRuns,
            penaltyAwardedTo: payload.penaltyAwardedTo,
            notes: payload.notes,
          });
        }}
        onTriggerWicket={(exType, addRuns) => {
          setWicketExtraContext({ extraType: exType, additionalRuns: addRuns });
          setWicketOpen(true);
        }}
      />

      {/* Auto Incoming Batter Dialog */}
      <BatterSelectionDialog
        open={isOwner && activeInnings.needsNextBatter && !isInningsFinished}
        availableBatters={activeInnings.availableNextBatters}
        retiredHurtIds={activeInnings.retiredHurtPlayerIds}
        onSelect={async (playerId) => {
          await selectIncomingBatter(playerId);
        }}
      />

      {/* Bowler Selection Dialog */}
      <BowlerSelectionDialog
        open={isOwner && bowlerPickerOpen && !isInningsFinished && !activeInnings.needsNextBatter}
        innings={activeInnings}
        onClose={() => {
          if (!activeInnings.needsNextBowler) setBowlerPickerOpen(false);
        }}
        onSelect={async (bowlerId) => {
          await selectBowler(bowlerId);
          setBowlerPickerOpen(false);
        }}
      />

      {/* Edit Last Ball Dialog */}
      <EditBallDialog
        open={editLastOpen}
        delivery={latestDelivery}
        bowlingSquad={bowlingSquad}
        onClose={() => setEditLastOpen(false)}
        onSave={async (deliveryId, patch) => {
          await editDelivery(deliveryId, patch);
          showToast('Last delivery updated');
        }}
      />

      {/* More Scoring Actions Sheet */}
      <BottomSheet open={moreActionsOpen} onClose={() => setMoreActionsOpen(false)} title="Match Controls">
        <div className="grid grid-cols-2 gap-2.5">
          {isOwner && (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setMoreActionsOpen(false);
                  setBowlerPickerOpen(true);
                }}
              >
                <UserCheck className="w-4 h-4" /> Change Bowler
              </Button>
              <Button variant="outline" onClick={() => openRetireModal('retired_hurt')}>
                Retired Hurt
              </Button>
              <Button variant="outline" onClick={() => openRetireModal('retired_out')}>
                Retired Out
              </Button>
              {bundle.match.rules.dlsEnabled && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setMoreActionsOpen(false);
                    setDlsOpen(true);
                  }}
                >
                  <CloudRain className="w-4 h-4" /> Rain / DLS
                </Button>
              )}
              <Button
                variant="outline"
                onClick={async () => {
                  await declareInnings();
                  setMoreActionsOpen(false);
                  showToast('Innings declared / closed');
                }}
              >
                <Flag className="w-4 h-4" /> Declare / End Inn
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  await forfeitInnings();
                  setMoreActionsOpen(false);
                  showToast('Innings forfeited');
                }}
              >
                Forfeit Innings
              </Button>
            </>
          )}
          <Button
            variant="primary"
            onClick={() => {
              setMoreActionsOpen(false);
              navigate({ name: 'match_scorecard', matchId: bundle.match.id });
            }}
          >
            Full Scorecard
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setMoreActionsOpen(false);
              navigate({ name: 'match_share', matchId: bundle.match.id });
            }}
          >
            Share / Sync
          </Button>
        </div>
      </BottomSheet>

      {/* Retire Hurt / Out Modal */}
      <BottomSheet
        open={retireDialogOpen}
        onClose={() => setRetireDialogOpen(false)}
        title={retireKind === 'retired_hurt' ? 'Batter Retired Hurt' : 'Batter Retired Out'}
      >
        <div className="space-y-3">
          <Select label="Leaving Batter" value={retirePlayerId} onChange={(e) => setRetirePlayerId(e.target.value)}>
            {[activeInnings.strikerId, activeInnings.nonStrikerId].filter(Boolean).map((id) => (
              <option key={id} value={id!}>
                {battingSquad.find((p) => p.playerId === id)?.fullName}
              </option>
            ))}
          </Select>
          <Select
            label="Replacement Batter"
            value={retireReplacementId}
            onChange={(e) => setRetireReplacementId(e.target.value)}
          >
            <option value="">Select after leaving</option>
            {activeInnings.availableNextBatters.map((p) => (
              <option key={p.playerId} value={p.playerId}>
                {p.fullName}
              </option>
            ))}
          </Select>
          <Button
            className="w-full"
            onClick={async () => {
              await retireBatter(retirePlayerId, retireKind, retireReplacementId || undefined);
              setRetireDialogOpen(false);
              showToast('Batter status updated');
            }}
          >
            Confirm
          </Button>
        </div>
      </BottomSheet>

      {/* Start Next Innings Dialog */}
      <BottomSheet
        open={nextInningsOpen}
        onClose={() => setNextInningsOpen(false)}
        title={`Start Innings ${bundle.innings.length + 1}`}
      >
        <div className="space-y-3.5">
          {followOnEligible && (
            <label className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-xs font-bold">
              <input
                type="checkbox"
                checked={enforceFollowOn}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setEnforceFollowOn(checked);
                  const batSide = checked ? activeInnings.battingSide : activeInnings.bowlingSide;
                  const bowlSide = checked ? activeInnings.bowlingSide : activeInnings.battingSide;
                  const batList = snapshots.filter((p) => p.side === batSide && p.isPlaying);
                  const bowlList = snapshots.filter((p) => p.side === bowlSide && p.isPlaying);
                  setNextStriker(batList[0]?.playerId ?? '');
                  setNextNonStriker(batList[1]?.playerId ?? '');
                  setNextBowler(bowlList[0]?.playerId ?? '');
                }}
              />
              Enforce Follow-On (team trails by {inningsStates[0].totalRuns - inningsStates[1].totalRuns} runs)
            </label>
          )}
          <Select label="Opening Striker" value={nextStriker} onChange={(e) => setNextStriker(e.target.value)}>
            {snapshots
              .filter((p) => p.side === getNextInningsSides().battingSide && p.isPlaying)
              .map((p) => (
                <option key={p.playerId} value={p.playerId}>
                  {p.fullName}
                </option>
              ))}
          </Select>
          <Select label="Opening Non-Striker" value={nextNonStriker} onChange={(e) => setNextNonStriker(e.target.value)}>
            {snapshots
              .filter((p) => p.side === getNextInningsSides().battingSide && p.isPlaying)
              .map((p) => (
                <option key={p.playerId} value={p.playerId}>
                  {p.fullName}
                </option>
              ))}
          </Select>
          <Select label="Opening Bowler" value={nextBowler} onChange={(e) => setNextBowler(e.target.value)}>
            {snapshots
              .filter((p) => p.side === getNextInningsSides().bowlingSide && p.isPlaying)
              .map((p) => (
                <option key={p.playerId} value={p.playerId}>
                  {p.fullName}
                </option>
              ))}
          </Select>
          <Button
            variant="accent"
            size="xl"
            className="w-full"
            onClick={async () => {
              const sides = getNextInningsSides();
              const isSecondSoHalf =
                activeInnings.inningsType === 'super_over' &&
                inningsStates.filter((i) => i.inningsType === 'super_over').length % 2 === 1;
              await startNextInnings({
                battingSide: sides.battingSide,
                bowlingSide: sides.bowlingSide,
                openingStrikerId: nextStriker,
                openingNonStrikerId: nextNonStriker,
                openingBowlerId: nextBowler,
                inningsType: isSecondSoHalf ? 'super_over' : 'regular',
                superOverNumber: isSecondSoHalf ? activeInnings.superOverNumber : 0,
                isFollowOn: followOnEligible && enforceFollowOn,
              });
              setNextInningsOpen(false);
            }}
          >
            Begin Innings {bundle.innings.length + 1}
          </Button>
        </div>
      </BottomSheet>

      <DlsInterruptionDialog
        open={dlsOpen}
        onClose={() => setDlsOpen(false)}
        bundle={bundle}
        inningsStates={inningsStates}
        activeInnings={activeInnings}
        onApply={async (params) => {
          await applyRainInterruption(params);
          showToast('DLS interruption & target updated');
        }}
      />

      <SuperOverDialog
        open={superOverOpen}
        onClose={() => setSuperOverOpen(false)}
        bundle={bundle}
        inningsStates={inningsStates}
        onStartSuperOver={async (params) => {
          await startNextInnings(params);
          showToast(`Super Over #${params.superOverNumber} started!`);
        }}
      />

      <ConfirmDialog
        open={confirmUndoOpen}
        title="Undo Last Ball?"
        message="This removes the latest recorded delivery and restores the exact previous score, strike, and bowler stats."
        confirmLabel="Undo Ball"
        danger
        onCancel={() => setConfirmUndoOpen(false)}
        onConfirm={async () => {
          await undoLast();
          setConfirmUndoOpen(false);
          showToast('Undid last event');
        }}
      />
    </div>
  );
}
