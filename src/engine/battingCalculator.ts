import { formatStrikeRate } from '../utils/formatters';
import { isNoBallExtra } from './freeHitManager';
import { formatDismissalText } from './wicketManager';
import type { BatterStats, InningsTimelineEvent, MatchPlayerSnapshot } from './types';

interface MutableBatter {
  playerId: string;
  playerName: string;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  status: 'batting' | 'out' | 'retired_hurt' | 'dnb';
  dismissalText: string;
  dismissalType?: BatterStats['dismissalType'];
  bowlerId?: string | null;
  fielderId?: string | null;
  battingPosition: number;
}

export function computeBattingCard(params: {
  events: InningsTimelineEvent[];
  battingSquad: MatchPlayerSnapshot[];
  playerNameMap: Map<string, string>;
  strikerId: string | null;
  nonStrikerId: string | null;
}): BatterStats[] {
  const { events, battingSquad, playerNameMap, strikerId, nonStrikerId } = params;
  const map = new Map<string, MutableBatter>();
  let orderCounter = 0;

  const ensureBatter = (playerId: string | null | undefined) => {
    if (!playerId) return null;
    let existing = map.get(playerId);
    if (!existing) {
      orderCounter += 1;
      existing = {
        playerId,
        playerName: playerNameMap.get(playerId) ?? 'Unknown Batter',
        runs: 0,
        ballsFaced: 0,
        fours: 0,
        sixes: 0,
        status: 'batting',
        dismissalText: 'not out',
        battingPosition: orderCounter,
      };
      map.set(playerId, existing);
    }
    return existing;
  };

  for (const ev of events) {
    if (ev.isVoided) continue;

    if (ev.eventKind === 'bowler_change' && ev.sequenceNo === 1) {
      ensureBatter(ev.strikerId);
      ensureBatter(ev.nonStrikerId);
      continue;
    }

    if (ev.eventKind === 'retired_hurt') {
      const parsed = ev.payloadJson ? JSON.parse(ev.payloadJson) as { retiredPlayerId?: string; newBatterId?: string } : {};
      const retiredId = parsed.retiredPlayerId || ev.strikerId;
      const b = ensureBatter(retiredId);
      if (b) {
        b.status = 'retired_hurt';
        b.dismissalText = 'retired hurt';
      }
      if (parsed.newBatterId) {
        const nb = ensureBatter(parsed.newBatterId);
        if (nb) {
          nb.status = 'batting';
          nb.dismissalText = 'not out';
        }
      }
      continue;
    }

    if (ev.eventKind === 'retired_out') {
      const parsed = ev.payloadJson ? JSON.parse(ev.payloadJson) as { retiredPlayerId?: string; newBatterId?: string } : {};
      const retiredId = parsed.retiredPlayerId || ev.strikerId;
      const b = ensureBatter(retiredId);
      if (b) {
        b.status = 'out';
        b.dismissalType = 'retired_out';
        b.dismissalText = 'retired out';
      }
      if (parsed.newBatterId) {
        const nb = ensureBatter(parsed.newBatterId);
        if (nb) {
          nb.status = 'batting';
          nb.dismissalText = 'not out';
        }
      }
      continue;
    }

    if (ev.eventKind === 'delivery') {
      const striker = ensureBatter(ev.strikerId);
      ensureBatter(ev.nonStrikerId);

      if (striker) {
        const countsBallFaced = ev.extraType !== 'wide' && ev.extraType !== 'penalty';
        if (countsBallFaced) {
          striker.ballsFaced += 1;
        }
        if (ev.extraType === 'none' || isNoBallExtra(ev.extraType)) {
          striker.runs += ev.batRuns;
          if (ev.batRuns === 4 && ev.isBoundary) striker.fours += 1;
          if (ev.batRuns === 6 && ev.isBoundary) striker.sixes += 1;
        }
      }

      if (ev.wicket) {
        const dismissed = ensureBatter(ev.wicket.dismissedBatterId);
        if (dismissed) {
          dismissed.status = 'out';
          dismissed.dismissalType = ev.wicket.dismissalType;
          dismissed.bowlerId = ev.wicket.isBowlerWicket ? ev.bowlerId : null;
          dismissed.fielderId = ev.wicket.fielderId ?? null;
          dismissed.dismissalText = formatDismissalText({
            dismissalType: ev.wicket.dismissalType,
            bowlerName: playerNameMap.get(ev.bowlerId),
            fielderName: ev.wicket.fielderId ? playerNameMap.get(ev.wicket.fielderId) : null,
          });
        }
        if (ev.wicket.newBatterId) {
          const nb = ensureBatter(ev.wicket.newBatterId);
          if (nb) {
            nb.status = 'batting';
            nb.dismissalText = 'not out';
          }
        }
      }
    }
  }

  // Ensure current crease batters appear even if returning from retired_hurt
  if (strikerId) {
    const s = ensureBatter(strikerId);
    if (s && s.status === 'retired_hurt') {
      s.status = 'batting';
      s.dismissalText = 'not out';
    }
  }
  if (nonStrikerId) {
    const ns = ensureBatter(nonStrikerId);
    if (ns && ns.status === 'retired_hurt') {
      ns.status = 'batting';
      ns.dismissalText = 'not out';
    }
  }

  // Add DNB players from playing XI in hint order
  const sortedPlaying = battingSquad
    .filter((p) => p.isPlaying)
    .slice()
    .sort((a, b) => (a.battingOrderHint ?? 999) - (b.battingOrderHint ?? 999));

  for (const p of sortedPlaying) {
    if (!map.has(p.playerId)) {
      orderCounter += 1;
      map.set(p.playerId, {
        playerId: p.playerId,
        playerName: p.fullName,
        runs: 0,
        ballsFaced: 0,
        fours: 0,
        sixes: 0,
        status: 'dnb',
        dismissalText: 'did not bat',
        battingPosition: orderCounter,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => a.battingPosition - b.battingPosition)
    .map((b) => ({
      ...b,
      strikeRate: formatStrikeRate(b.runs, b.ballsFaced),
      isStriker: b.playerId === strikerId && b.status === 'batting',
      isNonStriker: b.playerId === nonStrikerId && b.status === 'batting',
    }));
}

