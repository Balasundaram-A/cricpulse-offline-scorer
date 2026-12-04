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
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br from-emeraldDeep-700 via-emeraldDeep-800 to-navyDark-950 text-white px-6">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', duration: 0.6 }}
        className="flex flex-col items-center text-center"
      >
        <div className="w-24 h-24 rounded-3xl overflow-hidden shadow-2xl mb-6 relative border border-limeAccent-400/35 bg-navyDark-950">
          <img src="./app-logo.png" alt="CricPulse Logo" className="w-full h-full object-cover" />
          <span className="absolute bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-navyDark-950/90 border border-limeAccent-400/40 text-limeAccent-400 text-[9px] font-black tracking-widest uppercase">
            OFFLINE
          </span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight font-display">
          Cric<span className="text-limeAccent-400">Pulse</span>
        </h1>
        <p className="text-xs text-sky-100/80 mt-2 tracking-wider uppercase font-semibold">
          Pro Offline Cricket Scoring Engine
        </p>
      </motion.div>
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: '140px' }}
        transition={{ duration: 0.85, ease: 'easeInOut' }}
        className="h-1 bg-limeAccent-400 rounded-full mt-10"
      />
      <p className="absolute bottom-8 text-[11px] font-bold tracking-widest uppercase text-sky-100/70">
        Developed by Bala
      </p>
    </div>
  );
}

