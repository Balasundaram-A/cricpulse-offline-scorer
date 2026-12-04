import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { App as CapApp } from '@capacitor/app';
import { useAppStore } from './store/useAppStore';
import { useTeamStore } from './store/useTeamStore';
import { usePlayerStore } from './store/usePlayerStore';
import { useMatchStore } from './store/useMatchStore';
import { useSyncStore } from './store/useSyncStore';
import { useLiveScoringStore } from './store/useLiveScoringStore';
import { SplashScreen } from './components/layout/SplashScreen';
import { OnboardingScreen } from './components/layout/OnboardingScreen';
import { BottomNav } from './components/layout/BottomNav';
import { HomeScreen } from './screens/HomeScreen';
import { MatchesScreen } from './screens/MatchesScreen';
import { TeamsScreen } from './screens/TeamsScreen';
import { CreateTeamScreen } from './screens/CreateTeamScreen';
import { TeamDetailScreen } from './screens/TeamDetailScreen';
import { TeamStatsScreen } from './screens/TeamStatsScreen';
import { PlayersScreen } from './screens/PlayersScreen';
import { CreatePlayerScreen } from './screens/CreatePlayerScreen';
import { PlayerProfileScreen } from './screens/PlayerProfileScreen';
import { MatchWizardScreen } from './screens/MatchWizardScreen';
import { TossScreen } from './screens/TossScreen';
import { LiveScoringScreen } from './screens/LiveScoringScreen';
import { MatchScorecardScreen } from './screens/MatchScorecardScreen';
import { MatchSummaryScreen } from './screens/MatchSummaryScreen';
import { MatchShareScreen } from './screens/MatchShareScreen';
import { QrPairingScreen } from './screens/QrPairingScreen';
import { SyncStatusScreen } from './screens/SyncStatusScreen';
import { MoreScreen } from './screens/MoreScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { BackupRestoreScreen } from './screens/BackupRestoreScreen';

const TOP_LEVEL_ROUTES = new Set(['home', 'matches', 'teams', 'players', 'more']);

export function App() {
  const {
    ready,
    showSplash,
    settings,
    activeTab,
    routeStack,
    toastMessage,
    initApp,
    dismissSplash,
    completeOnboarding,
    setTab,
    goBack,
  } = useAppStore();

  const loadTeams = useTeamStore((s) => s.loadTeams);
  const loadPlayers = usePlayerStore((s) => s.loadPlayers);
  const loadMatches = useMatchStore((s) => s.loadMatches);
  const initSyncListeners = useSyncStore((s) => s.initSyncListeners);

  useEffect(() => {
    (async () => {
      await initApp();
      await Promise.all([loadTeams(), loadPlayers(), loadMatches()]);
    })();
  }, []);

  useEffect(() => {
    if (!ready || !settings) return;
    initSyncListeners(settings.deviceId, settings.deviceName, (syncedMatchId) => {
      loadMatches();
      const activeLiveMatchId = useLiveScoringStore.getState().bundle?.match.id;
      if (activeLiveMatchId === syncedMatchId) {
        useLiveScoringStore.getState().loadMatch(syncedMatchId);
      }
    });
  }, [ready, settings?.deviceId, settings?.deviceName]);

  useEffect(() => {
    let removeListener: (() => void) | undefined;
    CapApp.addListener('backButton', () => {
      const popped = goBack();
      if (!popped) {
        CapApp.exitApp();
      }
    })
      .then((handle) => {
        removeListener = () => handle.remove();
      })
      .catch(() => {});
    return () => {
      removeListener?.();
    };
  }, [goBack]);

  const currentRoute = routeStack[routeStack.length - 1] ?? { name: 'home' };
  const isTopLevel = TOP_LEVEL_ROUTES.has(currentRoute.name);

  if (showSplash || !ready) {
    return <SplashScreen ready={ready} onComplete={dismissSplash} />;
  }

  if (settings && !settings.onboardingCompleted) {
    return <OnboardingScreen onFinish={completeOnboarding} />;
  }

  const renderScreen = () => {
    switch (currentRoute.name) {
      case 'home':
        return <HomeScreen />;
      case 'matches':
        return <MatchesScreen />;
      case 'teams':
        return <TeamsScreen />;
      case 'team_create':
        return <CreateTeamScreen teamId={currentRoute.teamId} />;
      case 'team_detail':
        return <TeamDetailScreen teamId={currentRoute.teamId} />;
      case 'team_stats':
        return <TeamStatsScreen teamId={currentRoute.teamId} />;
      case 'players':
        return <PlayersScreen />;
      case 'player_create':
        return (
          <CreatePlayerScreen
            playerId={currentRoute.playerId}
            preselectTeamId={currentRoute.preselectTeamId}
          />
        );
      case 'player_profile':
        return <PlayerProfileScreen playerId={currentRoute.playerId} />;
      case 'match_wizard':
        return <MatchWizardScreen />;
      case 'toss':
        return <TossScreen matchId={currentRoute.matchId} />;
      case 'live_scoring':
        return <LiveScoringScreen matchId={currentRoute.matchId} />;
      case 'match_scorecard':
        return (
          <MatchScorecardScreen
            matchId={currentRoute.matchId}
            initialTab={currentRoute.initialTab}
          />
        );
      case 'match_summary':
        return <MatchSummaryScreen matchId={currentRoute.matchId} />;
      case 'match_share':
        return <MatchShareScreen matchId={currentRoute.matchId} />;
      case 'qr_pairing':
        return (
          <QrPairingScreen
            matchId={currentRoute.matchId}
            initialMode={currentRoute.initialMode}
          />
        );
      case 'sync_status':
        return <SyncStatusScreen matchId={currentRoute.matchId} />;
      case 'more':
        return <MoreScreen />;
      case 'settings':
        return <SettingsScreen />;
      case 'backup_restore':
        return <BackupRestoreScreen />;
    }
  };

  return (
    <div className="min-h-screen bg-surface-light dark:bg-surface-dark text-navyDark-900 dark:text-slate-100">
      <main>{renderScreen()}</main>

      {isTopLevel && <BottomNav activeTab={activeTab} onSelectTab={setTab} />}

      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-20 inset-x-4 z-50 mx-auto max-w-sm rounded-2xl bg-navyDark-950/95 text-white px-4 py-3 text-xs font-bold text-center shadow-2xl border border-slate-700"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;

