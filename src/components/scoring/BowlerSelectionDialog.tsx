import { BottomSheet, Badge, Card } from '../ui/Primitives';
import type { BowlerStats, InningsState } from '../../engine/types';
import { BOWLING_STYLE_LABELS } from '../../engine/constants';

export function BowlerSelectionDialog({
  open,
  title = 'Select Bowler for Next Over',
  innings,
  onSelect,
  onClose,
}: {
  open: boolean;
  title?: string;
  innings: InningsState;
  onSelect: (bowlerId: string) => void;
  onClose?: () => void;
}) {
  const statsMap = new Map<string, BowlerStats>(innings.bowlingCard.map((b) => [b.playerId, b]));

  return (
    <BottomSheet
      open={open}
      onClose={onClose ?? (() => {})}
      title={title}
      subtitle={`Completed overs: ${innings.oversDisplay}`}
    >
      <div className="space-y-2 max-h-80 overflow-y-auto">
        {innings.availableBowlers.map(({ player, canBowlNextOver, reasonIfDisabled }) => {
          const st = statsMap.get(player.playerId);
          return (
            <Card
              key={player.playerId}
              onClick={canBowlNextOver ? () => onSelect(player.playerId) : undefined}
              className={`p-3.5 flex items-center justify-between ${
                canBowlNextOver ? 'hover:border-emeraldDeep-600' : 'opacity-45 pointer-events-none'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm">{player.fullName}</span>
                  {reasonIfDisabled && <Badge tone="rose">{reasonIfDisabled}</Badge>}
                </div>
                <p className="text-[11px] text-slate-500">{BOWLING_STYLE_LABELS[player.bowlingStyle]}</p>
              </div>
              <div className="text-right font-mono text-xs">
                {st ? (
                  <>
                    <div className="font-bold">
                      {st.oversDisplay}-{st.maidens}-{st.runsConceded}-{st.wickets}
                    </div>
                    <div className="text-[10px] text-slate-400">Econ {st.economy}</div>
                  </>
                ) : (
                  <span className="text-slate-400">0.0-0-0-0</span>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </BottomSheet>
  );
}

