import type { MatchPlayerSnapshot, MatchRules, OverSummary } from './types';

export function getBowlerAvailability(params: {
  bowlingSquad: MatchPlayerSnapshot[];
  overSummaries: OverSummary[];
  bowlerLegalBallsMap: Map<string, number>;
  previousOverBowlerId: string | null;
  currentBowlerId: string | null;
  isMidOverChange: boolean;
  rules: MatchRules;
}): Array<{
  player: MatchPlayerSnapshot;
  oversBowled: number;
  ballsBowled: number;
  canBowlNextOver: boolean;
  reasonIfDisabled?: string;
}> {
  const {
    bowlingSquad,
    bowlerLegalBallsMap,
    previousOverBowlerId,
    currentBowlerId,
    isMidOverChange,
    rules,
  } = params;

  const playingBowlers = bowlingSquad.filter((p) => p.isPlaying);

  return playingBowlers.map((player) => {
    const balls = bowlerLegalBallsMap.get(player.playerId) ?? 0;
    const oversBowled = Math.floor(balls / rules.ballsPerOver);
    const maxBalls = rules.maxOversPerBowler !== null ? rules.maxOversPerBowler * rules.ballsPerOver : null;

    let canBowlNextOver = true;
    let reasonIfDisabled: string | undefined;

    if (maxBalls !== null && balls >= maxBalls) {
      canBowlNextOver = false;
      reasonIfDisabled = `Max ${rules.maxOversPerBowler} overs reached`;
    } else if (!isMidOverChange && previousOverBowlerId && player.playerId === previousOverBowlerId) {
      canBowlNextOver = false;
      reasonIfDisabled = 'Bowled previous over';
    } else if (isMidOverChange && currentBowlerId && player.playerId === currentBowlerId) {
      canBowlNextOver = false;
      reasonIfDisabled = 'Currently injured/replaced';
    }

    return {
      player,
      oversBowled,
      ballsBowled: balls,
      canBowlNextOver,
      reasonIfDisabled,
    };
  });
}

