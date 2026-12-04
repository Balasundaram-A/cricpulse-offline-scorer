import { create } from 'zustand';
import { playerRepo, type CreatePlayerInput, type PlayerWithTeams, type UpdatePlayerInput } from '../db/repositories/playerRepo';

interface PlayerStoreState {
  players: PlayerWithTeams[];
  loading: boolean;
  loadPlayers: () => Promise<void>;
  createPlayer: (input: CreatePlayerInput) => Promise<string>;
  updatePlayer: (input: UpdatePlayerInput) => Promise<void>;
  deletePlayer: (playerId: string) => Promise<void>;
}

export const usePlayerStore = create<PlayerStoreState>((set, get) => ({
  players: [],
  loading: false,

  loadPlayers: async () => {
    set({ loading: true });
    try {
      const players = await playerRepo.listPlayers();
      set({ players, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  createPlayer: async (input) => {
    const p = await playerRepo.createPlayer(input);
    await get().loadPlayers();
    return p.id;
  },

  updatePlayer: async (input) => {
    await playerRepo.updatePlayer(input);
    await get().loadPlayers();
  },

  deletePlayer: async (playerId) => {
    await playerRepo.deletePlayer(playerId);
    await get().loadPlayers();
  },
}));

