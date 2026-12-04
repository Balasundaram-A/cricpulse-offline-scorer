import {
  BOWLER_CREDITED_DISMISSALS,
  FREE_HIT_ALLOWED_DISMISSALS,
  NO_BALL_ALLOWED_DISMISSALS,
  WIDE_ALLOWED_DISMISSALS,
} from './constants';
import { isNoBallExtra } from './freeHitManager';
import type { DismissalType, ExtraType, MatchRules } from './types';

export function isBowlerWicket(dismissalType: DismissalType): boolean {
  return BOWLER_CREDITED_DISMISSALS.has(dismissalType);
}

export function getAllowedDismissals(params: {
  extraType: ExtraType;
  isFreeHit: boolean;
  rules: MatchRules;
}): DismissalType[] {
  const all: DismissalType[] = [
    'bowled',
    'caught',
    'caught_and_bowled',
    'lbw',
    'run_out',
    'stumped',
    'hit_wicket',
    'retired_out',
    'obstructing_the_field',
    'hit_ball_twice',
    'timed_out',
  ];

  return all.filter((type) => {
    if (type === 'lbw' && !params.rules.lbwEnabled) return false;
    if (isNoBallExtra(params.extraType)) {
      return NO_BALL_ALLOWED_DISMISSALS.has(type);
    }
    if (params.extraType === 'wide') {
      return WIDE_ALLOWED_DISMISSALS.has(type);
    }
    if (params.isFreeHit) {
      return FREE_HIT_ALLOWED_DISMISSALS.has(type);
    }
    return true;
  });
}

export function validateDismissal(params: {
  dismissalType: DismissalType;
  extraType: ExtraType;
  isFreeHit: boolean;
  rules: MatchRules;
}): { valid: boolean; reason?: string } {
  if (params.dismissalType === 'lbw' && !params.rules.lbwEnabled) {
    return { valid: false, reason: 'LBW is disabled in match rules.' };
  }
  if (isNoBallExtra(params.extraType) && !NO_BALL_ALLOWED_DISMISSALS.has(params.dismissalType)) {
    return {
      valid: false,
      reason: `${params.dismissalType.replace(/_/g, ' ')} cannot occur off a No-Ball.`,
    };
  }
  if (params.extraType === 'wide' && !WIDE_ALLOWED_DISMISSALS.has(params.dismissalType)) {
    return {
      valid: false,
      reason: `${params.dismissalType.replace(/_/g, ' ')} cannot occur off a Wide.`,
    };
  }
  if (params.isFreeHit && !FREE_HIT_ALLOWED_DISMISSALS.has(params.dismissalType)) {
    return {
      valid: false,
      reason: `Only Run Out, Obstructing the Field, or Hit the Ball Twice apply on a Free Hit.`,
    };
  }
  return { valid: true };
}

export function formatDismissalText(params: {
  dismissalType: DismissalType;
  bowlerName?: string | null;
  fielderName?: string | null;
}): string {
  const b = params.bowlerName || 'Bowler';
  const f = params.fielderName || 'Fielder';
  switch (params.dismissalType) {
    case 'bowled':
      return `b ${b}`;
    case 'caught':
      return `c ${f} b ${b}`;
    case 'caught_and_bowled':
      return `c & b ${b}`;
    case 'lbw':
      return `lbw b ${b}`;
    case 'stumped':
      return `st ${f} b ${b}`;
    case 'hit_wicket':
      return `hit wicket b ${b}`;
    case 'run_out':
      return params.fielderName ? `run out (${f})` : 'run out';
    case 'retired_out':
      return 'retired out';
    case 'obstructing_the_field':
      return 'obstructing the field';
    case 'hit_ball_twice':
      return 'hit the ball twice';
    case 'timed_out':
      return 'timed out';
  }
}

