import type { InningsState, MatchResultSummary, TeamSide } from './types';

export interface SuperOverSetupSuggestion {
  superOverNumber: number;
  firstBattingSide: TeamSide;
  secondBattingSide: TeamSide;
  ballsPerInnings: number;
  maxWickets: number;
}

export function getNextSuperOverSetup(params: {
  inningsStates: InningsState[];
  superOverBallsPerInnings: number;
  superOverMaxWickets: number;
}): SuperOverSetupSuggestion | null {
  const { inningsStates, superOverBallsPerInnings, superOverMaxWickets } = params;
  const regular = inningsStates.filter((i) => i.inningsType === 'regular');
  if (regular.length < 2) return null;

  const superOvers = inningsStates.filter((i) => i.inningsType === 'super_over');

  // If odd number of super over innings played, the 2nd innings of current super over is next
  if (superOvers.length % 2 === 1) {
    const firstSo = superOvers[superOvers.length - 1];
    return {
      superOverNumber: firstSo.superOverNumber,
      firstBattingSide: firstSo.bowlingSide,
      secondBattingSide: firstSo.battingSide,
      ballsPerInnings: superOverBallsPerInnings,
      maxWickets: superOverMaxWickets,
    };
  }

  // Starting a brand new Super Over pair:
  // ICC Playing Conditions: Team batting 2nd in the main match bats 1st in Super Over #1.
  // If subsequent Super Overs occur, order alternates!
  const nextSoNum = Math.floor(superOvers.length / 2) + 1;
  const mainSecondInnings = regular[1];
  const mainFirstInnings = regular[0];
  const firstBattingSide =
    nextSoNum % 2 === 1 ? mainSecondInnings.battingSide : mainFirstInnings.battingSide;
  const secondBattingSide: TeamSide = firstBattingSide === 'A' ? 'B' : 'A';

  return {
    superOverNumber: nextSoNum,
    firstBattingSide,
    secondBattingSide,
    ballsPerInnings: superOverBallsPerInnings,
    maxWickets: superOverMaxWickets,
  };
}

export function canTriggerSuperOver(result: MatchResultSummary | null): boolean {
  return Boolean(result?.needsSuperOver);
}

