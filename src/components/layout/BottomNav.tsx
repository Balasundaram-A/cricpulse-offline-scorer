import { Home, Trophy, Shield, Users, Menu } from 'lucide-react';
import { MainTab } from '../../store/useAppStore';

const NAV_ITEMS: Array<{ id: MainTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'matches', label: 'Matches', icon: Trophy },
  { id: 'teams', label: 'Teams', icon: Shield },
  { id: 'players', label: 'Players', icon: Users },
  { id: 'more', label: 'More', icon: Menu },
];

export function BottomNav({
  activeTab,
  onSelectTab,
}: {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
}) {
  return (
    <nav
      aria-label="Bottom Navigation"
      className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-surface-darkCard/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 safe-bottom"
    >
      <div className="mx-auto max-w-lg grid grid-cols-5 h-16">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                active
                  ? 'text-emeraldDeep-800 dark:text-limeAccent-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <div
                className={`px-3 py-1 rounded-full transition-colors ${
                  active ? 'bg-emeraldDeep-100/80 dark:bg-limeAccent-400/15' : ''
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
              </div>
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

