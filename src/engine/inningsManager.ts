import { formatOvers, formatRunRate } from '../utils/formatters';
import { computeBattingCard } from './battingCalculator';
import { computeBowlingCard, isBowlerChargeableEvent } from './bowlingCalculator';
import { computeNextBallFreeHit, isNoBallExtra } from './freeHitManager';
import { getBowlerAvailability } from './overManager';
import { computePowerplayState } from './powerplayManager';
import { resolveEndsAfterDelivery } from './strikeRotation';
import { formatDismissalText } from './wicketManager';
import type {
  BallBadgeItem,
  ExtrasBreakdown,
  FallOfWicket,
  InningsState,
  InningsStatus,
  InningsTimelineEvent,
  MatchPlayerSnapshot,
  MatchRules,
  OverSummary,
  PartnershipRecord,
  TeamSide,
} from './types';

function buildBallBadge(
  ev: InningsTimelineEvent,
  playerNameMap: Map<string, string>
): BallBadgeItem {
  const bowler = playerNameMap.get(ev.bowlerId) ?? 'Bowler';
  const striker = playerNameMap.get(ev.strikerId) ?? 'Batter';
  const coord = `${ev.overNumber}.${ev.ballInOver}`;

  let shortLabel = String(ev.batRuns);
  let label = `${ev.batRuns}`;

  if (ev.wicket) {
    shortLabel = ev.totalRuns > 0 ? `${ev.totalRuns}+W` : 'W';
    label = 'W';
  } else if (ev.extraType === 'wide') {
    shortLabel = ev.extraRuns > 1 ? `Wd+${ev.extraRuns - 1}` : 'Wd';
    label = shortLabel;
  } else if (ev.extraType === 'noball') {
    shortLabel = ev.batRuns > 0 ? `NB+${ev.batRuns}` : 'NB';
    label = shortLabel;
  } else if (ev.extraType === 'noball_bye') {
    shortLabel = `NB+${ev.extraRuns - 1}b`;
    label = shortLabel;
  } else if (ev.extraType === 'noball_legbye') {
    shortLabel = `NB+${ev.extraRuns - 1}lb`;
    label = shortLabel;
  } else if (ev.extraType === 'bye') {
    shortLabel = `${ev.extraRuns}B`;
    label = shortLabel;
  } else if (ev.extraType === 'legbye') {
    shortLabel = `${ev.extraRuns}LB`;
    label = shortLabel;
  } else if (ev.extraType === 'penalty') {
    shortLabel = `${ev.penaltyRuns}P`;
    label = shortLabel;
  } else if (ev.batRuns === 0) {
    shortLabel = '•';
    label = '0';
  }

  let commentary = `${coord} ${bowler} to ${striker}: `;
  if (ev.wicket) {
    const dText = formatDismissalText({
      dismissalType: ev.wicket.dismissalType,
      bowlerName: bowler,
      fielderName: ev.wicket.fielderId ? playerNameMap.get(ev.wicket.fielderId) : null,
    });
    commentary += `OUT! ${dText}.`;
  } else if (ev.extraType === 'wide') {
    commentary += `Wide ball (${ev.extraRuns} wide${ev.extraRuns > 1 ? 's' : ''}).`;
  } else if (isNoBallExtra(ev.extraType)) {
    commentary += `No-ball! ${ev.totalRuns} run${ev.totalRuns === 1 ? '' : 's'} added.`;
  } else if (ev.extraType === 'bye') {
    commentary += `${ev.extraRuns} bye${ev.extraRuns === 1 ? '' : 's'}.`;
  } else if (ev.extraType === 'legbye') {
    commentary += `${ev.extraRuns} leg bye${ev.extraRuns === 1 ? '' : 's'}.`;
  } else if (ev.batRuns === 4 && ev.isBoundary) {
    commentary += 'FOUR! Timed through the gap.';
  } else if (ev.batRuns === 6 && ev.isBoundary) {
    commentary += 'SIX! Cleared the boundary cleanly.';
  } else if (ev.batRuns === 0) {
    commentary += 'No run, solid defense.';
  } else {
    commentary += `${ev.batRuns} run${ev.batRuns === 1 ? '' : 's'}.`;
  }

  return {
    eventId: ev.id,
    sequenceNo: ev.sequenceNo,
    overNumber: ev.overNumber,
    ballInOver: ev.ballInOver,
    label,
    shortLabel,
    totalRuns: ev.totalRuns,
    batRuns: ev.batRuns,
    extraType: ev.extraType,
    isLegalDelivery: ev.isLegalDelivery,
    isWicket: Boolean(ev.wicket),
    isBoundary: ev.isBoundary,
    isFour: ev.batRuns === 4 && ev.isBoundary,
    isSix: ev.batRuns === 6 && ev.isBoundary,
    isFreeHit: ev.isFreeHit,
    commentary,
  };
}

