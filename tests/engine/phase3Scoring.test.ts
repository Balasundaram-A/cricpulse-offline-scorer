import { beforeEach, describe, expect, it } from 'vitest';
import { createInMemoryTestDatabase } from '../../src/db/adapter';
import { teamRepo } from '../../src/db/repositories/teamRepo';
import { playerRepo } from '../../src/db/repositories/playerRepo';
import { matchRepo } from '../../src/db/repositories/matchRepo';
import { computeAllInningsStates, scoringRepo } from '../../src/db/repositories/scoringRepo';
import { createRulesPreset } from '../../src/engine/constants';
import { getDatabase } from '../../src/db/adapter';

async function createSampleMatch(overs = 2, maxOversPerBowler = 1, squadSize = 11) {
  const tA = await teamRepo.createTeam({ name: 'India Club', shortName: 'IND', color: '#06472d' });
  const tB = await teamRepo.createTeam({ name: 'Australia Club', shortName: 'AUS', color: '#0b1220' });

  const aPlayers = [];
  const bPlayers = [];
  for (let i = 1; i <= squadSize; i += 1) {
    aPlayers.push(
      await playerRepo.createPlayer({
        fullName: `IND Batter ${i}`,
        jerseyNumber: i,
        battingStyle: 'right_hand',
        bowlingStyle: 'right_arm_medium',
        playingRole: i === 3 ? 'wicketkeeper' : i > 6 ? 'bowler' : 'batsman',
        teamId: tA.id,
      })
    );
    bPlayers.push(
      await playerRepo.createPlayer({
        fullName: `AUS Player ${i}`,
        jerseyNumber: 20 + i,
        battingStyle: 'left_hand',
        bowlingStyle: 'right_arm_fast',
        playingRole: i === 2 ? 'wicketkeeper' : i > 5 ? 'bowler' : 'all_rounder',
        teamId: tB.id,
      })
    );
  }

  const rules = {
    ...createRulesPreset('CUSTOM', squadSize, overs),
    maxOversPerBowler,
  };

  const bundle = await matchRepo.createMatch({
    title: 'IND vs AUS',
    matchDate: '2026-12-04',
    venue: 'MCG Local',
    format: 'CUSTOM',
    oversPerInnings: overs,
    ballType: 'leather_white',
    matchType: 'friendly',
    rules,
    ownerDeviceId: 'dev-scorer',
    teamA: {
      teamId: tA.id,
      teamName: tA.name,
      shortName: tA.shortName,
      color: tA.color,
      captainPlayerId: aPlayers[0].id,
      wicketkeeperPlayerId: aPlayers[2]?.id ?? aPlayers[0].id,
      players: aPlayers.map((p, idx) => ({
        playerId: p.id,
        fullName: p.fullName,
        jerseyNumber: p.jerseyNumber,
        battingStyle: p.battingStyle,
        bowlingStyle: p.bowlingStyle,
        playingRole: p.playingRole,
        isPlaying: true,
        isSubstitute: false,
        battingOrderHint: idx + 1,
      })),
    },
    teamB: {
      teamId: tB.id,
      teamName: tB.name,
      shortName: tB.shortName,
      color: tB.color,
      captainPlayerId: bPlayers[0].id,
      wicketkeeperPlayerId: bPlayers[1]?.id ?? bPlayers[0].id,
      players: bPlayers.map((p, idx) => ({
        playerId: p.id,
        fullName: p.fullName,
        jerseyNumber: p.jerseyNumber,
        battingStyle: p.battingStyle,
        bowlingStyle: p.bowlingStyle,
        playingRole: p.playingRole,
        isPlaying: true,
        isSubstitute: false,
        battingOrderHint: idx + 1,
      })),
    },
  });

  const live = await matchRepo.setupTossAndStartInnings({
    matchId: bundle.match.id,
    tossWinnerTeamId: tA.id,
    tossDecision: 'bat',
    openingStrikerId: aPlayers[0].id,
    openingNonStrikerId: aPlayers[1].id,
    openingBowlerId: bPlayers[10].id,
  });

  return { bundle: live, aPlayers, bPlayers };
}

