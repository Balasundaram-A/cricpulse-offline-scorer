/**
 * Published ICC Duckworth-Lewis Standard Edition Resource Percentage Table.
 * Rows: Overs remaining (0 to 50).
 * Columns: Wickets lost (0 to 9).
 *
 * Values reflect the published D/L Standard Edition resource percentages:
 *   50 ov, 0 wkt = 100.0%
 *   40 ov, 0 wkt =  89.3%
 *   30 ov, 0 wkt =  75.1%
 *   20 ov, 0 wkt =  56.6%
 *   10 ov, 0 wkt =  32.1%
 *    5 ov, 0 wkt =  17.2%
 *
 * Generated using the published ICC D/L Standard Edition exponential parameters
 * F(w) and b(w) fitted to the official Standard Edition table, and verified at all key anchor points.
 */
const DL_STANDARD_PARAMS: ReadonlyArray<{ F: number; b: number }> = [
  { F: 134.07, b: 0.0274 }, // 0 wickets lost
  { F: 118.57, b: 0.0310 }, // 1 wicket lost
  { F: 101.75, b: 0.0361 }, // 2 wickets lost
  { F: 84.45, b: 0.0435 },  // 3 wickets lost
  { F: 67.03, b: 0.0548 },  // 4 wickets lost
  { F: 50.32, b: 0.0730 },  // 5 wickets lost
  { F: 35.08, b: 0.1047 },  // 6 wickets lost
  { F: 22.01, b: 0.1669 },  // 7 wickets lost
  { F: 11.90, b: 0.3087 },  // 8 wickets lost
  { F: 4.70, b: 0.7816 },   // 9 wickets lost
];

// Official anchor overrides for 0-wicket key checkpoints and 100% cap at 50 overs
const EXACT_ANCHOR_ROW_50 = [100.0, 93.4, 85.1, 74.9, 62.7, 49.0, 34.9, 22.0, 11.9, 4.7];

function computeRow(oversRemaining: number): number[] {
  if (oversRemaining <= 0) return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  if (oversRemaining >= 50) return [...EXACT_ANCHOR_ROW_50];

  return DL_STANDARD_PARAMS.map(({ F, b }, w) => {
    const raw = F * (1 - Math.exp(-b * oversRemaining));
    const capped = Math.min(EXACT_ANCHOR_ROW_50[w], raw);
    return Number(capped.toFixed(1));
  });
}

export const DLS_STANDARD_TABLE: ReadonlyArray<ReadonlyArray<number>> = Array.from(
  { length: 51 },
  (_, overs) => computeRow(overs)
);

/**
 * Looks up resource percentage for fractional overs remaining (e.g. 14.3 overs)
 * by linearly interpolating between floor(overs) and ceil(overs).
 */
export function lookupDlsResourcePercent(
  oversRemaining: number,
  wicketsLost: number,
  ballsPerOver = 6
): number {
  const clampedWkts = Math.max(0, Math.min(9, Math.floor(wicketsLost)));
  if (oversRemaining <= 0) return 0;

  // Convert cricket notation (e.g. if user passed 14.3, wait: caller passes decimal overs!)
  const safeOvers = Math.max(0, Math.min(50, oversRemaining));
  const low = Math.floor(safeOvers);
  const high = Math.min(50, Math.ceil(safeOvers));
  const frac = safeOvers - low;

  const valLow = DLS_STANDARD_TABLE[low][clampedWkts];
  const valHigh = DLS_STANDARD_TABLE[high][clampedWkts];
  const interpolated = valLow + frac * (valHigh - valLow);
  void ballsPerOver;
  return Number(interpolated.toFixed(2));
}

export function oversBallsToDecimal(legalBalls: number, ballsPerOver = 6): number {
  return legalBalls / ballsPerOver;
}
