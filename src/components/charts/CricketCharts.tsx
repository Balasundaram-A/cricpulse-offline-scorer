import type { InningsState } from '../../engine/types';
import { Card } from '../ui/Primitives';

export function ManhattanChart({
  innings,
  teamShortName,
  color = '#2563eb',
}: {
  innings: InningsState;
  teamShortName: string;
  color?: string;
}) {
  const overs = innings.overSummaries;
  if (overs.length === 0) return null;

  const maxRuns = Math.max(10, ...overs.map((o) => o.runs));
  const width = Math.max(280, overs.length * 26 + 32);
  const height = 140;
  const chartBottom = 114;
  const chartTop = 18;
  const barWidth = Math.max(10, Math.min(20, (width - 40) / overs.length - 6));

  return (
    <Card className="p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Manhattan — {teamShortName}
        </h4>
        <span className="text-[11px] font-semibold text-slate-400">Runs / Over</span>
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 min-w-[260px]">
          <line x1="20" y1={chartBottom} x2={width - 8} y2={chartBottom} stroke="#cbd5e1" strokeWidth="1" />
          {overs.map((ov, idx) => {
            const x = 26 + idx * ((width - 36) / overs.length);
            const h = Math.max(2, (ov.runs / maxRuns) * (chartBottom - chartTop));
            const y = chartBottom - h;
            return (
              <g key={ov.overNumber}>
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={h}
                  rx={4}
                  fill={color}
                  opacity={0.9}
                />
                <text
                  x={x + barWidth / 2}
                  y={chartBottom + 13}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#64748b"
                >
                  {ov.displayOver}
                </text>
                {ov.wickets > 0 && (
                  <circle cx={x + barWidth / 2} cy={Math.max(8, y - 6)} r={4} fill="#e11d48" />
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </Card>
  );
}

export function WormChart({
  inningsList,
  teamLabels,
}: {
  inningsList: InningsState[];
  teamLabels: string[];
}) {
  const regular = inningsList.filter((i) => i.inningsType === 'regular' && i.overSummaries.length > 0);
  if (regular.length === 0) return null;

  const maxOvers = Math.max(1, ...regular.map((i) => i.overSummaries.length));
  const maxRuns = Math.max(20, ...regular.map((i) => i.totalRuns));
  const width = 320;
  const height = 150;
  const padL = 28;
  const padR = 12;
  const padT = 16;
  const padB = 22;

  const colors = ['#2563eb', '#a3e635', '#38bdf8', '#f59e0b'];

  const xFor = (ovCount: number) => padL + (ovCount / maxOvers) * (width - padL - padR);
  const yFor = (runs: number) => height - padB - (runs / maxRuns) * (height - padT - padB);

  return (
    <Card className="p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Worm Progression
        </h4>
        <div className="flex gap-2">
          {regular.map((inn, idx) => (
            <span key={inn.inningsId} className="text-[10px] font-bold flex items-center gap-1">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: colors[idx % colors.length] }}
              />
              {teamLabels[idx] ?? `Inn ${inn.inningsNumber}`}
            </span>
          ))}
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36">
        <line x1={padL} y1={height - padB} x2={width - padR} y2={height - padB} stroke="#cbd5e1" strokeWidth="1" />
        <line x1={padL} y1={padT} x2={padL} y2={height - padB} stroke="#cbd5e1" strokeWidth="1" />
        <text x={4} y={padT + 4} fontSize="9" fill="#64748b">
          {maxRuns}
        </text>
        <text x={8} y={height - padB} fontSize="9" fill="#64748b">
          0
        </text>

        {regular.map((inn, idx) => {
          const pts = [[0, 0], ...inn.overSummaries.map((o) => [o.displayOver, o.cumulativeRuns])];
          const path = pts
            .map(([ov, r], pIdx) => `${pIdx === 0 ? 'M' : 'L'} ${xFor(ov).toFixed(1)} ${yFor(r).toFixed(1)}`)
            .join(' ');
          return (
            <g key={inn.inningsId}>
              <path d={path} fill="none" stroke={colors[idx % colors.length]} strokeWidth="2.5" strokeLinecap="round" />
              {inn.overSummaries
                .filter((o) => o.wickets > 0)
                .map((o) => (
                  <circle
                    key={o.overNumber}
                    cx={xFor(o.displayOver)}
                    cy={yFor(o.cumulativeRuns)}
                    r={3.5}
                    fill="#e11d48"
                    stroke="#ffffff"
                    strokeWidth="1"
                  />
                ))}
            </g>
          );
        })}
      </svg>
    </Card>
  );
}

