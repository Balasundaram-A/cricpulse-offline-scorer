import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

export function SplashScreen({
  ready,
  onComplete,
}: {
  ready: boolean;
  onComplete: () => void;
}) {
  const [minElapsed, setMinElapsed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMinElapsed(true), 850);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (ready && minElapsed) {
      onComplete();
    }
  }, [ready, minElapsed, onComplete]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br from-emeraldDeep-900 via-emeraldDeep-800 to-navyDark-950 text-white px-6">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', duration: 0.6 }}
        className="flex flex-col items-center text-center"
      >
        <div className="w-24 h-24 rounded-3xl bg-limeAccent-400 text-navyDark-950 flex items-center justify-center shadow-2xl mb-6 relative">
          <svg viewBox="0 0 64 64" className="w-14 h-14" fill="none" stroke="currentColor" strokeWidth="3.2">
            <circle cx="32" cy="32" r="21" />
            <path d="M21 15c5 11 5 23 0 34" strokeDasharray="3 3" />
            <path d="M43 15c-5 11-5 23 0 34" strokeDasharray="3 3" />
            <path d="M12 46L50 18" strokeWidth="4" strokeLinecap="round" />
          </svg>
          <span className="absolute -bottom-2 px-2 py-0.5 rounded-full bg-navyDark-900 text-limeAccent-400 text-[10px] font-black tracking-widest uppercase">
            OFFLINE
          </span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight font-display">
          Cric<span className="text-limeAccent-400">Pulse</span>
        </h1>
        <p className="text-xs text-emerald-100/80 mt-2 tracking-wider uppercase font-semibold">
          Pro Offline Cricket Scoring Engine
        </p>
      </motion.div>
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: '140px' }}
        transition={{ duration: 0.85, ease: 'easeInOut' }}
        className="h-1 bg-limeAccent-400 rounded-full mt-10"
      />
    </div>
  );
}

