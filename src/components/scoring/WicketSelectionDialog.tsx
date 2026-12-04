import { useEffect, useState } from 'react';
import { BottomSheet, Button, Select } from '../ui/Primitives';
import { DISMISSAL_LABELS } from '../../engine/constants';
import { getAllowedDismissals } from '../../engine/wicketManager';
import type {
  DismissalType,
  ExtraType,
  InningsState,
  MatchPlayerSnapshot,
  MatchRules,
  WicketEventPayload,
} from '../../engine/types';

export function WicketSelectionDialog({
  open,
  onClose,
  innings,
  battingSquad,
  bowlingSquad,
  rules,
  extraType = 'none',
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  innings: InningsState;
  battingSquad: MatchPlayerSnapshot[];
  bowlingSquad: MatchPlayerSnapshot[];
  rules: MatchRules;
  extraType?: ExtraType;
  onConfirm: (payload: {
    wicket: Omit<WicketEventPayload, 'isBowlerWicket'>;
    batRuns?: number;
    additionalExtraRuns?: number;
  }) => void;
}) {
  const allowed = getAllowedDismissals({
    extraType,
    isFreeHit: innings.isNextBallFreeHit,
    rules,
  });

  const [dismissalType, setDismissalType] = useState<DismissalType>(allowed[0] ?? 'caught');
  const [dismissedBatterId, setDismissedBatterId] = useState<string>(innings.strikerId ?? '');
  const [fielderId, setFielderId] = useState<string>('');
  const [newBatterId, setNewBatterId] = useState<string>('');
  const [runsCompleted, setRunsCompleted] = useState<number>(0);
  const [battersCrossed, setBattersCrossed] = useState<boolean>(false);

  useEffect(() => {
    if (open) {
      const nextAllowed = getAllowedDismissals({
        extraType,
        isFreeHit: innings.isNextBallFreeHit,
        rules,
      });
      setDismissalType(nextAllowed[0] ?? 'run_out');
      setDismissedBatterId(innings.strikerId ?? '');
      const wk = bowlingSquad.find((p) => p.isWicketkeeper) ?? bowlingSquad[0];
      setFielderId(wk?.playerId ?? '');
      setNewBatterId(innings.availableNextBatters[0]?.playerId ?? '');
      setRunsCompleted(0);
      setBattersCrossed(false);
    }
  }, [open, extraType, innings.isNextBallFreeHit, innings.strikerId]);

  const strikerName =
    battingSquad.find((p) => p.playerId === innings.strikerId)?.fullName ?? 'Striker';
  const nonStrikerName =
    battingSquad.find((p) => p.playerId === innings.nonStrikerId)?.fullName ?? 'Non-Striker';

  const needsFielder =
    dismissalType === 'caught' || dismissalType === 'run_out' || dismissalType === 'stumped';
  const isRunOutOrObstruct =
    dismissalType === 'run_out' || dismissalType === 'obstructing_the_field';
  const isAllOutAfterThis = innings.wickets + 1 >= innings.maxWickets;

  const handleConfirm = () => {
    onConfirm({
      wicket: {
        dismissalType,
        dismissedBatterId,
        fielderId: needsFielder ? fielderId || null : null,
        newBatterId: isAllOutAfterThis ? null : newBatterId || null,
        runsCompleted: isRunOutOrObstruct ? runsCompleted : 0,
        battersCrossed: isRunOutOrObstruct ? battersCrossed : undefined,
      },
      batRuns: isRunOutOrObstruct && extraType === 'none' ? runsCompleted : 0,
      additionalExtraRuns: isRunOutOrObstruct && extraType !== 'none' ? runsCompleted : 0,
    });
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Record Wicket"
      subtitle={
        innings.isNextBallFreeHit
          ? 'FREE HIT active: only Run Out, Obstructing, or Hit Ball Twice allowed'
          : undefined
      }
    >
      <div className="space-y-4">
        <div>
          <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
            Dismissal Type
          </span>
          <div className="grid grid-cols-2 gap-2">
            {allowed.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  setDismissalType(type);
                  if (type !== 'run_out' && type !== 'obstructing_the_field' && type !== 'timed_out') {
                    setDismissedBatterId(innings.strikerId ?? '');
                  }
                }}
                className={`px-3 py-2 rounded-xl text-xs font-bold border text-left transition-colors ${
                  dismissalType === type
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {DISMISSAL_LABELS[type]}
              </button>
            ))}
          </div>
        </div>

        {(isRunOutOrObstruct || dismissalType === 'timed_out' || dismissalType === 'retired_out') && (
          <div>
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Dismissed Batter
            </span>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: innings.strikerId, label: `${strikerName} (Striker)` },
                { id: innings.nonStrikerId, label: `${nonStrikerName} (Non-Striker)` },
              ]
                .filter((x) => Boolean(x.id))
                .map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setDismissedBatterId(b.id!)}
                    className={`p-2.5 rounded-xl text-xs font-bold border truncate ${
                      dismissedBatterId === b.id
                        ? 'bg-navyDark-900 text-white border-navyDark-900 dark:bg-limeAccent-400 dark:text-navyDark-950'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
            </div>
          </div>
        )}

        {needsFielder && (
          <Select label="Fielder / Wicketkeeper" value={fielderId} onChange={(e) => setFielderId(e.target.value)}>
            <option value="">Not specified</option>
            {bowlingSquad.map((p) => (
              <option key={p.playerId} value={p.playerId}>
                {p.fullName} {p.isWicketkeeper ? '(WK)' : ''}
              </option>
            ))}
          </Select>
        )}

        {isRunOutOrObstruct && (
          <div className="grid grid-cols-2 gap-3 items-center bg-slate-50 dark:bg-navyDark-900 p-3 rounded-xl">
            <Select
              label="Runs Completed"
              value={String(runsCompleted)}
              onChange={(e) => setRunsCompleted(Number(e.target.value))}
            >
              {[0, 1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n} run{n === 1 ? '' : 's'}
                </option>
              ))}
            </Select>
            <label className="flex items-center gap-2 text-xs font-semibold pt-4">
              <input
                type="checkbox"
                checked={battersCrossed}
                onChange={(e) => setBattersCrossed(e.target.checked)}
                className="rounded border-slate-300"
              />
              Batters crossed ends
            </label>
          </div>
        )}

        {!isAllOutAfterThis && (
          <Select
            label="Incoming Batter"
            value={newBatterId}
            onChange={(e) => setNewBatterId(e.target.value)}
          >
            <option value="">Select after dismissal</option>
            {innings.availableNextBatters.map((p) => (
              <option key={p.playerId} value={p.playerId}>
                {p.fullName}
                {innings.retiredHurtPlayerIds.includes(p.playerId) ? ' (Retired Hurt - Return)' : ''}
              </option>
            ))}
          </Select>
        )}

        <Button variant="danger" size="xl" className="w-full" onClick={handleConfirm}>
          Confirm {DISMISSAL_LABELS[dismissalType]}
        </Button>
      </div>
    </BottomSheet>
  );
}

