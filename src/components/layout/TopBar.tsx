import React from 'react';
import { ArrowLeft, WifiOff } from 'lucide-react';

export function TopBar({
  title,
  subtitle,
  onBack,
  rightAction,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightAction?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 bg-white/90 dark:bg-surface-dark/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 py-3 safe-top">
      <div className="mx-auto max-w-lg flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="p-2 -ml-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white truncate font-display">
              {title}
            </h1>
            {subtitle && (
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            title="Offline Local SQLite Mode"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emeraldDeep-50 dark:bg-emeraldDeep-900/40 text-emeraldDeep-800 dark:text-limeAccent-400 text-[10px] font-bold"
          >
            <WifiOff className="w-3 h-3" /> Offline
          </span>
          {rightAction}
        </div>
      </div>
    </header>
  );
}