export function computeInningsState(params: {
  inningsId: string;
  inningsNumber: number;
  inningsType: 'regular' | 'super_over';
  superOverNumber: number;
  battingSide: TeamSide;
  bowlingSide: TeamSide;
  battingTeamId: string;
  bowlingTeamId: string;
  persistedStatus: InningsStatus;
  targetRuns: number | null;
  revisedTargetRuns: number | null;
  revisedOvers: number | null;
  rules: MatchRules;
  players: MatchPlayerSnapshot[];
  events: InningsTimelineEvent[];
}): InningsState {
  const {
    inningsId,
    inningsNumber,
    inningsType,
    superOverNumber,
    battingSide,
    bowlingSide,
    battingTeamId,
    bowlingTeamId,
    persistedStatus,
    targetRuns,
    revisedTargetRuns,
    revisedOvers,
    rules,
    players,
    events,
  } = params;

  const ballsPerOver = inningsType === 'super_over' ? rules.superOverBallsPerInnings : rules.ballsPerOver;
  const maxOvers =
    inningsType === 'super_over'
      ? 1
      : revisedOvers !== null && revisedOvers !== undefined
      ? revisedOvers
      : rules.oversPerInnings;
  const maxBalls = maxOvers !== null ? maxOvers * ballsPerOver : null;
  const maxWickets = inningsType === 'super_over' ? rules.superOverMaxWickets : rules.maxWickets;
  const effectiveTarget = revisedTargetRuns ?? targetRuns;

  const battingSquad = players.filter((p) => p.side === battingSide);
  const bowlingSquad = players.filter((p) => p.side === bowlingSide);
  const playerNameMap = new Map<string, string>(players.map((p) => [p.playerId, p.fullName]));

  let totalRuns = 0;
  let bowlingTeamPenaltyAwarded = 0;
  let wickets = 0;
  let legalBalls = 0;

  let strikerId: string | null = null;
  let nonStrikerId: string | null = null;
  let currentBowlerId: string | null = null;
  let previousOverBowlerId: string | null = null;
  let isNextBallFreeHit = false;
  let isOverJustCompleted = false;
  let needsNextBatter = false;
  let needsNextBowler = false;
  let status: InningsStatus = persistedStatus;

  const extras: ExtrasBreakdown = {
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    penalty: 0,
    total: 0,
  };

  const outSet = new Set<string>();
  const retiredHurtSet = new Set<string>();
  const battedOrBattedBeforeSet = new Set<string>();
  const fallOfWickets: FallOfWicket[] = [];
  const partnerships: PartnershipRecord[] = [];
  let activePartnership: PartnershipRecord | null = null;

  const openPartnership = (b1: string | null, b2: string | null) => {
    if (!b1 || !b2) {
      activePartnership = null;
      return;
    }
    activePartnership = {
      partnershipNumber: partnerships.length + 1,
      batter1Id: b1,
      batter1Name: playerNameMap.get(b1) ?? 'Batter 1',
      batter2Id: b2,
      batter2Name: playerNameMap.get(b2) ?? 'Batter 2',
      runs: 0,
      balls: 0,
      batter1Runs: 0,
      batter1Balls: 0,
      batter2Runs: 0,
      batter2Balls: 0,
      extras: 0,
      isActive: true,
      endedReason: 'active',
    };
  };

  const closePartnership = (reason: PartnershipRecord['endedReason']) => {
    if (activePartnership) {
      activePartnership.isActive = false;
      activePartnership.endedReason = reason;
      partnerships.push(activePartnership);
      activePartnership = null;
    }
  };

  // Track overs
  interface MutableOver {
    overNumber: number;
    bowlerId: string;
    bowlersInOver: Set<string>;
    runs: number;
    bowlerRunsConceded: number;
    wickets: number;
    legalBalls: number;
    balls: BallBadgeItem[];
  }
  const overMap = new Map<number, MutableOver>();
  const bowlerLegalBallsMap = new Map<string, number>();

  const activeEvents = events.filter((e) => !e.isVoided).sort((a, b) => a.sequenceNo - b.sequenceNo);

  for (const ev of activeEvents) {
    if (ev.eventKind === 'declaration') {
      status = 'declared';
      continue;
    }
    if (ev.eventKind === 'forfeiture') {
      status = 'forfeited';
      continue;
    }
    if (ev.eventKind === 'strike_swap') {
      [strikerId, nonStrikerId] = [nonStrikerId, strikerId];
      continue;
    }
    if (ev.eventKind === 'bowler_change') {
      if (ev.sequenceNo === 1 && !strikerId && !nonStrikerId) {
        strikerId = ev.strikerId || null;
        nonStrikerId = ev.nonStrikerId || null;
        if (strikerId) battedOrBattedBeforeSet.add(strikerId);
        if (nonStrikerId) battedOrBattedBeforeSet.add(nonStrikerId);
        openPartnership(strikerId, nonStrikerId);
      }
      currentBowlerId = ev.bowlerId || null;
      needsNextBowler = false;
      isOverJustCompleted = false;
      continue;
    }

    if (ev.eventKind === 'retired_hurt') {
      const payload = ev.payloadJson
        ? (JSON.parse(ev.payloadJson) as { retiredPlayerId?: string; newBatterId?: string })
        : {};
      const retiredId = payload.retiredPlayerId || ev.strikerId;
      retiredHurtSet.add(retiredId);
      closePartnership('retired_hurt');
      const incoming = payload.newBatterId ?? null;
      if (strikerId === retiredId) {
        strikerId = incoming;
      } else if (nonStrikerId === retiredId) {
        nonStrikerId = incoming;
      }
      if (incoming) {
        retiredHurtSet.delete(incoming);
        battedOrBattedBeforeSet.add(incoming);
        openPartnership(strikerId, nonStrikerId);
        needsNextBatter = false;
      } else {
        needsNextBatter = true;
      }
      continue;
    }

    if (ev.eventKind === 'retired_out') {
      const payload = ev.payloadJson
        ? (JSON.parse(ev.payloadJson) as { retiredPlayerId?: string; newBatterId?: string })
        : {};
      const retiredId = payload.retiredPlayerId || ev.strikerId;
      outSet.add(retiredId);
      wickets += 1;
      fallOfWickets.push({
        wicketNumber: wickets,
        score: totalRuns,
        overBall: formatOvers(legalBalls, ballsPerOver),
        dismissedPlayerId: retiredId,
        dismissedPlayerName: playerNameMap.get(retiredId) ?? 'Batter',
        dismissalText: 'retired out',
        sequenceNo: ev.sequenceNo,
      });
      closePartnership('wicket');
      const incoming = payload.newBatterId ?? null;
      if (strikerId === retiredId) {
        strikerId = incoming;
      } else if (nonStrikerId === retiredId) {
        nonStrikerId = incoming;
      }
      if (incoming) {
        retiredHurtSet.delete(incoming);
        battedOrBattedBeforeSet.add(incoming);
        openPartnership(strikerId, nonStrikerId);
        needsNextBatter = false;
      } else if (wickets < maxWickets) {
        needsNextBatter = true;
      }
      continue;
    }

    if (ev.eventKind === 'penalty') {
      if (ev.penaltyAwardedTo === 'bowling') {
        bowlingTeamPenaltyAwarded += ev.penaltyRuns;
      } else {
        totalRuns += ev.penaltyRuns;
        extras.penalty += ev.penaltyRuns;
        extras.total += ev.penaltyRuns;
      }
      continue;
    }

    if (ev.eventKind !== 'delivery') continue;

    // Ensure opening batters & partnership initialized even if sequence 1 was direct delivery
    if (!strikerId && ev.strikerId) strikerId = ev.strikerId;
    if (!nonStrikerId && ev.nonStrikerId) nonStrikerId = ev.nonStrikerId;
    if (!currentBowlerId && ev.bowlerId) currentBowlerId = ev.bowlerId;
    if (!activePartnership && strikerId && nonStrikerId) {
      battedOrBattedBeforeSet.add(strikerId);
      battedOrBattedBeforeSet.add(nonStrikerId);
      openPartnership(strikerId, nonStrikerId);
    }

    // Also handle incoming batter arriving via direct selection if previous ball had wicket without newBatterId
    if (needsNextBatter && ev.strikerId && ev.nonStrikerId) {
      strikerId = ev.strikerId;
      nonStrikerId = ev.nonStrikerId;
      battedOrBattedBeforeSet.add(strikerId);
      battedOrBattedBeforeSet.add(nonStrikerId);
      retiredHurtSet.delete(strikerId);
      retiredHurtSet.delete(nonStrikerId);
      if (!activePartnership) {
        openPartnership(strikerId, nonStrikerId);
      }
      needsNextBatter = false;
    }

    const overIdx = Math.floor(legalBalls / ballsPerOver);
    let ov = overMap.get(overIdx);
    if (!ov) {
      ov = {
        overNumber: overIdx,
        bowlerId: ev.bowlerId,
        bowlersInOver: new Set([ev.bowlerId]),
        runs: 0,
        bowlerRunsConceded: 0,
        wickets: 0,
        legalBalls: 0,
        balls: [],
      };
      overMap.set(overIdx, ov);
    } else {
      ov.bowlersInOver.add(ev.bowlerId);
    }

    // Accumulate runs & extras
    if (ev.penaltyAwardedTo === 'bowling') {
      bowlingTeamPenaltyAwarded += ev.penaltyRuns;
      totalRuns += ev.totalRuns - ev.penaltyRuns;
    } else {
      totalRuns += ev.totalRuns;
    }

    if (ev.extraType === 'wide') {
      extras.wides += ev.extraRuns;
      extras.total += ev.extraRuns;
    } else if (ev.extraType === 'noball') {
      extras.noBalls += ev.extraRuns;
      extras.total += ev.extraRuns;
    } else if (ev.extraType === 'noball_bye') {
      let nbPen = 1;
      if (ev.payloadJson) {
        try {
          const p = JSON.parse(ev.payloadJson) as { noBallPenalty?: number };
          if (typeof p.noBallPenalty === 'number') nbPen = p.noBallPenalty;
        } catch {
          // ignore
        }
      }
      extras.noBalls += nbPen;
      extras.byes += Math.max(0, ev.extraRuns - nbPen);
      extras.total += ev.extraRuns;
    } else if (ev.extraType === 'noball_legbye') {
      let nbPen = 1;
      if (ev.payloadJson) {
        try {
          const p = JSON.parse(ev.payloadJson) as { noBallPenalty?: number };
          if (typeof p.noBallPenalty === 'number') nbPen = p.noBallPenalty;
        } catch {
          // ignore
        }
      }
      extras.noBalls += nbPen;
      extras.legByes += Math.max(0, ev.extraRuns - nbPen);
      extras.total += ev.extraRuns;
    } else if (ev.extraType === 'bye') {
      extras.byes += ev.extraRuns;
      extras.total += ev.extraRuns;
    } else if (ev.extraType === 'legbye') {
      extras.legByes += ev.extraRuns;
      extras.total += ev.extraRuns;
    }

    if (ev.penaltyRuns > 0 && ev.penaltyAwardedTo !== 'bowling') {
      extras.penalty += ev.penaltyRuns;
      extras.total += ev.penaltyRuns;
    }

    if (ev.isLegalDelivery) {
      legalBalls += 1;
      ov.legalBalls += 1;
      bowlerLegalBallsMap.set(ev.bowlerId, (bowlerLegalBallsMap.get(ev.bowlerId) ?? 0) + 1);
    }

    ov.runs += ev.penaltyAwardedTo === 'bowling' ? ev.totalRuns - ev.penaltyRuns : ev.totalRuns;
    ov.bowlerRunsConceded += isBowlerChargeableEvent(ev);
    ov.balls.push(buildBallBadge(ev, playerNameMap));

    // Partnership update
    const curPart = activePartnership as PartnershipRecord | null;
    if (curPart) {
      const addedRuns = ev.penaltyAwardedTo === 'bowling' ? ev.totalRuns - ev.penaltyRuns : ev.totalRuns;
      curPart.runs += addedRuns;
      if (ev.extraType !== 'wide' && ev.extraType !== 'penalty') {
        curPart.balls += 1;
        if (ev.strikerId === curPart.batter1Id) {
          curPart.batter1Balls += 1;
        } else if (ev.strikerId === curPart.batter2Id) {
          curPart.batter2Balls += 1;
        }
      }
      if (ev.extraType === 'none' || isNoBallExtra(ev.extraType)) {
        if (ev.strikerId === curPart.batter1Id) {
          curPart.batter1Runs += ev.batRuns;
        } else if (ev.strikerId === curPart.batter2Id) {
          curPart.batter2Runs += ev.batRuns;
        }
      }
      curPart.extras += ev.extraRuns + (ev.penaltyAwardedTo !== 'bowling' ? ev.penaltyRuns : 0);
    }

    // Wicket on delivery
    if (ev.wicket) {
      wickets += 1;
      ov.wickets += 1;
      outSet.add(ev.wicket.dismissedBatterId);
      fallOfWickets.push({
        wicketNumber: wickets,
        score: totalRuns,
        overBall: formatOvers(legalBalls, ballsPerOver),
        dismissedPlayerId: ev.wicket.dismissedBatterId,
        dismissedPlayerName: playerNameMap.get(ev.wicket.dismissedBatterId) ?? 'Batter',
        dismissalText: formatDismissalText({
          dismissalType: ev.wicket.dismissalType,
          bowlerName: playerNameMap.get(ev.bowlerId),
          fielderName: ev.wicket.fielderId ? playerNameMap.get(ev.wicket.fielderId) : null,
        }),
        sequenceNo: ev.sequenceNo,
      });
      closePartnership('wicket');
    }

    const overCompletedNow = ev.isLegalDelivery && legalBalls > 0 && legalBalls % ballsPerOver === 0;
    const endedEnds = resolveEndsAfterDelivery({
      strikerId: ev.strikerId,
      nonStrikerId: ev.nonStrikerId,
      input: {
        strikerId: ev.strikerId,
        nonStrikerId: ev.nonStrikerId,
        bowlerId: ev.bowlerId,
        batRuns: ev.batRuns,
        extraType: ev.extraType,
        additionalExtraRuns:
          ev.extraType === 'wide'
            ? Math.max(0, ev.extraRuns - rules.widePenalty)
            : ev.extraType === 'noball_bye' || ev.extraType === 'noball_legbye'
            ? Math.max(0, ev.extraRuns - rules.noBallPenalty)
            : ev.extraRuns,
        penaltyRuns: ev.penaltyRuns,
        penaltyAwardedTo: ev.penaltyAwardedTo,
        isBoundary: ev.isBoundary,
        isBallReplaced: ev.isBallReplaced,
        wicket: ev.wicket ?? null,
      },
      wicketPayload: ev.wicket ?? null,
      isEndOfOver: overCompletedNow,
    });

    strikerId = endedEnds.nextStrikerId;
    nonStrikerId = endedEnds.nextNonStrikerId;

    if (ev.wicket) {
      if (ev.wicket.newBatterId) {
        battedOrBattedBeforeSet.add(ev.wicket.newBatterId);
        retiredHurtSet.delete(ev.wicket.newBatterId);
        openPartnership(strikerId, nonStrikerId);
        needsNextBatter = false;
      } else if (wickets < maxWickets) {
        needsNextBatter = true;
      }
    }

    isNextBallFreeHit = computeNextBallFreeHit({
      currentIsFreeHit: isNextBallFreeHit,
      extraType: ev.extraType,
      isLegalDelivery: ev.isLegalDelivery,
      rules,
    });

    if (overCompletedNow) {
      previousOverBowlerId = ev.bowlerId;
      currentBowlerId = null;
      isOverJustCompleted = true;
      needsNextBowler = true;
    } else {
      isOverJustCompleted = false;
      needsNextBowler = false;
      currentBowlerId = ev.bowlerId;
    }
  }

  const completedOvers = Math.floor(legalBalls / ballsPerOver);
  const ballsInCurrentOver = legalBalls % ballsPerOver;

  const isAllOut = wickets >= maxWickets;
  const isOversCompleted = maxBalls !== null && legalBalls >= maxBalls;
  const isTargetAchieved = effectiveTarget !== null && totalRuns >= effectiveTarget;

  if (status === 'declared' || status === 'forfeited') {
    closePartnership('innings_end');
    needsNextBatter = false;
    needsNextBowler = false;
  } else if (isAllOut || isOversCompleted || isTargetAchieved) {
    status = 'completed';
    closePartnership('innings_end');
    needsNextBatter = false;
    needsNextBowler = false;
  } else if (activeEvents.length > 0 && status === 'not_started') {
    status = 'in_progress';
  }

  // Build overSummaries with cumulative runs & wickets
  let cumRuns = 0;
  let cumWickets = 0;
  const overSummaries: OverSummary[] = Array.from(overMap.values())
    .sort((a, b) => a.overNumber - b.overNumber)
    .map((ov) => {
      cumRuns += ov.runs;
      cumWickets += ov.wickets;
      const isCompleted = ov.legalBalls >= ballsPerOver;
      const isMaiden = isCompleted && ov.bowlersInOver.size === 1 && ov.bowlerRunsConceded === 0;
      return {
        overNumber: ov.overNumber,
        displayOver: ov.overNumber + 1,
        bowlerId: ov.bowlerId,
        bowlerName: playerNameMap.get(ov.bowlerId) ?? 'Bowler',
        runs: ov.runs,
        wickets: ov.wickets,
        legalBalls: ov.legalBalls,
        isCompleted,
        isMaiden,
        cumulativeRuns: cumRuns,
        cumulativeWickets: cumWickets,
        balls: ov.balls,
      };
    });

  const allDeliveryBadges = overSummaries.flatMap((o) => o.balls);
  const lastSixBalls = allDeliveryBadges.slice(-6);
  const activeOverObj = overSummaries.find((o) => o.overNumber === completedOvers);
  const currentOverBalls = isOverJustCompleted ? [] : activeOverObj?.balls ?? [];

  const battingCard = computeBattingCard({
    events: activeEvents,
    battingSquad,
    playerNameMap,
    strikerId,
    nonStrikerId,
  });

  const bowlingCard = computeBowlingCard({
    events: activeEvents,
    overSummaries,
    playerNameMap,
    ballsPerOver,
  });

  const powerplay = computePowerplayState({
    events: activeEvents,
    completedOvers,
    ballsInCurrentOver,
    rules,
    inningsType,
  });

  const remainingRuns = effectiveTarget !== null ? Math.max(0, effectiveTarget - totalRuns) : null;
  const remainingBalls = maxBalls !== null ? Math.max(0, maxBalls - legalBalls) : null;
  const currentRunRate = formatRunRate(totalRuns, legalBalls, ballsPerOver);
  const requiredRunRate =
    remainingRuns !== null && remainingBalls !== null && remainingBalls > 0
      ? Number(((remainingRuns * ballsPerOver) / remainingBalls).toFixed(2))
      : null;

  const availableNextBatters = battingSquad
    .filter((p) => p.isPlaying)
    .filter(
      (p) =>
        !outSet.has(p.playerId) &&
        p.playerId !== strikerId &&
        p.playerId !== nonStrikerId &&
        (!battedOrBattedBeforeSet.has(p.playerId) || retiredHurtSet.has(p.playerId))
    );

  const availableBowlers = getBowlerAvailability({
    bowlingSquad,
    overSummaries,
    bowlerLegalBallsMap,
    previousOverBowlerId,
    currentBowlerId,
    isMidOverChange: !isOverJustCompleted && currentBowlerId !== null,
    rules:
      inningsType === 'super_over'
        ? { ...rules, ballsPerOver: rules.superOverBallsPerInnings, maxOversPerBowler: 1 }
        : rules,
  });

  const allPartnerships = activePartnership ? [...partnerships, activePartnership] : partnerships;

  return {
    inningsId,
    inningsNumber,
    inningsType,
    superOverNumber,
    battingSide,
    bowlingSide,
    battingTeamId,
    bowlingTeamId,
    status,
    totalRuns,
    bowlingTeamPenaltyAwarded,
    wickets,
    legalBalls,
    completedOvers,
    ballsInCurrentOver,
    oversDisplay: formatOvers(legalBalls, ballsPerOver),
    maxOvers,
    maxBalls,
    maxWickets,
    ballsPerOver,
    target: effectiveTarget,
    remainingRuns,
    remainingBalls,
    currentRunRate,
    requiredRunRate,
    strikerId,
    nonStrikerId,
    currentBowlerId,
    previousOverBowlerId,
    needsOpeningSetup: !strikerId || !nonStrikerId || (!currentBowlerId && activeEvents.length === 0),
    needsNextBatter,
    needsNextBowler,
    isNextBallFreeHit,
    isOverJustCompleted,
    isAllOut,
    isOversCompleted,
    isTargetAchieved,
    extras,
    battingCard,
    bowlingCard,
    fallOfWickets,
    partnerships: allPartnerships,
    currentPartnership: activePartnership,
    overSummaries,
    lastSixBalls,
    currentOverBalls,
    powerplay,
    retiredHurtPlayerIds: Array.from(retiredHurtSet),
    outPlayerIds: Array.from(outSet),
    availableNextBatters,
    availableBowlers,
  };
}