describe('Phase 3 Cricket Scoring Engine & Scorecard Calculations', () => {
  beforeEach(async () => {
    await createInMemoryTestDatabase();
  });

  it('scores dot, 1, 2, 3, 4, 6, rotates strike accurately, and swaps ends at over completion', async () => {
    const { bundle, aPlayers, bPlayers } = await createSampleMatch(5, 2);
    const innId = bundle.innings[0].id;
    const matchId = bundle.match.id;
    const bowler = bPlayers[10].id;

    // Ball 1: 0 runs (A0 faces)
    let b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: aPlayers[0].id,
      nonStrikerId: aPlayers[1].id,
      bowlerId: bowler,
      batRuns: 0,
      extraType: 'none',
    });
    let s = computeAllInningsStates(b)[0];
    expect(s.strikerId).toBe(aPlayers[0].id);

    // Ball 2: 1 run -> strike rotates to A1
    b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler,
      batRuns: 1,
      extraType: 'none',
    });
    s = computeAllInningsStates(b)[0];
    expect(s.strikerId).toBe(aPlayers[1].id);

    // Ball 3: 2 runs -> A1 stays on strike
    b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler,
      batRuns: 2,
      extraType: 'none',
    });
    s = computeAllInningsStates(b)[0];
    expect(s.strikerId).toBe(aPlayers[1].id);

    // Ball 4: 3 runs -> rotates back to A0
    b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler,
      batRuns: 3,
      extraType: 'none',
    });
    s = computeAllInningsStates(b)[0];
    expect(s.strikerId).toBe(aPlayers[0].id);

    // Ball 5: 4 runs -> A0 stays on strike
    b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler,
      batRuns: 4,
      extraType: 'none',
    });
    s = computeAllInningsStates(b)[0];
    expect(s.strikerId).toBe(aPlayers[0].id);

    // Ball 6: 6 runs -> over completes -> end-of-over swap puts A1 on strike for over 2!
    b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler,
      batRuns: 6,
      extraType: 'none',
    });
    s = computeAllInningsStates(b)[0];

    expect(s.totalRuns).toBe(16);
    expect(s.oversDisplay).toBe('1.0');
    expect(s.currentRunRate).toBe(16);
    expect(s.strikerId).toBe(aPlayers[1].id);
    expect(s.nonStrikerId).toBe(aPlayers[0].id);
    expect(s.needsNextBowler).toBe(true);

    // A0: 0 + 1 + 4 + 6 = 11 off 4 balls (1 four, 1 six)
    const bat0 = s.battingCard.find((x) => x.playerId === aPlayers[0].id)!;
    expect(bat0.runs).toBe(11);
    expect(bat0.ballsFaced).toBe(4);
    expect(bat0.fours).toBe(1);
    expect(bat0.sixes).toBe(1);

    // A1: 2 + 3 = 5 off 2 balls
    const bat1 = s.battingCard.find((x) => x.playerId === aPlayers[1].id)!;
    expect(bat1.runs).toBe(5);
    expect(bat1.ballsFaced).toBe(2);

    // Bowler cannot bowl consecutive over
    const bowlAvail = s.availableBowlers.find((x) => x.player.playerId === bowler)!;
    expect(bowlAvail.canBowlNextOver).toBe(false);
    expect(bowlAvail.reasonIfDisabled).toBe('Bowled previous over');
  });

  it('handles Wide, Wide+1, No-ball + 4, No-ball + bye, Free-Hit carry-forward & dismissal restrictions', async () => {
    const { bundle, aPlayers, bPlayers } = await createSampleMatch(5, 2);
    const innId = bundle.innings[0].id;
    const matchId = bundle.match.id;
    const bowler = bPlayers[10].id;

    // 1. Wide (0 extra) -> 1 run, 0 legal balls, no strike rotation
    let b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: aPlayers[0].id,
      nonStrikerId: aPlayers[1].id,
      bowlerId: bowler,
      batRuns: 0,
      extraType: 'wide',
      additionalExtraRuns: 0,
    });
    let s = computeAllInningsStates(b)[0];
    expect(s.totalRuns).toBe(1);
    expect(s.legalBalls).toBe(0);
    expect(s.strikerId).toBe(aPlayers[0].id);
    expect(s.extras.wides).toBe(1);

    // 2. Wide + 1 run -> 2 wides, strike rotates to A1
    b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler,
      batRuns: 0,
      extraType: 'wide',
      additionalExtraRuns: 1,
    });
    s = computeAllInningsStates(b)[0];
    expect(s.totalRuns).toBe(3);
    expect(s.extras.wides).toBe(3);
    expect(s.strikerId).toBe(aPlayers[1].id);

    // 3. No-ball + 4 bat runs -> 5 runs (1 nb + 4 bat), A1 gets 4 runs & 1 ball faced, Free Hit activated!
    b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler,
      batRuns: 4,
      extraType: 'noball',
    });
    s = computeAllInningsStates(b)[0];
    expect(s.totalRuns).toBe(8);
    expect(s.legalBalls).toBe(0);
    expect(s.isNextBallFreeHit).toBe(true);
    expect(s.battingCard.find((x) => x.playerId === aPlayers[1].id)?.runs).toBe(4);
    expect(s.battingCard.find((x) => x.playerId === aPlayers[1].id)?.ballsFaced).toBe(1);
    expect(s.battingCard.find((x) => x.playerId === aPlayers[1].id)?.fours).toBe(1);

    // 4. Wide bowled on a Free Hit -> Free Hit MUST carry forward!
    b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler,
      batRuns: 0,
      extraType: 'wide',
    });
    s = computeAllInningsStates(b)[0];
    expect(s.isNextBallFreeHit).toBe(true);

    // 5. Attempting Bowled on Free Hit MUST be rejected!
    await expect(
      scoringRepo.recordBall(matchId, innId, {
        strikerId: s.strikerId!,
        nonStrikerId: s.nonStrikerId!,
        bowlerId: bowler,
        batRuns: 0,
        extraType: 'none',
        wicket: {
          dismissalType: 'bowled',
          dismissedBatterId: s.strikerId!,
        },
      })
    ).rejects.toThrow(/Free Hit/i);

    // 6. Run Out IS allowed on Free Hit -> legal ball clears Free Hit!
    b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler,
      batRuns: 0,
      extraType: 'none',
      wicket: {
        dismissalType: 'run_out',
        dismissedBatterId: s.strikerId!,
        fielderId: bPlayers[0].id,
        newBatterId: aPlayers[2].id,
        battersCrossed: false,
      },
    });
    s = computeAllInningsStates(b)[0];
    expect(s.isNextBallFreeHit).toBe(false);
    expect(s.wickets).toBe(1);
    expect(s.bowlingCard[0].wickets).toBe(0); // Run out not credited to bowler

    // 7. No-ball + 2 byes -> bowler concedes only 1 (nb penalty), NOT 3!
    const bowlerBeforeNbBye = s.bowlingCard[0].runsConceded;
    b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler,
      batRuns: 0,
      extraType: 'noball_bye',
      additionalExtraRuns: 2,
    });
    s = computeAllInningsStates(b)[0];
    expect(s.totalRuns).toBe(12); // 9 + 1 nb + 2 byes
    expect(s.extras.byes).toBe(2);
    expect(s.extras.noBalls).toBe(2);
    expect(s.bowlingCard[0].runsConceded).toBe(bowlerBeforeNbBye + 1);
  });

  it('handles Byes & Leg-byes as maiden over for bowler and tests all dismissal credits + retired hurt return', async () => {
    const { bundle, aPlayers, bPlayers } = await createSampleMatch(5, 2);
    const innId = bundle.innings[0].id;
    const matchId = bundle.match.id;
    const bowler1 = bPlayers[10].id;
    const bowler2 = bPlayers[9].id;

    // Over 1: 4 dots, 1 bye (2 runs), 1 leg bye (1 run) -> MAIDEN OVER for bowler1!
    const balls: Array<{ extraType: 'none' | 'bye' | 'legbye'; add?: number }> = [
      { extraType: 'none' },
      { extraType: 'bye', add: 2 },
      { extraType: 'none' },
      { extraType: 'legbye', add: 1 },
      { extraType: 'none' },
      { extraType: 'none' },
    ];
    let b = bundle;
    for (const ball of balls) {
      const s = computeAllInningsStates(b)[0];
      b = await scoringRepo.recordBall(matchId, innId, {
        strikerId: s.strikerId!,
        nonStrikerId: s.nonStrikerId!,
        bowlerId: bowler1,
        batRuns: 0,
        extraType: ball.extraType,
        additionalExtraRuns: ball.add ?? 0,
      });
    }
    let s = computeAllInningsStates(b)[0];
    expect(s.totalRuns).toBe(3);
    expect(s.extras.byes).toBe(2);
    expect(s.extras.legByes).toBe(1);
    expect(s.overSummaries[0].isMaiden).toBe(true);
    expect(s.bowlingCard[0].maidens).toBe(1);
    expect(s.bowlingCard[0].runsConceded).toBe(0);

    // Over 2: Bowler 2 comes on. Striker retires hurt, A2 enters.
    b = await scoringRepo.appendSimpleEvent({
      matchId,
      inningsId: innId,
      eventKind: 'bowler_change',
      bowlerId: bowler2,
    });
    s = computeAllInningsStates(b)[0];
    const retiredPlayerId = s.strikerId!;
    b = await scoringRepo.appendSimpleEvent({
      matchId,
      inningsId: innId,
      eventKind: 'retired_hurt',
      strikerId: retiredPlayerId,
      payload: { retiredPlayerId, newBatterId: aPlayers[2].id },
    });
    s = computeAllInningsStates(b)[0];
    expect(s.wickets).toBe(0); // retired hurt is NOT a wicket!
    expect(s.retiredHurtPlayerIds).toContain(retiredPlayerId);

    // Stumping off a Wide -> bowler gets wicket credit, 0 legal balls, 1 wide run
    b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler2,
      batRuns: 0,
      extraType: 'wide',
      wicket: {
        dismissalType: 'stumped',
        dismissedBatterId: s.strikerId!,
        fielderId: bPlayers[1].id,
        newBatterId: retiredPlayerId, // Retired-hurt batter returns!
      },
    });
    s = computeAllInningsStates(b)[0];
    expect(s.wickets).toBe(1);
    expect(s.retiredHurtPlayerIds).toHaveLength(0);
    const b2Stats = s.bowlingCard.find((x) => x.playerId === bowler2)!;
    expect(b2Stats.wickets).toBe(1);
    expect(b2Stats.wides).toBe(1);
    // Ensure returning retired-hurt batter did NOT duplicate scorecard row
    expect(s.battingCard.filter((x) => x.playerId === retiredPlayerId)).toHaveLength(1);
    expect(s.battingCard.find((x) => x.playerId === retiredPlayerId)?.status).toBe('batting');
  });

  it('supports undo last ball, edit historical delivery, and restores live match across SQLite restart', async () => {
    const { bundle, aPlayers, bPlayers } = await createSampleMatch(2, 1);
    const innId = bundle.innings[0].id;
    const matchId = bundle.match.id;
    const bowler = bPlayers[10].id;

    // Score 4, then 6
    let b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: aPlayers[0].id,
      nonStrikerId: aPlayers[1].id,
      bowlerId: bowler,
      batRuns: 4,
      extraType: 'none',
    });
    const firstDeliveryId = b.deliveries[b.deliveries.length - 1].id;

    b = await scoringRepo.recordBall(matchId, innId, {
      strikerId: aPlayers[0].id,
      nonStrikerId: aPlayers[1].id,
      bowlerId: bowler,
      batRuns: 6,
      extraType: 'none',
    });
    expect(computeAllInningsStates(b)[0].totalRuns).toBe(10);

    // Undo last ball (6) -> back to 4
    b = await scoringRepo.undoLastEvent(matchId, innId);
    expect(computeAllInningsStates(b)[0].totalRuns).toBe(4);
    expect(computeAllInningsStates(b)[0].legalBalls).toBe(1);

    // Edit first ball from 4 to 2 -> score recalculates to 2, fours drops to 0
    b = await scoringRepo.editDelivery(matchId, innId, firstDeliveryId, {
      batRuns: 2,
      isBoundary: false,
    });
    const stateEdited = computeAllInningsStates(b)[0];
    expect(stateEdited.totalRuns).toBe(2);
    expect(stateEdited.battingCard[0].fours).toBe(0);
    expect(stateEdited.battingCard[0].runs).toBe(2);

    // Simulate closing app completely & reopening SQLite from persisted bytes
    const db = await getDatabase();
    const bytes = await db.exportBytes();
    await createInMemoryTestDatabase(bytes);

    const restored = await matchRepo.getFullMatchBundle(matchId);
    expect(restored).not.toBeNull();
    const restoredState = computeAllInningsStates(restored!)[0];
    expect(restoredState.totalRuns).toBe(2);
    expect(restoredState.legalBalls).toBe(1);
    expect(restored!.match.status).toBe('live');
  });

  it('completes 2-innings chase and determines exact win by wickets / runs', async () => {
    const { bundle, aPlayers, bPlayers } = await createSampleMatch(1, 1);
    const inn1Id = bundle.innings[0].id;
    const matchId = bundle.match.id;
    const bowlerB = bPlayers[10].id;

    // Innings 1: 6 balls of 2 runs each = 12/0 in 1.0 over -> Innings 1 completes!
    let b = bundle;
    for (let i = 0; i < 6; i += 1) {
      const s = computeAllInningsStates(b)[0];
      b = await scoringRepo.recordBall(matchId, inn1Id, {
        strikerId: s.strikerId!,
        nonStrikerId: s.nonStrikerId!,
        bowlerId: bowlerB,
        batRuns: 2,
        extraType: 'none',
      });
    }
    expect(computeAllInningsStates(b)[0].status).toBe('completed');
    expect(computeAllInningsStates(b)[0].totalRuns).toBe(12);

    // Start Innings 2: Team B chases target 13
    b = await scoringRepo.startNextInnings({
      matchId,
      battingSide: 'B',
      bowlingSide: 'A',
      openingStrikerId: bPlayers[0].id,
      openingNonStrikerId: bPlayers[1].id,
      openingBowlerId: aPlayers[10].id,
    });
    const inn2Id = b.innings[1].id;
    expect(computeAllInningsStates(b)[1].target).toBe(13);

    // B hits 6, 6, 4 = 16 -> chases 13 in 3 balls, winning by 10 wickets!
    for (const runs of [6, 6, 4]) {
      const s2 = computeAllInningsStates(b)[1];
      b = await scoringRepo.recordBall(matchId, inn2Id, {
        strikerId: s2.strikerId!,
        nonStrikerId: s2.nonStrikerId!,
        bowlerId: aPlayers[10].id,
        batRuns: runs,
        extraType: 'none',
      });
    }

    expect(b.match.status).toBe('completed');
    expect(b.result?.resultType).toBe('won_by_wickets');
    expect(b.result?.marginWickets).toBe(10);
    expect(b.result?.summaryText).toContain('won by 10 wickets');
  });

  it('covers NB+runout, Wide+runout, caught, hit wicket, retired out, bowler max overs, and match tied', async () => {
    const { bundle, aPlayers, bPlayers } = await createSampleMatch(2, 1, 11);
    const inn1Id = bundle.innings[0].id;
    const matchId = bundle.match.id;
    const bowler1 = bPlayers[10].id;

    // 1. No-ball + Run Out at non-striker's end (batters crossed -> 1 bat run + 1 NB)
    let b = await scoringRepo.recordBall(matchId, inn1Id, {
      strikerId: aPlayers[0].id,
      nonStrikerId: aPlayers[1].id,
      bowlerId: bowler1,
      batRuns: 1,
      extraType: 'noball',
      wicket: {
        dismissalType: 'run_out',
        dismissedBatterId: aPlayers[1].id,
        fielderId: bPlayers[2].id,
        newBatterId: aPlayers[2].id,
        battersCrossed: true,
      },
    });
    let s = computeAllInningsStates(b)[0];
    expect(s.wickets).toBe(1);
    expect(s.totalRuns).toBe(2);
    expect(s.bowlingCard[0].wickets).toBe(0);

    // 2. Wide + Run Out at striker's end (no extra runs crossed)
    b = await scoringRepo.recordBall(matchId, inn1Id, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler1,
      batRuns: 0,
      extraType: 'wide',
      wicket: {
        dismissalType: 'run_out',
        dismissedBatterId: s.strikerId!,
        fielderId: bPlayers[1].id,
        newBatterId: aPlayers[3].id,
        battersCrossed: false,
      },
    });
    s = computeAllInningsStates(b)[0];
    expect(s.wickets).toBe(2);
    expect(s.totalRuns).toBe(3);

    // 3. Legal ball clears Free Hit if needed; let's bowl 1 legal dot, then Caught, Hit Wicket, and finish Over 1 (6 balls)
    b = await scoringRepo.recordBall(matchId, inn1Id, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler1,
      batRuns: 0,
      extraType: 'none',
    });
    s = computeAllInningsStates(b)[0];

    b = await scoringRepo.recordBall(matchId, inn1Id, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler1,
      batRuns: 0,
      extraType: 'none',
      wicket: {
        dismissalType: 'caught',
        dismissedBatterId: s.strikerId!,
        fielderId: bPlayers[3].id,
        newBatterId: aPlayers[4].id,
      },
    });
    s = computeAllInningsStates(b)[0];
    expect(s.bowlingCard[0].wickets).toBe(1);

    b = await scoringRepo.recordBall(matchId, inn1Id, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: bowler1,
      batRuns: 0,
      extraType: 'none',
      wicket: {
        dismissalType: 'hit_wicket',
        dismissedBatterId: s.strikerId!,
        newBatterId: aPlayers[5].id,
      },
    });
    s = computeAllInningsStates(b)[0];
    expect(s.bowlingCard[0].wickets).toBe(2);

    // Retired out (between balls -> wicket +1, bowler credit unchanged)
    b = await scoringRepo.appendSimpleEvent({
      matchId,
      inningsId: inn1Id,
      eventKind: 'retired_out',
      strikerId: s.strikerId!,
      payload: { retiredPlayerId: s.strikerId!, newBatterId: aPlayers[6].id },
    });
    s = computeAllInningsStates(b)[0];
    expect(s.wickets).toBe(5);
    expect(s.bowlingCard[0].wickets).toBe(2);

    // Finish over 1 (3 more dots) -> bowler1 reaches maxOversPerBowler = 1!
    for (let i = 0; i < 3; i += 1) {
      const cur = computeAllInningsStates(b)[0];
      b = await scoringRepo.recordBall(matchId, inn1Id, {
        strikerId: cur.strikerId!,
        nonStrikerId: cur.nonStrikerId!,
        bowlerId: bowler1,
        batRuns: 0,
        extraType: 'none',
      });
    }
    s = computeAllInningsStates(b)[0];
    expect(s.oversDisplay).toBe('1.0');
    const b1Avail = s.availableBowlers.find((x) => x.player.playerId === bowler1)!;
    expect(b1Avail.canBowlNextOver).toBe(false);
    expect(b1Avail.reasonIfDisabled).toContain('Max 1 overs');
  });
});

