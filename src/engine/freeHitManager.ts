import type { ExtraType, MatchRules } from './types';

export function isNoBallExtra(extraType: ExtraType): boolean {
  return extraType === 'noball' || extraType === 'noball_bye' || extraType === 'noball_legbye';
}

export function computeNextBallFreeHit(params: {
  currentIsFreeHit: boolean;
  extraType: ExtraType;
  isLegalDelivery: boolean;
  rules: MatchRules;
}): boolean {
  const { currentIsFreeHit, extraType, isLegalDelivery, rules } = params;
  if (!rules.freeHitEnabled) return false;
  if (isNoBallExtra(extraType)) return true;
  if (currentIsFreeHit && !isLegalDelivery) return true;
  return false;
}

