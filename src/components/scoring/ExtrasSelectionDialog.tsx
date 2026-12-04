import { useEffect, useState } from 'react';
import { BottomSheet, Button, Input } from '../ui/Primitives';
import type { ExtraType, MatchRules } from '../../engine/types';

export function ExtrasSelectionDialog({
  open,
  initialType,
  rules,
  onClose,
  onSubmit,
  onTriggerWicket,
}: {
  open: boolean;
  initialType: ExtraType;
  rules: MatchRules;
  onClose: () => void;
  onSubmit: (payload: {
    extraType: ExtraType;
    batRuns: number;
    additionalExtraRuns: number;
    penaltyRuns?: number;
    penaltyAwardedTo?: 'batting' | 'bowling';
    notes?: string;
  }) => void;
  onTriggerWicket: (extraType: ExtraType, additionalRuns: number) => void;
}) {
  const [extraType, setExtraType] = useState<ExtraType>(initialType);
  const [runs, setRuns] = useState<number>(initialType === 'bye' || initialType === 'legbye' ? 1 : 0);
  const [penaltyRuns, setPenaltyRuns] = useState<number>(5);
  const [penaltySide, setPenaltySide] = useState<'batting' | 'bowling'>('batting');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (open) {
      setExtraType(initialType);
      setRuns(initialType === 'bye' || initialType === 'legbye' ? 1 : 0);
      setPenaltyRuns(5);
      setPenaltySide('batting');
      setNotes('');
    }
  }, [open, initialType]);

  const handleSubmit = (withWicket = false) => {
    if (withWicket) {
      onClose();
      onTriggerWicket(extraType, runs);
      return;
    }

    if (extraType === 'penalty') {
      onSubmit({
        extraType: 'penalty',
        batRuns: 0,
        additionalExtraRuns: 0,
        penaltyRuns,
        penaltyAwardedTo: penaltySide,
        notes: notes || `${penaltyRuns} penalty runs to ${penaltySide} side`,
      });
    } else if (extraType === 'noball') {
      onSubmit({
        extraType: 'noball',
        batRuns: runs,
        additionalExtraRuns: 0,
      });
    } else {
      onSubmit({
        extraType,
        batRuns: 0,
        additionalExtraRuns: runs,
      });
    }
    onClose();
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Extras & Penalty" subtitle="Select extra type and runs">
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['wide', 'Wide'],
              ['noball', 'No Ball (Bat)'],
              ['noball_bye', 'NB + Bye'],
              ['noball_legbye', 'NB + LB'],
              ...(rules.byesEnabled ? [['bye', 'Bye']] : []),
              ...(rules.legByesEnabled ? [['legbye', 'Leg Bye']] : []),
              ['penalty', 'Penalty'],
            ] as Array<[ExtraType, string]>
          ).map(([type, label]) => (
            <button
              key={type}
              type="button"
              onClick={() => {
                setExtraType(type);
                setRuns(type === 'bye' || type === 'legbye' || type === 'noball_bye' || type === 'noball_legbye' ? 1 : 0);
              }}
              className={`py-2 px-2 rounded-xl text-xs font-bold border transition-colors ${
                extraType === type
                  ? 'bg-amber-500 text-navyDark-950 border-amber-500'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {extraType === 'penalty' ? (
          <div className="space-y-3 bg-slate-50 dark:bg-navyDark-900 p-3.5 rounded-xl">
            <Input
              label="Penalty Runs"
              type="number"
              min={1}
              max={20}
              value={penaltyRuns}
              onChange={(e) => setPenaltyRuns(Math.max(1, Number(e.target.value || 5)))}
            />
            <div className="grid grid-cols-2 gap-2">
              {(['batting', 'bowling'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setPenaltySide(side)}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    penaltySide === side
                      ? 'bg-emeraldDeep-800 text-white border-emeraldDeep-800'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  Award to {side === 'batting' ? 'Batting Team' : 'Bowling Team'}
                </button>
              ))}
            </div>
            <Input
              label="Reason (optional)"
              placeholder="e.g. Ball struck fielding helmet"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        ) : (
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {extraType === 'wide'
                ? `Additional Runs Crossed (+ ${rules.widePenalty} wide penalty)`
                : extraType === 'noball'
                ? `Bat Runs Scored (+ ${rules.noBallPenalty} no-ball penalty)`
                : extraType.startsWith('noball_')
                ? `Bye / Leg-Bye Runs (+ ${rules.noBallPenalty} no-ball penalty)`
                : 'Runs Taken'}
            </span>
            <div className="grid grid-cols-7 gap-1.5">
              {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRuns(n)}
                  className={`h-11 rounded-xl text-sm font-extrabold border ${
                    runs === n
                      ? 'bg-emeraldDeep-800 text-white border-emeraldDeep-800'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-2.5">
          {extraType !== 'penalty' && (
            <Button variant="danger" className="flex-1" onClick={() => handleSubmit(true)}>
              + Wicket
            </Button>
          )}
          <Button variant="primary" size="xl" className="flex-[2]" onClick={() => handleSubmit(false)}>
            Record {extraType.replace('_', ' ').toUpperCase()}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}

