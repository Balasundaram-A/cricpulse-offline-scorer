import type { BallBadgeItem } from '../../engine/types';

export function BallPill({ ball, onClick }: { ball: BallBadgeItem; onClick?: () => void }) {
  let cls = 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200';
  if (ball.isWicket) {
    cls = 'bg-rose-600 text-white font-black';
  } else if (ball.isSix) {
    cls = 'bg-limeAccent-400 text-navyDark-950 font-black shadow-xs';
  } else if (ball.isFour) {
    cls = 'bg-emeraldDeep-700 text-white font-black';
  } else if (ball.extraType !== 'none') {
    cls = 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200 font-bold';
  } else if (ball.batRuns === 0) {
    cls = 'bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-400';
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-w-[2rem] h-8 px-1.5 rounded-full text-xs flex items-center justify-center tabular-nums transition-transform active:scale-95 ${cls}`}
      title={ball.commentary}
    >
      {ball.shortLabel}
    </button>
  );
}

