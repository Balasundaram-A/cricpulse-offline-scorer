import { formatEconomy, formatOvers } from '../utils/formatters';
import { isNoBallExtra } from './freeHitManager';
import type { BowlerStats, InningsTimelineEvent, OverSummary } from './types';

interface MutableBowler {
  playerId: string;
  playerName: string;
  legalBalls: number;
  maidens: number;
  runsConceded: number;
  wickets: number;
  wides: number;
  wideDeliveries: number;
  noBalls: number;
  noBallRuns: number;
  dots: number;
  foursConceded: number;
  sixesConceded: number;
}

export function computeBowlingCard(params: {
  events: InningsTimelineEvent[];
  overSummaries: OverSummary[];
  playerNameMap: Map<string, string>;
  ballsPerOver: number;
}): BowlerStats[] {
  const { events, overSummaries, playerNameMap, ballsPerOver } = params;
  const map = new Map<string, MutableBowler>();

  const ensureBowler = (bowlerId: string): MutableBowler => {
    let existing = map.get(bowlerId);
    if (!existing) {
      existing = {
        playerId: bowlerId,
        playerName: playerNameMap.get(bowlerId) ?? 'Unknown Bowler',
        legalBalls: 0,
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        wides: 0,
        wideDeliveries: 0,
        noBalls: 0,
        noBallRuns: 0,
        dots: 0,
        foursConceded: 0,
        sixesConceded: 0,
      };
      map.set(bowlerId, existing);
    }
    return existing;
  };

  for (const ev of events) {
    if (ev.isVoided) continue;
    if (ev.eventKind !== 'delivery') continue;
    if (!ev.bowlerId) continue;

    const b = ensureBowler(ev.bowlerId);

    if (ev.isLegalDelivery) {
      b.legalBalls += 1;
    }

    if (ev.extraType === 'none') {
      b.runsConceded += ev.batRuns;
      if (ev.batRuns === 0 && !ev.wicket) b.dots += 1;
      if (ev.batRuns === 4 && ev.isBoundary) b.foursConceded += 1;
      if (ev.batRuns === 6 && ev.isBoundary) b.sixesConceded += 1;
    } else if (ev.extraType === 'wide') {
      b.wideDeliveries += 1;
      b.wides += ev.extraRuns;
      b.runsConceded += ev.extraRuns;
    } else if (ev.extraType === 'noball') {
      b.noBalls += 1;
      b.noBallRuns += ev.extraRuns;
      b.runsConceded += ev.batRuns + ev.extraRuns;
      if (ev.batRuns === 4 && ev.isBoundary) b.foursConceded += 1;
      if (ev.batRuns === 6 && ev.isBoundary) b.sixesConceded += 1;
    } else if (ev.extraType === 'noball_bye' || ev.extraType === 'noball_legbye') {
      // Bowler concedes only the no-ball penalty, not the byes/leg-byes
      const penaltyOnly = Math.min(ev.extraRuns, 1);
      // Extract exact nb penalty if > 1 via payload or estimate: actually for noball_bye/legbye, totalRuns - additional?
      // Better: store or derive nbPenalty from payloadJson if custom, else fallback
      let nbPenalty = penaltyOnly;
      if (ev.payloadJson) {
        try {
          const parsed = JSON.parse(ev.payloadJson) as { noBallPenalty?: number };
          if (typeof parsed.noBallPenalty === 'number') {
            nbPenalty = parsed.noBallPenalty;
          }
        } catch {
          // ignore
        }
      }
      b.noBalls += 1;
      b.noBallRuns += nbPenalty;
      b.runsConceded += nbPenalty;
    } else if (ev.extraType === 'bye' || ev.extraType === 'legbye') {
      // Bowler concedes 0 runs on byes and leg-byes!
      if (!ev.wicket) {
        b.dots += 1;
      }
    }

    if (ev.wicket && ev.wicket.isBowlerWicket) {
      b.wickets += 1;
    }
  }

  for (const ov of overSummaries) {
    if (ov.isMaiden && ov.bowlerId) {
      const b = map.get(ov.bowlerId);
      if (b) b.maidens += 1;
    }
  }

  return Array.from(map.values()).map((b) => ({
    ...b,
    oversDisplay: formatOvers(b.legalBalls, ballsPerOver),
    economy: formatEconomy(b.runsConceded, b.legalBalls, ballsPerOver),
  }));
}

export function isBowlerChargeableEvent(ev: InningsTimelineEvent): number {
  if (ev.extraType === 'none') return ev.batRuns;
  if (ev.extraType === 'wide') return ev.extraRuns;
  if (ev.extraType === 'noball') return ev.batRuns + ev.extraRuns;
  if (isNoBallExtra(ev.extraType)) {
    if (ev.payloadJson) {
      try {
        const parsed = JSON.parse(ev.payloadJson) as { noBallPenalty?: number };
        if (typeof parsed.noBallPenalty === 'number') return parsed.noBallPenalty;
      } catch {
        // ignore
      }
    }
    return 1;
  }
  return 0;
}

