import { create } from 'zustand';
import { matchRepo } from '../db/repositories/matchRepo';
import { computeAllInningsStates, scoringRepo } from '../db/repositories/scoringRepo';
import type { FullMatchBundle } from '../db/types';
import type { InningsState, MatchResultSummary, RecordBallInput, TeamSide } from '../engine/types';
import { calculateMatchResult } from '../engine/matchResultCalculator';
import { synchronizationManager } from '../sync/synchronizationManager';
import { useMatchStore } from './useMatchStore';

interface LiveScoringState {
  bundle: FullMatchBundle | null;
  inningsStates: InningsState[];
  activeInnings: InningsState | null;
  matchResult: MatchResultSummary | null;
  busy: boolean;
  lastError: string | null;
  loadMatch: (matchId: string) => Promise<void>;
  applyBundle: (bundle: FullMatchBundle) => void;
  recordBall: (input: RecordBallInput) => Promise<boolean>;
  undoLast: () => Promise<void>;
  editDelivery: (deliveryId: string, patch: Partial<RecordBallInput>) => Promise<void>;
  selectIncomingBatter: (playerId: string) => Promise<void>;
  selectBowler: (bowlerId: string) => Promise<void>;
  retireBatter: (playerId: string, kind: 'retired_hurt' | 'retired_out', newBatterId?: string) => Promise<void>;
  swapStrike: () => Promise<void>;
  declareInnings: () => Promise<void>;
  forfeitInnings: () => Promise<void>;
  awardPenaltyRuns: (runs: number, awardedTo: 'batting' | 'bowling', notes: string) => Promise<void>;
  startNextInnings: (params: {
    battingSide: TeamSide;
    bowlingSide: TeamSide;
    openingStrikerId: string;
    openingNonStrikerId: string;
    openingBowlerId: string;
    inningsType?: 'regular' | 'super_over';
    superOverNumber?: number;
    isFollowOn?: boolean;
  }) => Promise<void>;
  applyRainInterruption: (params: {
    reason: string;
    revisedOvers: number;
    externalOfficialTarget?: number | null;
    notes?: string;
  }) => Promise<void>;
}

function deriveState(bundle: FullMatchBundle) {
  const inningsStates = computeAllInningsStates(bundle);
  const activeInnings =
    inningsStates.find((i) => i.inningsNumber === bundle.match.currentInningsNumber) ??
    inningsStates[inningsStates.length - 1] ??
    null;
  const teamA = bundle.teams.find((t) => t.side === 'A');
  const teamB = bundle.teams.find((t) => t.side === 'B');
  const matchResult =
    teamA && teamB
      ? calculateMatchResult({
          rules: bundle.match.rules,
          teamAId: teamA.teamId,
          teamBId: teamB.teamId,
          teamAName: teamA.teamNameSnapshot,
          teamBName: teamB.teamNameSnapshot,
          inningsStates,
        })
      : null;

  return { bundle, inningsStates, activeInnings, matchResult };
}

function commitUpdatedBundle(
  set: (partial: Partial<LiveScoringState>) => void,
  updated: FullMatchBundle,
  broadcast = false
) {
  set({ ...deriveState(updated), busy: false, lastError: null });
  useMatchStore.getState().upsertMatchBundle(updated);
  if (broadcast) {
    synchronizationManager.broadcastMatchUpdate(updated.match.id).catch(() => {});
  }
}

