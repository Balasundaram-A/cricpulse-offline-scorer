import {
  BallType,
  BattingStyle,
  BowlingStyle,
  DismissalType,
  MatchFormat,
  MatchRules,
  MatchType,
  PlayingRole,
} from './types';

export const BATTING_STYLE_LABELS: Record<BattingStyle, string> = {
  right_hand: 'Right-hand bat',
  left_hand: 'Left-hand bat',
};

export const BOWLING_STYLE_LABELS: Record<BowlingStyle, string> = {
  right_arm_fast: 'Right-arm fast',
  right_arm_medium: 'Right-arm medium',
  right_arm_off_spin: 'Right-arm off-spin',
  right_arm_leg_spin: 'Right-arm leg-spin',
  left_arm_fast: 'Left-arm fast',
  left_arm_medium: 'Left-arm medium',
  left_arm_orthodox: 'Left-arm orthodox',
  left_arm_chinaman: 'Left-arm chinaman',
};

export const PLAYING_ROLE_LABELS: Record<PlayingRole, string> = {
  batsman: 'Batsman',
  bowler: 'Bowler',
  all_rounder: 'All-rounder',
  wicketkeeper: 'Wicketkeeper',
};

export const BALL_TYPE_LABELS: Record<BallType, string> = {
  leather_white: 'White Leather',
  leather_red: 'Red Leather',
  leather_pink: 'Pink Leather',
  tennis_heavy: 'Heavy Tennis',
  tennis_soft: 'Soft Tennis',
  synthetic: 'Synthetic / Turf',
};

export const MATCH_TYPE_LABELS: Record<MatchType, string> = {
  friendly: 'Friendly',
  tournament: 'Tournament',
  league: 'League',
  practice: 'Practice Match',
  bilateral: 'Bilateral Series',
};

export const DISMISSAL_LABELS: Record<DismissalType, string> = {
  bowled: 'Bowled',
  caught: 'Caught',
  caught_and_bowled: 'Caught & Bowled',
  lbw: 'LBW',
  run_out: 'Run Out',
  stumped: 'Stumped',
  hit_wicket: 'Hit Wicket',
  retired_out: 'Retired Out',
  obstructing_the_field: 'Obstructing the Field',
  hit_ball_twice: 'Hit the Ball Twice',
  timed_out: 'Timed Out',
};

export const BOWLER_CREDITED_DISMISSALS = new Set<DismissalType>([
  'bowled',
  'caught',
  'caught_and_bowled',
  'lbw',
  'stumped',
  'hit_wicket',
]);

export const FREE_HIT_ALLOWED_DISMISSALS = new Set<DismissalType>([
  'run_out',
  'obstructing_the_field',
  'hit_ball_twice',
]);

export const NO_BALL_ALLOWED_DISMISSALS = new Set<DismissalType>([
  'run_out',
  'obstructing_the_field',
  'hit_ball_twice',
]);

export const WIDE_ALLOWED_DISMISSALS = new Set<DismissalType>([
  'stumped',
  'run_out',
  'hit_wicket',
  'obstructing_the_field',
]);

