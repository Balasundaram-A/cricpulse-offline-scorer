import type { ExtraType, RecordBallInput, WicketEventPayload } from './types';

export function shouldSwapOnRuns(
  extraType: ExtraType,
  batRuns: number,
  additionalExtraRuns = 0
): boolean {
  if (extraType === 'none' || extraType === 'noball') {
    return batRuns % 2 === 1;
  }
  if (
    extraType === 'wide' ||
    extraType === 'bye' ||
    extraType === 'legbye' ||
    extraType === 'noball_bye' ||
    extraType === 'noball_legbye'
  ) {
    return additionalExtraRuns % 2 === 1;
  }
  return false;
}

export function resolveEndsAfterDelivery(params: {
  strikerId: string;
  nonStrikerId: string;
  input: RecordBallInput;
  wicketPayload?: WicketEventPayload | null;
  isEndOfOver: boolean;
}): {
  nextStrikerId: string | null;
  nextNonStrikerId: string | null;
  strikeRotated: boolean;
} {
  const { strikerId, nonStrikerId, input, wicketPayload, isEndOfOver } = params;
  let curStriker: string | null = strikerId;
  let curNonStriker: string | null = nonStrikerId;

  const swapEnds = () => {
    const tmp = curStriker;
    curStriker = curNonStriker;
    curNonStriker = tmp;
  };

  let strikeRotated = shouldSwapOnRuns(
    input.extraType,
    input.batRuns,
    input.additionalExtraRuns ?? 0
  );

  if (strikeRotated) {
    swapEnds();
  }

  if (wicketPayload) {
    const dismissedId = wicketPayload.dismissedBatterId;
    const incomingId = wicketPayload.newBatterId ?? null;

    if (
      wicketPayload.dismissalType === 'run_out' ||
      wicketPayload.dismissalType === 'obstructing_the_field'
    ) {
      // Reset to pre-ball positions and apply explicit crossing if provided
      if (wicketPayload.battersCrossed !== undefined) {
        curStriker = strikerId;
        curNonStriker = nonStrikerId;
        if (wicketPayload.battersCrossed) {
          swapEnds();
          strikeRotated = true;
        } else {
          strikeRotated = false;
        }
      }
      if (wicketPayload.newBatterAtEnd === 'striker') {
        const survivor = curStriker === dismissedId ? curNonStriker : curStriker;
        curStriker = incomingId;
        curNonStriker = survivor;
      } else if (wicketPayload.newBatterAtEnd === 'non_striker') {
        const survivor = curStriker === dismissedId ? curNonStriker : curStriker;
        curNonStriker = incomingId;
        curStriker = survivor;
      } else if (curStriker === dismissedId) {
        curStriker = incomingId;
      } else if (curNonStriker === dismissedId) {
        curNonStriker = incomingId;
      }
    } else {
      // MCC Law 18.11 (2022): for caught, bowled, lbw, stumped, hit wicket, etc.
      // incoming batter always comes to the striker's end (or replaces dismissed) before over-end swap
      if (dismissedId === strikerId) {
        curStriker = incomingId;
        curNonStriker = nonStrikerId;
      } else {
        curStriker = strikerId;
        curNonStriker = incomingId;
      }
      if (wicketPayload.newBatterAtEnd === 'non_striker') {
        const survivor = curStriker === incomingId ? curNonStriker : curStriker;
        curStriker = survivor;
        curNonStriker = incomingId;
      }
    }
  }

  if (isEndOfOver) {
    swapEnds();
  }

  return {
    nextStrikerId: curStriker,
    nextNonStrikerId: curNonStriker,
    strikeRotated,
  };
}