export const useLiveScoringStore = create<LiveScoringState>((set, get) => ({
  bundle: null,
  inningsStates: [],
  activeInnings: null,
  matchResult: null,
  busy: false,
  lastError: null,

  loadMatch: async (matchId) => {
    if (get().bundle?.match.id !== matchId) {
      set({ bundle: null, inningsStates: [], activeInnings: null, matchResult: null, lastError: null });
    }
    const b = await matchRepo.getFullMatchBundle(matchId);
    if (!b) return;
    commitUpdatedBundle(set, b, false);
  },

  applyBundle: (bundle) => {
    commitUpdatedBundle(set, bundle, false);
  },

  recordBall: async (input) => {
    const { bundle, activeInnings, busy } = get();
    if (!bundle || !activeInnings || busy) return false;
    set({ busy: true, lastError: null });
    try {
      const updated = await scoringRepo.recordBall(bundle.match.id, activeInnings.inningsId, input);
      commitUpdatedBundle(set, updated, true);
      return true;
    } catch (err) {
      set({ busy: false, lastError: err instanceof Error ? err.message : 'Failed to score delivery' });
      return false;
    }
  },

  undoLast: async () => {
    const { bundle, activeInnings, busy } = get();
    if (!bundle || !activeInnings || busy) return;
    set({ busy: true, lastError: null });
    try {
      const updated = await scoringRepo.undoLastEvent(bundle.match.id, activeInnings.inningsId);
      commitUpdatedBundle(set, updated, true);
    } catch (err) {
      set({ busy: false, lastError: err instanceof Error ? err.message : 'Undo failed' });
    }
  },

  editDelivery: async (deliveryId, patch) => {
    const { bundle, activeInnings, busy } = get();
    if (!bundle || !activeInnings || busy) return;
    set({ busy: true, lastError: null });
    try {
      const updated = await scoringRepo.editDelivery(bundle.match.id, activeInnings.inningsId, deliveryId, patch);
      commitUpdatedBundle(set, updated, true);
    } catch (err) {
      set({ busy: false, lastError: err instanceof Error ? err.message : 'Edit failed' });
    }
  },

  selectIncomingBatter: async (playerId) => {
    const { bundle, activeInnings } = get();
    if (!bundle || !activeInnings) return;
    const updated = await scoringRepo.assignIncomingBatter(bundle.match.id, activeInnings.inningsId, playerId);
    commitUpdatedBundle(set, updated, true);
  },

  selectBowler: async (bowlerId) => {
    const { bundle, activeInnings } = get();
    if (!bundle || !activeInnings) return;
    const updated = await scoringRepo.appendSimpleEvent({
      matchId: bundle.match.id,
      inningsId: activeInnings.inningsId,
      eventKind: 'bowler_change',
      bowlerId,
      notes: 'Bowler selected',
    });
    commitUpdatedBundle(set, updated, true);
  },

  retireBatter: async (playerId, kind, newBatterId) => {
    const { bundle, activeInnings } = get();
    if (!bundle || !activeInnings) return;
    const updated = await scoringRepo.appendSimpleEvent({
      matchId: bundle.match.id,
      inningsId: activeInnings.inningsId,
      eventKind: kind,
      strikerId: playerId,
      notes: kind === 'retired_hurt' ? 'Retired Hurt' : 'Retired Out',
      payload: { retiredPlayerId: playerId, newBatterId: newBatterId ?? null },
    });
    commitUpdatedBundle(set, updated, true);
  },

  swapStrike: async () => {
    const { bundle, activeInnings } = get();
    if (!bundle || !activeInnings) return;
    const updated = await scoringRepo.appendSimpleEvent({
      matchId: bundle.match.id,
      inningsId: activeInnings.inningsId,
      eventKind: 'strike_swap',
      notes: 'Manual strike swap',
    });
    commitUpdatedBundle(set, updated, true);
  },

  declareInnings: async () => {
    const { bundle, activeInnings } = get();
    if (!bundle || !activeInnings) return;
    const updated = await scoringRepo.appendSimpleEvent({
      matchId: bundle.match.id,
      inningsId: activeInnings.inningsId,
      eventKind: 'declaration',
      notes: 'Innings declared',
    });
    commitUpdatedBundle(set, updated, true);
  },

  forfeitInnings: async () => {
    const { bundle, activeInnings } = get();
    if (!bundle || !activeInnings) return;
    const updated = await scoringRepo.appendSimpleEvent({
      matchId: bundle.match.id,
      inningsId: activeInnings.inningsId,
      eventKind: 'forfeiture',
      notes: 'Innings forfeited',
    });
    commitUpdatedBundle(set, updated, true);
  },

  awardPenaltyRuns: async (runs, awardedTo, notes) => {
    const { bundle, activeInnings } = get();
    if (!bundle || !activeInnings) return;
    const updated = await scoringRepo.appendSimpleEvent({
      matchId: bundle.match.id,
      inningsId: activeInnings.inningsId,
      eventKind: 'penalty',
      penaltyRuns: runs,
      penaltyAwardedTo: awardedTo,
      notes,
    });
    commitUpdatedBundle(set, updated, true);
  },

  startNextInnings: async (params) => {
    const { bundle } = get();
    if (!bundle) return;
    const updated = await scoringRepo.startNextInnings({
      matchId: bundle.match.id,
      ...params,
    });
    commitUpdatedBundle(set, updated, true);
  },

  applyRainInterruption: async (params) => {
    const { bundle, activeInnings } = get();
    if (!bundle || !activeInnings) return;
    const updated = await scoringRepo.applyRainInterruption({
      matchId: bundle.match.id,
      inningsId: activeInnings.inningsId,
      ...params,
    });
    commitUpdatedBundle(set, updated, true);
  },
}));
