import { useMemo, useState } from 'react';
import { CloudRain, Info } from 'lucide-react';
import { BottomSheet, Badge, Button, Input } from '../ui/Primitives';
import type { FullMatchBundle } from '../../db/types';
import type { InningsState } from '../../engine/types';
import { calculateDlsTarget, summarizeInterruptions } from '../../engine/dlsCalculator';
import { oversBallsToDecimal } from '../../engine/dlsTable';

export function DlsInterruptionDialog({
  open,
  onClose,
  bundle,
  inningsStates,
  activeInnings,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  bundle: FullMatchBundle;
  inningsStates: InningsState[];
  activeInnings: InningsState;
  onApply: (params: {
    reason: string;
    revisedOvers: number;
    externalOfficialTarget?: number | null;
    notes?: string;
  }) => Promise<void>;
}) {
  const initialMaxOvers = activeInnings.maxOvers ?? bundle.match.oversPerInnings ?? 20;
  const minAllowedOvers = Math.max(1, Math.ceil(activeInnings.legalBalls / activeInnings.ballsPerOver));

  const [reason, setReason] = useState('Rain Interruption');
  const [revisedOvers, setRevisedOvers] = useState(Math.max(minAllowedOvers, initialMaxOvers - 4));
  const [useExternalOverride, setUseExternalOverride] = useState(false);
  const [externalTarget, setExternalTarget] = useState('');
  const [applying, setApplying] = useState(false);

  const preview = useMemo(() => {
    if (activeInnings.inningsNumber !== 2 || !inningsStates[0]) return null;
    const inn1 = inningsStates[0];
    const initialOv = bundle.match.oversPerInnings ?? 20;
    const currentAlloc = activeInnings.maxOvers ?? initialOv;
    const completedDec = oversBallsToDecimal(activeInnings.legalBalls, activeInnings.ballsPerOver);
    const remBefore = Math.max(0, currentAlloc - completedDec);
    const remAfter = Math.max(0, revisedOvers - completedDec);

    return calculateDlsTarget({
      team1Score: inn1.totalRuns,
      team1InitialOvers: initialOv,
      team1RevisedOvers: bundle.innings[0]?.revisedOvers ?? initialOv,
      team1Interruptions: [],
      team2InitialOvers: initialOv,
      team2RevisedOvers: revisedOvers,
      team2Interruptions: [
        {
          oversRemainingBefore: remBefore,
          oversRemainingAfter: remAfter,
          wicketsLostAtStop: activeInnings.wickets,
        },
      ],
      ballsPerOver: activeInnings.ballsPerOver,
      externalOfficialTarget: useExternalOverride && externalTarget ? Number(externalTarget) : null,
    });
  }, [activeInnings, bundle, inningsStates, revisedOvers, useExternalOverride, externalTarget]);

  const handleApply = async () => {
    setApplying(true);
    try {
      await onApply({
        reason,
        revisedOvers: Math.max(minAllowedOvers, revisedOvers),
        externalOfficialTarget:
          useExternalOverride && externalTarget ? Number.parseInt(externalTarget, 10) : null,
      });
      onClose();
    } finally {
      setApplying(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Rain Interruption & DLS Target"
      subtitle="Uses published D/L Standard Edition table (G50 = 245) or external official override"
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 p-3 flex gap-2.5 text-xs text-sky-900 dark:text-sky-200">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">D/L Standard Edition vs Official ICC DLS</p>
            <p className="text-[11px] opacity-85 mt-0.5">
              Built-in calculations use the published Standard Edition resource table. For official ICC/board matches
              requiring proprietary Stern adjustments, toggle External Official Target Override below.
            </p>
          </div>
        </div>

        <Input label="Interruption Reason" value={reason} onChange={(e) => setReason(e.target.value)} />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Original Innings Overs"
            value={String(initialMaxOvers)}
            disabled
          />
          <Input
            label={`Revised Overs (min ${minAllowedOvers})`}
            type="number"
            min={minAllowedOvers}
            max={initialMaxOvers}
            value={revisedOvers}
            onChange={(e) =>
              setRevisedOvers(Math.max(minAllowedOvers, Math.min(50, Number(e.target.value || minAllowedOvers))))
            }
          />
        </div>

        {preview && (
          <div className="rounded-2xl bg-navyDark-900 text-white p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <Badge tone="lime">
                <CloudRain className="w-3 h-3" />
                {preview.method === 'manual_external_override' ? 'Official Override' : 'D/L Standard Table'}
              </Badge>
              <span className="text-xs text-slate-300">Par: {preview.parScore}</span>
            </div>
            <div className="flex items-baseline justify-between pt-1">
              <span className="text-xs text-slate-300">Revised Target</span>
              <span className="text-2xl font-black text-limeAccent-400 tabular-nums">{preview.revisedTarget}</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Resources: Team 1 = {preview.resourcesTeam1Percent}% • Team 2 = {preview.resourcesTeam2Percent}%
            </p>
          </div>
        )}

        {activeInnings.inningsNumber === 2 && (
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={useExternalOverride}
                onChange={(e) => setUseExternalOverride(e.target.checked)}
              />
              Enter Official External DLS Target Override
            </label>
            {useExternalOverride && (
              <Input
                label="Official Revised Target"
                type="number"
                min={1}
                placeholder="e.g. 148"
                value={externalTarget}
                onChange={(e) => setExternalTarget(e.target.value)}
              />
            )}
          </div>
        )}

        {bundle.interruptions.length > 0 && (
          <div className="text-[11px] text-slate-500 bg-slate-50 dark:bg-navyDark-900 p-2.5 rounded-xl">
            <strong className="block mb-0.5">Previous Stoppages:</strong>
            {summarizeInterruptions(bundle.interruptions)}
          </div>
        )}

        <Button variant="primary" size="xl" className="w-full" disabled={applying} onClick={handleApply}>
          {applying ? 'Applying Revision...' : 'Record Interruption & Update Target'}
        </Button>
      </div>
    </BottomSheet>
  );
}

