import { useEffect, useState } from 'react';
import { BottomSheet, Button, Input, Select } from '../ui/Primitives';
import type { DeliveryRowRecord } from '../../db/types';
import type { ExtraType, MatchPlayerSnapshot, RecordBallInput } from '../../engine/types';

export function EditBallDialog({
  open,
  delivery,
  bowlingSquad,
  onClose,
  onSave,
}: {
  open: boolean;
  delivery: DeliveryRowRecord | null;
  bowlingSquad: MatchPlayerSnapshot[];
  onClose: () => void;
  onSave: (deliveryId: string, patch: Partial<RecordBallInput>) => Promise<void>;
}) {
  const [extraType, setExtraType] = useState<ExtraType>('none');
  const [batRuns, setBatRuns] = useState(0);
  const [additionalExtraRuns, setAdditionalExtraRuns] = useState(0);
  const [bowlerId, setBowlerId] = useState('');
  const [isBoundary, setIsBoundary] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (delivery && open) {
      setExtraType(delivery.extraType);
      setBatRuns(delivery.batRuns);
      setAdditionalExtraRuns(
        delivery.extraType === 'wide'
          ? Math.max(0, delivery.extraRuns - 1)
          : delivery.extraType === 'noball_bye' || delivery.extraType === 'noball_legbye'
          ? Math.max(0, delivery.extraRuns - 1)
          : delivery.extraRuns
      );
      setBowlerId(delivery.bowlerId);
      setIsBoundary(delivery.isBoundary);
      setNotes(delivery.notes ?? '');
    }
  }, [delivery, open]);

  if (!delivery) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(delivery.id, {
        extraType,
        batRuns,
        additionalExtraRuns,
        bowlerId,
        isBoundary,
        notes: notes || null,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`Edit Ball ${delivery.overNumber}.${delivery.ballInOver}`}
      subtitle="Recalculates entire innings & scorecard safely"
    >
      <div className="space-y-3.5">
        <Select label="Bowler" value={bowlerId} onChange={(e) => setBowlerId(e.target.value)}>
          {bowlingSquad.map((p) => (
            <option key={p.playerId} value={p.playerId}>
              {p.fullName}
            </option>
          ))}
        </Select>

        <Select
          label="Delivery Type"
          value={extraType}
          onChange={(e) => setExtraType(e.target.value as ExtraType)}
        >
          <option value="none">Legal Delivery</option>
          <option value="wide">Wide</option>
          <option value="noball">No Ball</option>
          <option value="bye">Bye</option>
          <option value="legbye">Leg Bye</option>
          <option value="noball_bye">No Ball + Bye</option>
          <option value="noball_legbye">No Ball + Leg Bye</option>
        </Select>

        {(extraType === 'none' || extraType === 'noball') && (
          <div className="space-y-2">
            <Input
              label="Bat Runs"
              type="number"
              min={0}
              max={6}
              value={batRuns}
              onChange={(e) => {
                const v = Math.max(0, Number(e.target.value || 0));
                setBatRuns(v);
                setIsBoundary(v === 4 || v === 6);
              }}
            />
            {(batRuns === 4 || batRuns === 6) && (
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={isBoundary}
                  onChange={(e) => setIsBoundary(e.target.checked)}
                />
                Count as Boundary ({batRuns}s)
              </label>
            )}
          </div>
        )}

        {extraType !== 'none' && extraType !== 'noball' && (
          <Input
            label="Additional Extra Runs"
            type="number"
            min={0}
            max={12}
            value={additionalExtraRuns}
            onChange={(e) => setAdditionalExtraRuns(Math.max(0, Number(e.target.value || 0)))}
          />
        )}

        <Input label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />

        <Button size="xl" className="w-full" disabled={saving} onClick={handleSave}>
          {saving ? 'Recalculating...' : 'Apply Delivery Edit'}
        </Button>
      </div>
    </BottomSheet>
  );
}

