import { create } from 'zustand';
import { teamRepo, type CreateTeamInput, type UpdateTeamInput } from '../db/repositories/teamRepo';
import type { TeamWithRoster } from '../db/types';

interface TeamStoreState {
  teams: TeamWithRoster[];
  loading: boolean;
  loadTeams: () => Promise<void>;
  createTeam: (input: CreateTeamInput) => Promise<string>;
  updateTeam: (input: UpdateTeamInput) => Promise<void>;
  deleteTeam: (teamId: string) => Promise<void>;
  addPlayerToTeam: (teamId: string, playerId: string, isXi?: boolean) => Promise<void>;
  removePlayerFromTeam: (teamId: string, playerId: string) => Promise<void>;
  setPlayerDefaultXi: (teamId: string, playerId: string, isXi: boolean) => Promise<void>;
  transferPlayer: (playerId: string, fromTeamId: string | null, toTeamId: string, keepInOld?: boolean) => Promise<void>;
  importSquadJson: (jsonText: string, targetTeamId?: string) => Promise<{ teamId: string; importedPlayers: number }>;
}

export const useTeamStore = create<TeamStoreState>((set, get) => ({
  teams: [],
  loading: false,

  loadTeams: async () => {
    set({ loading: true });
    try {
      const teams = await teamRepo.listTeamsWithRoster();
      set({ teams, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  createTeam: async (input) => {
    const created = await teamRepo.createTeam(input);
    await get().loadTeams();
    return created.id;
  },

  updateTeam: async (input) => {
    await teamRepo.updateTeam(input);
    await get().loadTeams();
  },

  deleteTeam: async (teamId) => {
    await teamRepo.deleteTeam(teamId);
    await get().loadTeams();
  },

  addPlayerToTeam: async (teamId, playerId, isXi = true) => {
    await teamRepo.addPlayerToTeam(teamId, playerId, isXi);
    await get().loadTeams();
  },

  removePlayerFromTeam: async (teamId, playerId) => {
    await teamRepo.removePlayerFromTeam(teamId, playerId);
    await get().loadTeams();
  },

  setPlayerDefaultXi: async (teamId, playerId, isXi) => {
    await teamRepo.setPlayerDefaultXi(teamId, playerId, isXi);
    await get().loadTeams();
  },

  transferPlayer: async (playerId, fromTeamId, toTeamId, keepInOld = false) => {
    await teamRepo.transferPlayer(playerId, fromTeamId, toTeamId, keepInOld);
    await get().loadTeams();
  },

  importSquadJson: async (jsonText, targetTeamId) => {
    const res = await teamRepo.importSquadJson(jsonText, targetTeamId);
    await get().loadTeams();
    return res;
  },
}));

