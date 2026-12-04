import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { WifiOff, QrCode, Zap, ChevronRight, Sparkles } from 'lucide-react';
import { Button } from '../ui/Primitives';
import { seedSampleTeamsIfEmpty } from '../../db/seedData';
import { useTeamStore } from '../../store/useTeamStore';
import { usePlayerStore } from '../../store/usePlayerStore';

const SLIDES = [
  {
    icon: Zap,
    title: 'Fast One-Handed Live Scoring',
    subtitle: 'Ball-by-ball event engine built for umpires and club scorers. Undo, edit deliveries, powerplay, free-hits, DLS & Super Overs.',
    badge: '100% Rule Accurate',
  },
  {
    icon: WifiOff,
    title: 'Zero Cloud. Local SQLite First.',
    subtitle: 'All teams, squads, scorecards, and career stats stay persisted locally on your device—even without signal on remote grounds.',
    badge: 'Offline Guaranteed',
  },
  {
    icon: QrCode,
    title: 'Direct Device-to-Device Sync',
    subtitle: 'Share live matches via QR pairing over local Wi-Fi or export complete match packages directly to another mobile device.',
    badge: 'Peer-to-Peer Sync',
  },
];

export function OnboardingScreen({ onFinish }: { onFinish: () => Promise<void> }) {
  const [step, setStep] = useState(0);
  const [loadingSample, setLoadingSample] = useState(false);
  const loadTeams = useTeamStore((s) => s.loadTeams);
  const loadPlayers = usePlayerStore((s) => s.loadPlayers);

  const slide = SLIDES[step];
  const Icon = slide.icon;

  const handleFinish = async (loadDemoTeams: boolean) => {
    setLoadingSample(true);
    try {
      if (loadDemoTeams) {
        await seedSampleTeamsIfEmpty();
        await loadTeams();
        await loadPlayers();
      }
      await onFinish();
    } finally {
      setLoadingSample(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-gradient-to-br from-emeraldDeep-700 via-emeraldDeep-800 to-navyDark-950 text-white flex flex-col justify-between p-6 safe-top safe-bottom">
      <div className="flex items-center justify-between">
        <span className="text-sm font-black tracking-wider uppercase text-limeAccent-400">CricPulse</span>
        <button
          type="button"
          onClick={() => handleFinish(false)}
          className="text-xs font-semibold text-slate-300 hover:text-white px-2 py-1"
        >
          Skip
        </button>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.22 }}
          className="my-auto flex flex-col items-center text-center max-w-sm mx-auto"
        >
          <span className="px-3 py-1 rounded-full bg-limeAccent-400/15 border border-limeAccent-400/30 text-limeAccent-400 text-xs font-bold mb-6">
            {slide.badge}
          </span>
          <div className="w-24 h-24 rounded-3xl bg-emeraldDeep-800/80 border border-emeraldDeep-500/40 flex items-center justify-center mb-6 shadow-elevated">
            <Icon className="w-11 h-11 text-limeAccent-400" />
          </div>
          <h2 className="text-2xl font-extrabold tracking-tight font-display mb-3">{slide.title}</h2>
          <p className="text-sm text-slate-300 leading-relaxed">{slide.subtitle}</p>
        </motion.div>
      </AnimatePresence>

      <div className="space-y-4 max-w-sm mx-auto w-full">
        <div className="flex justify-center gap-2">
          {SLIDES.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              aria-label={`Slide ${idx + 1}`}
              className={`h-2 rounded-full transition-all ${
                idx === step ? 'w-8 bg-limeAccent-400' : 'w-2 bg-slate-600'
              }`}
            />
          ))}
        </div>

        {step < SLIDES.length - 1 ? (
          <Button variant="accent" size="xl" className="w-full" onClick={() => setStep((s) => s + 1)}>
            Continue <ChevronRight className="w-5 h-5" />
          </Button>
        ) : (
          <div className="space-y-2.5">
            <Button
              variant="accent"
              size="xl"
              className="w-full"
              disabled={loadingSample}
              onClick={() => handleFinish(true)}
            >
              <Sparkles className="w-5 h-5" />
              {loadingSample ? 'Setting up clubs...' : 'Start with 2 Demo Clubs'}
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="w-full !bg-transparent !border-slate-600 !text-white hover:!bg-white/10"
              disabled={loadingSample}
              onClick={() => handleFinish(false)}
            >
              Start Empty Workspace
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

