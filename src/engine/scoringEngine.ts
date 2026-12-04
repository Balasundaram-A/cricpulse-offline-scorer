import { generateId, nowIso } from '../utils/id';
import { calculateDeliveryRuns } from './extrasCalculator';
import { isBowlerWicket, validateDismissal } from './wicketManager';
import type {
  InningsState,
  InningsTimelineEvent,
  MatchRules,
  RecordBallInput,
  WicketEventPayload,
} from './types';

export function buildDeliveryEvent(params: {
  matchId: string;
  inningsId: string;
  currentState: InningsState;
  nextSequenceNo: number;
  input: RecordBallInput;
  rules: MatchRules;
}): { event: InningsTimelineEvent; error?: string } {
  const { matchId, inningsId, currentState, nextSequenceNo, input, rules } = params;

  const effectiveRules: MatchRules =
    currentState.inningsType === 'super_over'
      ? {
          ...rules,
          oversPerInnings: 1,
          ballsPerOver: rules.superOverBallsPerInnings,
          maxOversPerBowler: 1,
          maxWickets: rules.superOverMaxWickets,
        }
      : rules;

  if (input.wicket) {
    const check = validateDismissal({
      dismissalType: input.wicket.dismissalType,
      extraType: input.extraType,
      isFreeHit: currentState.isNextBallFreeHit,
      rules: effectiveRules,
    });
    if (!check.valid) {
      return { event: null as unknown as InningsTimelineEvent, error: check.reason };
    }
  }

  const calc = calculateDeliveryRuns(input, effectiveRules);
  const overNumber = currentState.completedOvers;
  const ballInOver = calc.isLegalDelivery
    ? currentState.ballsInCurrentOver + 1
    : currentState.ballsInCurrentOver + 1;

  const wicketPayload: WicketEventPayload | null = input.wicket
    ? {
        ...input.wicket,
        isBowlerWicket: isBowlerWicket(input.wicket.dismissalType),
      }
    : null;

  const extraRunsMeta =
    input.extraType === 'noball_bye' || input.extraType === 'noball_legbye'
      ? JSON.stringify({ noBallPenalty: effectiveRules.noBallPenalty })
      : null;

  const ts = nowIso();
  const event: InningsTimelineEvent = {
    id: generateId(),
    matchId,
    inningsId,
    sequenceNo: nextSequenceNo,
    eventKind: input.extraType === 'penalty' ? 'penalty' : 'delivery',
    overNumber,
    ballInOver,
    strikerId: input.strikerId,
    nonStrikerId: input.nonStrikerId,
    bowlerId: input.bowlerId,
    batRuns: calc.batRuns,
    extraType: calc.extraType,
    extraRuns: calc.extraRuns,
    penaltyRuns: calc.penaltyRuns,
    penaltyAwardedTo: calc.penaltyAwardedTo ?? undefined,
    totalRuns: calc.totalRunsToBattingTeam,
    isLegalDelivery: calc.isLegalDelivery,
    isFreeHit: currentState.isNextBallFreeHit,
    isBoundary: calc.isBoundary,
    strikeRotated: false,
    isBallReplaced: Boolean(input.isBallReplaced),
    wicket: wicketPayload,
    notes: input.notes ?? null,
    payloadJson: extraRunsMeta,
    isVoided: false,
    timestamp: ts,
    updatedAt: ts,
  };

  return { event };
}