export function createRulesPreset(format: MatchFormat, playingCount = 11, customOvers?: number): MatchRules {
  const safeMaxWickets = Math.max(1, playingCount - 1);

  switch (format) {
    case 'T10':
      return {
        oversPerInnings: 10,
        ballsPerOver: 6,
        maxOversPerBowler: 2,
        powerplays: [{ id: 'pp1', name: 'Powerplay 1', startOver: 1, endOver: 3, maxFieldersOutside: 2 }],
        numberOfInnings: 2,
        maxWickets: safeMaxWickets,
        widePenalty: 1,
        noBallPenalty: 1,
        byesEnabled: true,
        legByesEnabled: true,
        freeHitEnabled: true,
        lbwEnabled: true,
        retiredHurtAllowed: true,
        superOverEnabled: true,
        superOverMaxWickets: Math.min(2, safeMaxWickets),
        superOverBallsPerInnings: 6,
        dlsEnabled: true,
        followOnMargin: null,
      };
    case 'T20':
      return {
        oversPerInnings: 20,
        ballsPerOver: 6,
        maxOversPerBowler: 4,
        powerplays: [{ id: 'pp1', name: 'Powerplay 1', startOver: 1, endOver: 6, maxFieldersOutside: 2 }],
        numberOfInnings: 2,
        maxWickets: safeMaxWickets,
        widePenalty: 1,
        noBallPenalty: 1,
        byesEnabled: true,
        legByesEnabled: true,
        freeHitEnabled: true,
        lbwEnabled: true,
        retiredHurtAllowed: true,
        superOverEnabled: true,
        superOverMaxWickets: Math.min(2, safeMaxWickets),
        superOverBallsPerInnings: 6,
        dlsEnabled: true,
        followOnMargin: null,
      };
    case 'T25':
      return {
        oversPerInnings: 25,
        ballsPerOver: 6,
        maxOversPerBowler: 5,
        powerplays: [{ id: 'pp1', name: 'Powerplay 1', startOver: 1, endOver: 7, maxFieldersOutside: 2 }],
        numberOfInnings: 2,
        maxWickets: safeMaxWickets,
        widePenalty: 1,
        noBallPenalty: 1,
        byesEnabled: true,
        legByesEnabled: true,
        freeHitEnabled: true,
        lbwEnabled: true,
        retiredHurtAllowed: true,
        superOverEnabled: true,
        superOverMaxWickets: Math.min(2, safeMaxWickets),
        superOverBallsPerInnings: 6,
        dlsEnabled: true,
        followOnMargin: null,
      };
    case 'T30':
      return {
        oversPerInnings: 30,
        ballsPerOver: 6,
        maxOversPerBowler: 6,
        powerplays: [{ id: 'pp1', name: 'Powerplay 1', startOver: 1, endOver: 8, maxFieldersOutside: 2 }],
        numberOfInnings: 2,
        maxWickets: safeMaxWickets,
        widePenalty: 1,
        noBallPenalty: 1,
        byesEnabled: true,
        legByesEnabled: true,
        freeHitEnabled: true,
        lbwEnabled: true,
        retiredHurtAllowed: true,
        superOverEnabled: true,
        superOverMaxWickets: Math.min(2, safeMaxWickets),
        superOverBallsPerInnings: 6,
        dlsEnabled: true,
        followOnMargin: null,
      };
    case 'ODI':
      return {
        oversPerInnings: 50,
        ballsPerOver: 6,
        maxOversPerBowler: 10,
        powerplays: [
          { id: 'pp1', name: 'Powerplay 1', startOver: 1, endOver: 10, maxFieldersOutside: 2 },
          { id: 'pp2', name: 'Powerplay 2', startOver: 11, endOver: 40, maxFieldersOutside: 4 },
          { id: 'pp3', name: 'Powerplay 3', startOver: 41, endOver: 50, maxFieldersOutside: 5 },
        ],
        numberOfInnings: 2,
        maxWickets: safeMaxWickets,
        widePenalty: 1,
        noBallPenalty: 1,
        byesEnabled: true,
        legByesEnabled: true,
        freeHitEnabled: true,
        lbwEnabled: true,
        retiredHurtAllowed: true,
        superOverEnabled: true,
        superOverMaxWickets: Math.min(2, safeMaxWickets),
        superOverBallsPerInnings: 6,
        dlsEnabled: true,
        followOnMargin: null,
      };
    case 'TEST':
      return {
        oversPerInnings: null,
        ballsPerOver: 6,
        maxOversPerBowler: null,
        powerplays: [],
        numberOfInnings: 4,
        maxWickets: safeMaxWickets,
        widePenalty: 1,
        noBallPenalty: 1,
        byesEnabled: true,
        legByesEnabled: true,
        freeHitEnabled: false,
        lbwEnabled: true,
        retiredHurtAllowed: true,
        superOverEnabled: false,
        superOverMaxWickets: Math.min(2, safeMaxWickets),
        superOverBallsPerInnings: 6,
        dlsEnabled: false,
        followOnMargin: 200,
      };
    case 'CUSTOM':
    default: {
      const overs = Math.max(1, customOvers ?? 8);
      const maxPerBowler = Math.max(1, Math.ceil(overs / 5));
      const ppEnd = Math.max(1, Math.floor(overs * 0.3));
      return {
        oversPerInnings: overs,
        ballsPerOver: 6,
        maxOversPerBowler: maxPerBowler,
        powerplays: overs >= 4 ? [{ id: 'pp1', name: 'Powerplay 1', startOver: 1, endOver: ppEnd, maxFieldersOutside: 2 }] : [],
        numberOfInnings: 2,
        maxWickets: safeMaxWickets,
        widePenalty: 1,
        noBallPenalty: 1,
        byesEnabled: true,
        legByesEnabled: true,
        freeHitEnabled: true,
        lbwEnabled: true,
        retiredHurtAllowed: true,
        superOverEnabled: true,
        superOverMaxWickets: Math.min(2, safeMaxWickets),
        superOverBallsPerInnings: 6,
        dlsEnabled: true,
        followOnMargin: null,
      };
    }
  }
}

