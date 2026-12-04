import { create } from 'zustand';
import { settingsRepo, type AppSettingsData } from '../db/repositories/settingsRepo';
import { getDatabase } from '../db/adapter';

export type MainTab = 'home' | 'matches' | 'teams' | 'players' | 'more';

export type AppRoute =
  | { name: 'home' }
  | { name: 'matches' }
  | { name: 'teams' }
  | { name: 'team_create'; teamId?: string }
  | { name: 'team_detail'; teamId: string }
  | { name: 'team_stats'; teamId: string }
  | { name: 'players' }
  | { name: 'player_create'; playerId?: string; preselectTeamId?: string }
  | { name: 'player_profile'; playerId: string }
  | { name: 'match_wizard' }
  | { name: 'toss'; matchId: string }
  | { name: 'live_scoring'; matchId: string }
  | { name: 'match_scorecard'; matchId: string; initialTab?: 'batting' | 'bowling' | 'commentary' | 'summary' }
  | { name: 'match_summary'; matchId: string }
  | { name: 'match_share'; matchId: string }
  | { name: 'qr_pairing'; matchId?: string; initialMode?: 'host' | 'join' }
  | { name: 'sync_status'; matchId?: string }
  | { name: 'more' }
  | { name: 'settings' }
  | { name: 'backup_restore' };

interface AppState {
  ready: boolean;
  showSplash: boolean;
  settings: AppSettingsData | null;
  activeTab: MainTab;
  routeStack: AppRoute[];
  toastMessage: string | null;
  initApp: () => Promise<void>;
  dismissSplash: () => void;
  completeOnboarding: (seedDemo?: boolean) => Promise<void>;
  setTab: (tab: MainTab) => void;
  navigate: (route: AppRoute) => void;
  replaceRoute: (route: AppRoute) => void;
  goBack: () => boolean;
  setTheme: (theme: 'light' | 'dark') => Promise<void>;
  updateSetting: (key: string, value: string) => Promise<void>;
  showToast: (msg: string) => void;
}

function applyThemeToDom(theme: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  ready: false,
  showSplash: true,
  settings: null,
  activeTab: 'home',
  routeStack: [{ name: 'home' }],
  toastMessage: null,

  initApp: async () => {
    await getDatabase();
    const settings = await settingsRepo.getAll();
    applyThemeToDom(settings.theme);

    // Automatically check if there's an active live match to restore on launch
    const db = await getDatabase();
    const liveMatch = await db.queryOne<{ id: string }>(
      "SELECT id FROM matches WHERE status = 'live' ORDER BY updated_at DESC LIMIT 1"
    );

    set({
      ready: true,
      settings,
      routeStack: liveMatch && settings.onboardingCompleted ? [{ name: 'home' }] : [{ name: 'home' }],
    });
  },

  dismissSplash: () => set({ showSplash: false }),

  completeOnboarding: async () => {
    await settingsRepo.set('onboarding_completed', 'true');
    const settings = await settingsRepo.getAll();
    set({ settings });
  },

  setTab: (tab) => {
    const rootRoute: AppRoute = { name: tab };
    set({ activeTab: tab, routeStack: [rootRoute] });
  },

  navigate: (route) => {
    set((state) => ({
      routeStack: [...state.routeStack, route],
    }));
  },

  replaceRoute: (route) => {
    set((state) => {
      const next = [...state.routeStack];
      if (next.length === 0) return { routeStack: [route] };
      next[next.length - 1] = route;
      return { routeStack: next };
    });
  },

  goBack: () => {
    const { routeStack } = get();
    if (routeStack.length <= 1) return false;
    set({ routeStack: routeStack.slice(0, -1) });
    return true;
  },

  setTheme: async (theme) => {
    applyThemeToDom(theme);
    await settingsRepo.set('theme', theme);
    const settings = await settingsRepo.getAll();
    set({ settings });
  },

  updateSetting: async (key, value) => {
    await settingsRepo.set(key, value);
    const settings = await settingsRepo.getAll();
    applyThemeToDom(settings.theme);
    set({ settings });
  },

  showToast: (msg) => {
    set({ toastMessage: msg });
    setTimeout(() => {
      if (get().toastMessage === msg) {
        set({ toastMessage: null });
      }
    }, 2800);
  },
}));

