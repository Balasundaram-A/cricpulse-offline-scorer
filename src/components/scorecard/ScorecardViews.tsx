import { Edit2 } from 'lucide-react';
import { Card, Badge } from '../ui/Primitives';
import { BallPill } from '../scoring/BallBadges';
import type { DeliveryRowRecord, FullMatchBundle } from '../../db/types';
import type { InningsState } from '../../engine/types';

export function BattingScorecardView({
  innings,
  onOpenPlayer,
}: {
  innings: InningsState;
  onOpenPlayer?: (playerId: string) => void;
}) {
  const batted = innings.battingCard.filter((b) => b.status !== 'dnb');
  const dnb = innings.battingCard.filter((b) => b.status === 'dnb');

  return (
    <div className="space-y-3">
      <Card className="overflow-hidden">
        <div className="grid grid-cols-12 px-3.5 py-2.5 bg-slate-50 dark:bg-navyDark-900 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
          <div className="col-span-5">Batter</div>
          <div className="col-span-1 text-right">R</div>
          <div className="col-span-1 text-right">B</div>
          <div className="col-span-1 text-right">4s</div>
          <div className="col-span-1 text-right">6s</div>
          <div className="col-span-3 text-right">SR</div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {batted.map((b) => (
            <div key={b.playerId} className="grid grid-cols-12 items-center px-3.5 py-2.5 text-xs">
              <div className="col-span-5 pr-2 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenPlayer?.(b.playerId)}
                  className="font-bold text-slate-900 dark:text-white hover:text-emeraldDeep-700 text-left truncate block w-full"
                >
                  {b.playerName}
                  {b.status === 'batting' ? (b.isStriker ? ' *' : '') : ''}
                </button>
                <span
                  className={`text-[10px] block truncate ${
                    b.status === 'batting'
                      ? 'text-emeraldDeep-700 dark:text-limeAccent-400 font-semibold'
                      : 'text-slate-500'
                  }`}
                >
                  {b.dismissalText}
                </span>
              </div>
              <div className="col-span-1 text-right font-extrabold tabular-nums">{b.runs}</div>
              <div className="col-span-1 text-right text-slate-500 tabular-nums">{b.ballsFaced}</div>
              <div className="col-span-1 text-right text-slate-500 tabular-nums">{b.fours}</div>
              <div className="col-span-1 text-right text-slate-500 tabular-nums">{b.sixes}</div>
              <div className="col-span-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                {b.strikeRate.toFixed(1)}
              </div>
            </div>
          ))}
        </div>

        <div className="px-3.5 py-2.5 bg-slate-50/70 dark:bg-navyDark-900/50 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-300">Extras</span>
          <span className="font-bold tabular-nums">
            {innings.extras.total}{' '}
            <span className="font-normal text-[11px] text-slate-500">
              (b {innings.extras.byes}, lb {innings.extras.legByes}, w {innings.extras.wides}, nb {innings.extras.noBalls}, p {innings.extras.penalty})
            </span>
          </span>
        </div>

        <div className="px-3.5 py-3 bg-gradient-to-r from-emeraldDeep-700 via-emeraldDeep-800 to-navyDark-900 text-white flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-sky-200">Total</span>
            <p className="text-[11px] text-sky-100/80">
              {innings.oversDisplay} Overs • RR {innings.currentRunRate.toFixed(2)}
            </p>
          </div>
          <div className="text-xl font-black tabular-nums">
            {innings.totalRuns}/{innings.wickets}
          </div>
        </div>
      </Card>

      {dnb.length > 0 && (
        <Card className="p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Did Not Bat</p>
          <p className="text-xs text-slate-700 dark:text-slate-300">{dnb.map((p) => p.playerName).join(', ')}</p>
        </Card>
      )}

      {innings.fallOfWickets.length > 0 && (
        <Card className="p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">Fall of Wickets</p>
          <div className="flex flex-wrap gap-1.5">
            {innings.fallOfWickets.map((f) => (
              <Badge key={f.wicketNumber} tone="neutral" className="font-normal">
                <strong className="font-bold">
                  {f.score}-{f.wicketNumber}
                </strong>{' '}
                ({f.dismissedPlayerName}, {f.overBall} ov)
              </Badge>
            ))}
          </div>
        </Card>
      )}

      {innings.partnerships.length > 0 && (
        <Card className="p-3.5 space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Partnerships</p>
          {innings.partnerships.map((p) => {
            const total = Math.max(1, p.runs);
            const w1 = Math.round((p.batter1Runs / total) * 100);
            return (
              <div key={p.partnershipNumber} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold truncate pr-2">
                    {p.batter1Name} ({p.batter1Runs}) & {p.batter2Name} ({p.batter2Runs})
                  </span>
                  <span className="font-extrabold tabular-nums shrink-0">
                    {p.runs} ({p.balls}b)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                  <div style={{ width: `${w1}%` }} className="bg-emeraldDeep-600 h-full" />
                  <div className="bg-limeAccent-400 flex-1 h-full" />
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}

export function BowlingScorecardView({
  innings,
  onOpenPlayer,
}: {
  innings: InningsState;
  onOpenPlayer?: (playerId: string) => void;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-12 px-3.5 py-2.5 bg-slate-50 dark:bg-navyDark-900 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
        <div className="col-span-4">Bowler</div>
        <div className="col-span-1 text-right">O</div>
        <div className="col-span-1 text-right">M</div>
        <div className="col-span-1 text-right">R</div>
        <div className="col-span-1 text-right">W</div>
        <div className="col-span-2 text-right">Econ</div>
        <div className="col-span-2 text-right">Wd/NB</div>
      </div>

      {innings.bowlingCard.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500">No deliveries bowled yet.</div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {innings.bowlingCard.map((b) => (
            <div key={b.playerId} className="grid grid-cols-12 items-center px-3.5 py-2.5 text-xs">
              <button
                type="button"
                onClick={() => onOpenPlayer?.(b.playerId)}
                className="col-span-4 font-bold text-slate-900 dark:text-white hover:text-emeraldDeep-700 text-left truncate pr-1"
              >
                {b.playerName}
              </button>
              <div className="col-span-1 text-right tabular-nums">{b.oversDisplay}</div>
              <div className="col-span-1 text-right tabular-nums text-slate-500">{b.maidens}</div>
              <div className="col-span-1 text-right tabular-nums">{b.runsConceded}</div>
              <div className="col-span-1 text-right font-extrabold text-emeraldDeep-700 dark:text-limeAccent-400 tabular-nums">
                {b.wickets}
              </div>
              <div className="col-span-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {b.economy.toFixed(2)}
              </div>
              <div className="col-span-2 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                {b.wides}/{b.noBalls}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function BallByBallCommentaryView({
  innings,
  bundle,
  canEdit,
  onEditDelivery,
}: {
  innings: InningsState;
  bundle: FullMatchBundle;
  canEdit: boolean;
  onEditDelivery?: (delivery: DeliveryRowRecord) => void;
}) {
  const deliveryMap = new Map(bundle.deliveries.map((d) => [d.id, d]));
  const oversDesc = innings.overSummaries.slice().reverse();

  if (oversDesc.length === 0) {
    return (
      <Card className="p-6 text-center text-xs text-slate-500">
        Ball-by-ball commentary will appear once the first ball is bowled.
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {oversDesc.map((ov) => (
        <Card key={ov.overNumber} className="overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-navyDark-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <span className="text-xs font-extrabold">Over {ov.displayOver}</span>
              <span className="text-[11px] text-slate-500 ml-2">{ov.bowlerName}</span>
            </div>
            <div className="flex items-center gap-2">
              {ov.isMaiden && <Badge tone="emerald">MAIDEN</Badge>}
              <Badge tone="navy">
                {ov.runs} run{ov.runs === 1 ? '' : 's'} • {ov.cumulativeRuns}/{ov.cumulativeWickets}
              </Badge>
            </div>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {ov.balls
              .slice()
              .reverse()
              .map((ball) => {
                const raw = deliveryMap.get(ball.eventId);
                return (
                  <div key={ball.eventId} className="px-3.5 py-2.5 flex items-center gap-3">
                    <BallPill ball={ball} />
                    <p className="text-xs text-slate-700 dark:text-slate-200 flex-1">{ball.commentary}</p>
                    {canEdit && raw && onEditDelivery && (
                      <button
                        type="button"
                        onClick={() => onEditDelivery(raw)}
                        aria-label={`Edit ball ${ball.overNumber}.${ball.ballInOver}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-emeraldDeep-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
          </div>
        </Card>
      ))}
    </div>
  );
}

