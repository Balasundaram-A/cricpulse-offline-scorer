import { BottomSheet, Badge, Card } from '../ui/Primitives';
import type { MatchPlayerSnapshot } from '../../engine/types';
import { BATTING_STYLE_LABELS, PLAYING_ROLE_LABELS } from '../../engine/constants';

export function BatterSelectionDialog({
  open,
  title = 'Select Incoming Batter',
  availableBatters,
  retiredHurtIds,
  onSelect,
  onClose,
}: {
  open: boolean;
  title?: string;
  availableBatters: MatchPlayerSnapshot[];
  retiredHurtIds: string[];
  onSelect: (playerId: string) => void;
  onClose?: () => void;
}) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose ?? (() => {})}
      title={title}
      subtitle="Choose next player to take the crease"
    >
      <div className="space-y-2 max-h-80 overflow-y-auto">
        {availableBatters.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">No eligible batters remaining.</p>
        ) : (
          availableBatters.map((p) => {
            const isReturning = retiredHurtIds.includes(p.playerId);
            return (
              <Card
                key={p.playerId}
                onClick={() => onSelect(p.playerId)}
                className="p-3.5 flex items-center justify-between hover:border-emeraldDeep-600"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">{p.fullName}</span>
                    {isReturning && <Badge tone="amber">Retired Hurt — Return</Badge>}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {PLAYING_ROLE_LABELS[p.playingRole]} • {BATTING_STYLE_LABELS[p.battingStyle]}
                  </p>
                </div>
                <span className="text-xs font-extrabold text-emeraldDeep-700 dark:text-limeAccent-400">Select →</span>
              </Card>
            );
          })
        )}
      </div>
    </BottomSheet>
  );
}

