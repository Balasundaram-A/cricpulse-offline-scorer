import { lookupDlsResourcePercent } from './dlsTable';
import type { DlsCalculationResult } from './types';
import type { InterruptionRowRecord } from '../db/types';

export const ICC_STANDARD_G50 = 245;

export interface DlsInterruptionParams {
  team1Score: number;
  team1InitialOvers: number;
  team1RevisedOvers: number;
  team1Interruptions: Array<{
    oversRemainingBefore: number;
    oversRemainingAfter: number;
    wicketsLostAtStop: number;
  }>;
  team2InitialOvers: number;
  team2RevisedOvers: number;
  team2Interruptions: Array<{
    oversRemainingBefore: number;
    oversRemainingAfter: number;
    wicketsLostAtStop: number;
  }>;
  ballsPerOver?: number;
  g50?: number;
  externalOfficialTarget?: number | null;
}

export function computeResourcesForInnings(params: {
  initialOvers: number;
  revisedTotalOvers: number;
  interruptions: Array<{
    oversRemainingBefore: number;
    oversRemainingAfter: number;
    wicketsLostAtStop: number;
  }>;
  ballsPerOver?: number;
}): number {
  const { initialOvers, revisedTotalOvers, interruptions, ballsPerOver = 6 } = params;

  if (interruptions.length === 0) {
    return lookupDlsResourcePercent(revisedTotalOvers, 0, ballsPerOver);
  }

  let resource = lookupDlsResourcePercent(initialOvers, 0, ballsPerOver);
  for (const stop of interruptions) {
    const resBefore = lookupDlsResourcePercent(stop.oversRemainingBefore, stop.wicketsLostAtStop, ballsPerOver);
    const resAfter = lookupDlsResourcePercent(stop.oversRemainingAfter, stop.wicketsLostAtStop, ballsPerOver);
    resource -= Math.max(0, resBefore - resAfter);
  }
  return Math.max(0, Number(resource.toFixed(2)));
}

export function calculateDlsTarget(params: DlsInterruptionParams): DlsCalculationResult {
  const g50 = params.g50 ?? ICC_STANDARD_G50;
  const ballsPerOver = params.ballsPerOver ?? 6;

  const r1 = computeResourcesForInnings({
    initialOvers: params.team1InitialOvers,
    revisedTotalOvers: params.team1RevisedOvers,
    interruptions: params.team1Interruptions,
    ballsPerOver,
  });

  const r2 = computeResourcesForInnings({
    initialOvers: params.team2InitialOvers,
    revisedTotalOvers: params.team2RevisedOvers,
    interruptions: params.team2Interruptions,
    ballsPerOver,
  });

  if (params.externalOfficialTarget !== undefined && params.externalOfficialTarget !== null) {
    return {
      method: 'manual_external_override',
      resourcesTeam1Percent: r1,
      resourcesTeam2Percent: r2,
      parScore: Math.max(0, params.externalOfficialTarget - 1),
      revisedTarget: params.externalOfficialTarget,
      notes: `Official external DLS target (${params.externalOfficialTarget}) recorded. D/L Standard reference R1=${r1}%, R2=${r2}%.`,
    };
  }

  let parScore = params.team1Score;
  if (r1 <= 0) {
    parScore = params.team1Score;
  } else if (r2 <= r1) {
    parScore = Math.floor(params.team1Score * (r2 / r1));
  } else {
    parScore = Math.floor(params.team1Score + g50 * ((r2 - r1) / 100));
  }

  return {
    method: 'dl_standard_table',
    resourcesTeam1Percent: r1,
    resourcesTeam2Percent: r2,
    parScore,
    revisedTarget: parScore + 1,
    notes: `D/L Standard Edition (G50=${g50}): Team 1 R1=${r1}%, Team 2 R2=${r2}%. Par=${parScore}, Revised Target=${parScore + 1}.`,
  };
}

/**
 * Helper to compute Team 2 par score at any point during an active chase given total resources R1 & R2
 * and remaining overs/wickets.
 */
export function computeCurrentDlsParScore(params: {
  team1Score: number;
  team1ResourcesPercent: number;
  team2ResourcesAtStartPercent: number;
  team2OversRemaining: number;
  team2WicketsLost: number;
  g50?: number;
}): number {
  const {
    team1Score,
    team1ResourcesPercent,
    team2ResourcesAtStartPercent,
    team2OversRemaining,
    team2WicketsLost,
    g50 = ICC_STANDARD_G50,
  } = params;

  const remainingResource = lookupDlsResourcePercent(team2OversRemaining, team2WicketsLost);
  const resourcesUsed = Math.max(0, team2ResourcesAtStartPercent - remainingResource);

  if (team1ResourcesPercent <= 0) return team1Score;
  if (resourcesUsed <= team1ResourcesPercent) {
    return Math.floor(team1Score * (resourcesUsed / team1ResourcesPercent));
  }
  return Math.floor(team1Score + g50 * ((resourcesUsed - team1ResourcesPercent) / 100));
}

export function summarizeInterruptions(interruptions: InterruptionRowRecord[]): string {
  if (interruptions.length === 0) return 'No weather interruptions';
  return interruptions
    .map(
      (i, idx) =>
        `#${idx + 1}: ${i.reason} (${i.oversLost} ov lost -> ${i.revisedOvers} ov${
          i.calculatedTarget ? `, Target ${i.externalOfficialTarget ?? i.calculatedTarget}` : ''
        })`
    )
    .join(' | ');
}

