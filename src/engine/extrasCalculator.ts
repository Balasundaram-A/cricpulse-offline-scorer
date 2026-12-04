import type { ExtraType, MatchRules, RecordBallInput } from './types';

export interface ComputedExtrasAndRuns {
  batRuns: number;
  extraType: ExtraType;
  extraRuns: number; // team extras excluding penalty
  wideRuns: number;
  noBallRuns: number;
  byeRuns: number;
  legByeRuns: number;
  penaltyRuns: number;
  penaltyAwardedTo: 'batting' | 'bowling' | null;
  totalRunsToBattingTeam: number;
  bowlingTeamPenaltyAwarded: number;
  bowlerRunsConceded: number;
  isLegalDelivery: boolean;
  batterCountsBallFaced: boolean;
  isBoundary: boolean;
}

export function calculateDeliveryRuns(input: RecordBallInput, rules: MatchRules): ComputedExtrasAndRuns {
  const penaltyRuns = Math.max(0, input.penaltyRuns ?? 0);
  const penaltyAwardedTo = penaltyRuns > 0 ? input.penaltyAwardedTo ?? 'batting' : null;
  const battingPenalty = penaltyAwardedTo === 'batting' ? penaltyRuns : 0;
  const bowlingPenalty = penaltyAwardedTo === 'bowling' ? penaltyRuns : 0;
  const additionalExtra = Math.max(0, input.additionalExtraRuns ?? 0);
  const rawBatRuns = Math.max(0, input.batRuns);

  switch (input.extraType) {
    case 'none': {
      const isBoundary = input.isBoundary ?? (rawBatRuns === 4 || rawBatRuns === 6);
      return {
        batRuns: rawBatRuns,
        extraType: 'none',
        extraRuns: 0,
        wideRuns: 0,
        noBallRuns: 0,
        byeRuns: 0,
        legByeRuns: 0,
        penaltyRuns,
        penaltyAwardedTo,
        totalRunsToBattingTeam: rawBatRuns + battingPenalty,
        bowlingTeamPenaltyAwarded: bowlingPenalty,
        bowlerRunsConceded: rawBatRuns,
        isLegalDelivery: true,
        batterCountsBallFaced: true,
        isBoundary,
      };
    }

    case 'wide': {
      const wideRuns = rules.widePenalty + additionalExtra;
      return {
        batRuns: 0,
        extraType: 'wide',
        extraRuns: wideRuns,
        wideRuns,
        noBallRuns: 0,
        byeRuns: 0,
        legByeRuns: 0,
        penaltyRuns,
        penaltyAwardedTo,
        totalRunsToBattingTeam: wideRuns + battingPenalty,
        bowlingTeamPenaltyAwarded: bowlingPenalty,
        bowlerRunsConceded: wideRuns,
        isLegalDelivery: false,
        batterCountsBallFaced: false,
        isBoundary: false,
      };
    }

    case 'noball': {
      const nbRuns = rules.noBallPenalty;
      const isBoundary = input.isBoundary ?? (rawBatRuns === 4 || rawBatRuns === 6);
      return {
        batRuns: rawBatRuns,
        extraType: 'noball',
        extraRuns: nbRuns,
        wideRuns: 0,
        noBallRuns: nbRuns,
        byeRuns: 0,
        legByeRuns: 0,
        penaltyRuns,
        penaltyAwardedTo,
        totalRunsToBattingTeam: rawBatRuns + nbRuns + battingPenalty,
        bowlingTeamPenaltyAwarded: bowlingPenalty,
        bowlerRunsConceded: rawBatRuns + nbRuns,
        isLegalDelivery: false,
        batterCountsBallFaced: true,
        isBoundary,
      };
    }

    case 'noball_bye': {
      const nbRuns = rules.noBallPenalty;
      const byeRuns = additionalExtra;
      return {
        batRuns: 0,
        extraType: 'noball_bye',
        extraRuns: nbRuns + byeRuns,
        wideRuns: 0,
        noBallRuns: nbRuns,
        byeRuns,
        legByeRuns: 0,
        penaltyRuns,
        penaltyAwardedTo,
        totalRunsToBattingTeam: nbRuns + byeRuns + battingPenalty,
        bowlingTeamPenaltyAwarded: bowlingPenalty,
        bowlerRunsConceded: nbRuns,
        isLegalDelivery: false,
        batterCountsBallFaced: true,
        isBoundary: false,
      };
    }

    case 'noball_legbye': {
      const nbRuns = rules.noBallPenalty;
      const legByeRuns = additionalExtra;
      return {
        batRuns: 0,
        extraType: 'noball_legbye',
        extraRuns: nbRuns + legByeRuns,
        wideRuns: 0,
        noBallRuns: nbRuns,
        byeRuns: 0,
        legByeRuns,
        penaltyRuns,
        penaltyAwardedTo,
        totalRunsToBattingTeam: nbRuns + legByeRuns + battingPenalty,
        bowlingTeamPenaltyAwarded: bowlingPenalty,
        bowlerRunsConceded: nbRuns,
        isLegalDelivery: false,
        batterCountsBallFaced: true,
        isBoundary: false,
      };
    }

    case 'bye': {
      const byeRuns = additionalExtra;
      return {
        batRuns: 0,
        extraType: 'bye',
        extraRuns: byeRuns,
        wideRuns: 0,
        noBallRuns: 0,
        byeRuns,
        legByeRuns: 0,
        penaltyRuns,
        penaltyAwardedTo,
        totalRunsToBattingTeam: byeRuns + battingPenalty,
        bowlingTeamPenaltyAwarded: bowlingPenalty,
        bowlerRunsConceded: 0,
        isLegalDelivery: true,
        batterCountsBallFaced: true,
        isBoundary: false,
      };
    }

    case 'legbye': {
      const legByeRuns = additionalExtra;
      return {
        batRuns: 0,
        extraType: 'legbye',
        extraRuns: legByeRuns,
        wideRuns: 0,
        noBallRuns: 0,
        byeRuns: 0,
        legByeRuns,
        penaltyRuns,
        penaltyAwardedTo,
        totalRunsToBattingTeam: legByeRuns + battingPenalty,
        bowlingTeamPenaltyAwarded: bowlingPenalty,
        bowlerRunsConceded: 0,
        isLegalDelivery: true,
        batterCountsBallFaced: true,
        isBoundary: false,
      };
    }

    case 'penalty': {
      const pRuns = penaltyRuns || additionalExtra || 5;
      const awardTo = input.penaltyAwardedTo ?? 'batting';
      return {
        batRuns: 0,
        extraType: 'penalty',
        extraRuns: 0,
        wideRuns: 0,
        noBallRuns: 0,
        byeRuns: 0,
        legByeRuns: 0,
        penaltyRuns: pRuns,
        penaltyAwardedTo: awardTo,
        totalRunsToBattingTeam: awardTo === 'batting' ? pRuns : 0,
        bowlingTeamPenaltyAwarded: awardTo === 'bowling' ? pRuns : 0,
        bowlerRunsConceded: 0,
        isLegalDelivery: false,
        batterCountsBallFaced: false,
        isBoundary: false,
      };
    }
  }
}

