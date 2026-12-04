import { create } from 'zustand';
import { matchRepo, type CreateMatchInput } from '../db/repositories/matchRepo';
import type { FullMatchBundle } from '../db/types';
import type { TossDecision } from '../engine/types';

interface MatchStoreState {
  matches: FullMatchBundle[];
  loading: boolean;
  loadMatches: () => Promise<void>;
  upsertMatchBundle: (bundle: FullMatchBundle) => void;
  createMatch: (input: CreateMatchInput) => Promise<FullMatchBundle>;
  setupToss: (params: {
    matchId: string;
    tossWinnerTeamId: string;
    tossDecision: TossDecision;
    openingStrikerId: string;
    openingNonStrikerId: string;
    openingBowlerId: string;
  }) => Promise<FullMatchBundle>;
  deleteMatch: (matchId: string) => Promise<void>;
  abandonMatch: (matchId: string, reason?: string) => Promise<void>;
}

export const useMatchStore = create<MatchStoreState>((set, get) => ({
  matches: [],
  loading: false,

  loadMatches: async () => {
    set({ loading: true });
    try {
      const matches = await matchRepo.listFullMatches();
      set({ matches, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  upsertMatchBundle: (bundle) => {
    set((state) => {
      const rest = state.matches.filter((m) => m.match.id !== bundle.match.id);
      const next = [bundle, ...rest].sort((a, b) =>
        b.match.updatedAt.localeCompare(a.match.updatedAt)
      );
      return { matches: next };
    });
  },

  createMatch: async (input) => {
    const created = await matchRepo.createMatch(input);
    await get().loadMatches();
    return created;
  },

  setupToss: async (params) => {
    const updated = await matchRepo.setupTossAndStartInnings(params);
    await get().loadMatches();
    return updated;
  },

  deleteMatch: async (matchId) => {
    await matchRepo.deleteMatch(matchId);
    await get().loadMatches();
  },

  abandonMatch: async (matchId, reason) => {
    await matchRepo.abandonMatch(matchId, reason);
    await get().loadMatches();
  },
}));

