import type { InningsState, MatchResultSummary, MatchRules, TeamSide } from './types';

export function calculateMatchResult(params: {
  rules: MatchRules;
  teamAId: string;
  teamBId: string;
  teamAName: string;
  teamBName: string;
  inningsStates: InningsState[];
}): MatchResultSummary {
  const { rules, teamAId, teamBId, teamAName, teamBName, inningsStates } = params;

  const teamNameBySide = (side: TeamSide) => (side === 'A' ? teamAName : teamBName);
  const teamIdBySide = (side: TeamSide) => (side === 'A' ? teamAId : teamBId);

  const regularInnings = inningsStates.filter((i) => i.inningsType === 'regular');
  const superOvers = inningsStates.filter((i) => i.inningsType === 'super_over');

  // Check Super Overs first if regular 2-innings match tied
  if (superOvers.length >= 2) {
    const maxSoNum = Math.max(...superOvers.map((s) => s.superOverNumber));
    const latestPair = superOvers.filter((s) => s.superOverNumber === maxSoNum);
    if (latestPair.length === 2) {
      const so1 = latestPair[0];
      const so2 = latestPair[1];
      const so2Finished = so2.status === 'completed' || so2.isTargetAchieved;
      if (so2Finished) {
        if (so2.totalRuns > so1.totalRuns) {
          const wktsLeft = Math.max(1, so2.maxWickets - so2.wickets);
          return {
            isDecided: true,
            resultType: 'super_over_win',
            winnerSide: so2.battingSide,
            winnerTeamId: teamIdBySide(so2.battingSide),
            marginWickets: wktsLeft,
            summaryText: `${teamNameBySide(so2.battingSide)} won Super Over #${maxSoNum} by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`,
          };
        }
        if (so1.totalRuns > so2.totalRuns) {
          const margin = so1.totalRuns - so2.totalRuns;
          return {
            isDecided: true,
            resultType: 'super_over_win',
            winnerSide: so1.battingSide,
            winnerTeamId: teamIdBySide(so1.battingSide),
            marginRuns: margin,
            summaryText: `${teamNameBySide(so1.battingSide)} won Super Over #${maxSoNum} by ${margin} run${margin === 1 ? '' : 's'}`,
          };
        }
        return {
          isDecided: false,
          resultType: 'tied',
          winnerSide: null,
          winnerTeamId: null,
          needsSuperOver: true,
          summaryText: `Super Over #${maxSoNum} tied! Another Super Over required.`,
        };
      }
    }
  }

  // Standard 2-innings limited overs
  if (rules.numberOfInnings === 2) {
    if (regularInnings.length < 2) {
      return {
        isDecided: false,
        resultType: 'in_progress',
        winnerSide: null,
        winnerTeamId: null,
        summaryText: 'Match in progress',
      };
    }

    const inn1 = regularInnings[0];
    const inn2 = regularInnings[1];
    const inn1EffectiveTotal = inn1.totalRuns;
    const inn2EffectiveTotal = inn2.totalRuns;
    const target = inn2.target ?? inn1EffectiveTotal + 1;

    if (inn2EffectiveTotal >= target) {
      const wktsRemaining = Math.max(0, inn2.maxWickets - inn2.wickets);
      return {
        isDecided: true,
        resultType: 'won_by_wickets',
        winnerSide: inn2.battingSide,
        winnerTeamId: teamIdBySide(inn2.battingSide),
        marginWickets: wktsRemaining,
        summaryText: `${teamNameBySide(inn2.battingSide)} won by ${wktsRemaining} wicket${wktsRemaining === 1 ? '' : 's'}`,
      };
    }

    const inn2Done =
      inn2.status === 'completed' || inn2.status === 'declared' || inn2.status === 'forfeited';

    if (inn2Done) {
      // Compare against par score (target - 1) so DLS revised targets also compute exact run margins or ties
      const parScore = target - 1;
      if (inn2EffectiveTotal === parScore) {
        return {
          isDecided: !rules.superOverEnabled,
          resultType: 'tied',
          winnerSide: null,
          winnerTeamId: null,
          needsSuperOver: rules.superOverEnabled,
          summaryText: rules.superOverEnabled ? 'Match Tied — Super Over required' : 'Match Tied',
        };
      }
      if (inn2EffectiveTotal < parScore) {
        const marginRuns = parScore - inn2EffectiveTotal;
        return {
          isDecided: true,
          resultType: 'won_by_runs',
          winnerSide: inn1.battingSide,
          winnerTeamId: teamIdBySide(inn1.battingSide),
          marginRuns,
          summaryText: `${teamNameBySide(inn1.battingSide)} won by ${marginRuns} run${marginRuns === 1 ? '' : 's'}`,
        };
      }
    }

    return {
      isDecided: false,
      resultType: 'in_progress',
      winnerSide: null,
      winnerTeamId: null,
      summaryText: 'Match in progress',
    };
  }

  // 4-innings Test / Multi-day match
  const sumBySide = (side: TeamSide) =>
    regularInnings.filter((i) => i.battingSide === side).reduce((acc, i) => acc + i.totalRuns, 0);

  const allCompleted = (i: InningsState) =>
    i.status === 'completed' || i.status === 'declared' || i.status === 'forfeited';

  if (regularInnings.length >= 3 && regularInnings.every(allCompleted)) {
    // Check innings victory after 3 innings (Team batting twice still trails Team batting once!)
    const countA = regularInnings.filter((i) => i.battingSide === 'A').length;
    const countB = regularInnings.filter((i) => i.battingSide === 'B').length;
    const totalA = sumBySide('A');
    const totalB = sumBySide('B');

    if (regularInnings.length === 3) {
      if (countA === 2 && countB === 1 && totalA < totalB) {
        const margin = totalB - totalA;
        return {
          isDecided: true,
          resultType: 'won_by_innings_and_runs',
          winnerSide: 'B',
          winnerTeamId: teamBId,
          marginRuns: margin,
          summaryText: `${teamBName} won by an innings and ${margin} run${margin === 1 ? '' : 's'}`,
        };
      }
      if (countB === 2 && countA === 1 && totalB < totalA) {
        const margin = totalA - totalB;
        return {
          isDecided: true,
          resultType: 'won_by_innings_and_runs',
          winnerSide: 'A',
          winnerTeamId: teamAId,
          marginRuns: margin,
          summaryText: `${teamAName} won by an innings and ${margin} run${margin === 1 ? '' : 's'}`,
        };
      }
    }
  }

  if (regularInnings.length === 4) {
    const inn4 = regularInnings[3];
    const chasingSide = inn4.battingSide;
    const defendingSide = inn4.bowlingSide;
    const chasingTotal = sumBySide(chasingSide);
    const defendingTotal = sumBySide(defendingSide);

    if (chasingTotal > defendingTotal) {
      const wktsLeft = Math.max(0, inn4.maxWickets - inn4.wickets);
      return {
        isDecided: true,
        resultType: 'won_by_wickets',
        winnerSide: chasingSide,
        winnerTeamId: teamIdBySide(chasingSide),
        marginWickets: wktsLeft,
        summaryText: `${teamNameBySide(chasingSide)} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`,
      };
    }

    if (allCompleted(inn4)) {
      if (chasingTotal === defendingTotal) {
        return {
          isDecided: true,
          resultType: 'tied',
          winnerSide: null,
          winnerTeamId: null,
          summaryText: 'Match Tied',
        };
      }
      const margin = defendingTotal - chasingTotal;
      return {
        isDecided: true,
        resultType: 'won_by_runs',
        winnerSide: defendingSide,
        winnerTeamId: teamIdBySide(defendingSide),
        marginRuns: margin,
        summaryText: `${teamNameBySide(defendingSide)} won by ${margin} run${margin === 1 ? '' : 's'}`,
      };
    }
  }

  return {
    isDecided: false,
    resultType: 'in_progress',
    winnerSide: null,
    winnerTeamId: null,
    summaryText: 'Match in progress',
  };
}

