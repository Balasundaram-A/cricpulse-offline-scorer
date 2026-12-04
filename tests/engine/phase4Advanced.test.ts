import { beforeEach, describe, expect, it } from 'vitest';
import { createInMemoryTestDatabase } from '../../src/db/adapter';
import { teamRepo } from '../../src/db/repositories/teamRepo';
import { playerRepo } from '../../src/db/repositories/playerRepo';
import { matchRepo } from '../../src/db/repositories/matchRepo';
import { computeAllInningsStates, scoringRepo } from '../../src/db/repositories/scoringRepo';
import { createRulesPreset } from '../../src/engine/constants';
import { calculateDlsTarget } from '../../src/engine/dlsCalculator';
import { lookupDlsResourcePercent } from '../../src/engine/dlsTable';
import { getNextSuperOverSetup } from '../../src/engine/superOverManager';
import { analyzeTestMatchLead, evaluateFollowOn } from '../../src/engine/testMatchManager';
import type { MatchFormat } from '../../src/engine/types';

async function setupMatch(format: MatchFormat, customOvers?: number) {
  const tA = await teamRepo.createTeam({ name: 'Titans', shortName: 'TIT', color: '#06472d' });
  const tB = await teamRepo.createTeam({ name: 'Rangers', shortName: 'RNG', color: '#0b1220' });
  const aPlayers = [];
  const bPlayers = [];
  for (let i = 1; i <= 11; i += 1) {
    aPlayers.push(
      await playerRepo.createPlayer({
        fullName: `Titans P${i}`,
        jerseyNumber: i,
        battingStyle: 'right_hand',
        bowlingStyle: 'right_arm_fast',
        playingRole: i > 6 ? 'bowler' : 'batsman',
        teamId: tA.id,
      })
    );
    bPlayers.push(
      await playerRepo.createPlayer({
        fullName: `Rangers P${i}`,
        jerseyNumber: 20 + i,
        battingStyle: 'left_hand',
        bowlingStyle: 'left_arm_orthodox',
        playingRole: i > 6 ? 'bowler' : 'all_rounder',
        teamId: tB.id,
      })
    );
  }
  const rules = createRulesPreset(format, 11, customOvers);
  const created = await matchRepo.createMatch({
    title: 'Advanced Rules Test',
    matchDate: '2026-12-04',
    venue: 'Lord Oval',
    format,
    oversPerInnings: rules.oversPerInnings,
    ballType: 'leather_white',
    matchType: 'tournament',
    rules,
    ownerDeviceId: 'dev-1',
    teamA: {
      teamId: tA.id,
      teamName: tA.name,
      shortName: tA.shortName,
      color: tA.color,
      captainPlayerId: aPlayers[0].id,
      wicketkeeperPlayerId: aPlayers[1].id,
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
      wicketkeeperPlayerId: bPlayers[1].id,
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
    matchId: created.match.id,
    tossWinnerTeamId: tA.id,
    tossDecision: 'bat',
    openingStrikerId: aPlayers[0].id,
    openingNonStrikerId: aPlayers[1].id,
    openingBowlerId: bPlayers[10].id,
  });

  return { bundle: live, aPlayers, bPlayers };
}

describe('Phase 4 Advanced Cricket: Powerplay, DLS, Super Over & Test Cricket', () => {
  beforeEach(async () => {
    await createInMemoryTestDatabase();
  });

  it('verifies D/L Standard Edition resource table anchors, multiple interruptions, and external override', () => {
    expect(lookupDlsResourcePercent(50, 0)).toBe(100);
    expect(lookupDlsResourcePercent(20, 0)).toBeCloseTo(56.6, 0);
    expect(lookupDlsResourcePercent(10, 0)).toBeCloseTo(32.1, 0);

    // 50-over match: Team 1 scores 280/6 in 50 overs (R1=100%).
    // Rain reduces Team 2 before chase to 25 overs -> R2 = Z(25, 0) < 100%
    const dls1 = calculateDlsTarget({
      team1Score: 280,
      team1InitialOvers: 50,
      team1RevisedOvers: 50,
      team1Interruptions: [],
      team2InitialOvers: 50,
      team2RevisedOvers: 25,
      team2Interruptions: [],
    });
    expect(dls1.method).toBe('dl_standard_table');
    expect(dls1.resourcesTeam1Percent).toBe(100);
    expect(dls1.resourcesTeam2Percent).toBeLessThan(70);
    expect(dls1.revisedTarget).toBe(dls1.parScore + 1);
    expect(dls1.revisedTarget).toBeLessThan(281);

    // Multiple interruptions in Team 2 (e.g. 50 -> 40 -> 30) strictly lowers resources vs 1st stop
    const dlsMulti = calculateDlsTarget({
      team1Score: 280,
      team1InitialOvers: 50,
      team1RevisedOvers: 50,
      team1Interruptions: [],
      team2InitialOvers: 50,
      team2RevisedOvers: 30,
      team2Interruptions: [
        { oversRemainingBefore: 40, oversRemainingAfter: 35, wicketsLostAtStop: 2 },
        { oversRemainingBefore: 25, oversRemainingAfter: 15, wicketsLostAtStop: 4 },
      ],
    });
    expect(dlsMulti.resourcesTeam2Percent).toBeLessThan(100);
    expect(dlsMulti.revisedTarget).toBeGreaterThan(0);

    // Official external override
    const dlsOverride = calculateDlsTarget({
      team1Score: 280,
      team1InitialOvers: 50,
      team1RevisedOvers: 30,
      team1Interruptions: [],
      team2InitialOvers: 50,
      team2RevisedOvers: 30,
      team2Interruptions: [],
      externalOfficialTarget: 215,
    });
    expect(dlsOverride.method).toBe('manual_external_override');
    expect(dlsOverride.revisedTarget).toBe(215);
    expect(dlsOverride.parScore).toBe(214);
  });

  it('applies rain interruption during live chase in SQLite and updates revised target & RRR', async () => {
    const { bundle, aPlayers, bPlayers } = await setupMatch('CUSTOM', 10);
    const matchId = bundle.match.id;
    const inn1Id = bundle.innings[0].id;

    // Score 10 overs of 1 run per ball = 60 runs in Innings 1
    let b = bundle;
    for (let ov = 0; ov < 10; ov += 1) {
      const bowlerId = ov % 2 === 0 ? bPlayers[10].id : bPlayers[9].id;
      if (ov > 0) {
        b = await scoringRepo.appendSimpleEvent({
          matchId,
          inningsId: inn1Id,
          eventKind: 'bowler_change',
          bowlerId,
        });
      }
      for (let ball = 0; ball < 6; ball += 1) {
        const s = computeAllInningsStates(b)[0];
        b = await scoringRepo.recordBall(matchId, inn1Id, {
          strikerId: s.strikerId!,
          nonStrikerId: s.nonStrikerId!,
          bowlerId,
          batRuns: 1,
          extraType: 'none',
        });
      }
    }

    const inn1State = computeAllInningsStates(b)[0];
    expect(inn1State.totalRuns).toBe(60);
    expect(inn1State.powerplay.periodsSummary[0].runs).toBeGreaterThan(0);

    // Start Innings 2 chasing 61
    b = await scoringRepo.startNextInnings({
      matchId,
      battingSide: 'B',
      bowlingSide: 'A',
      openingStrikerId: bPlayers[0].id,
      openingNonStrikerId: bPlayers[1].id,
      openingBowlerId: aPlayers[10].id,
    });
    const inn2Id = b.innings[1].id;
    expect(computeAllInningsStates(b)[1].target).toBe(61);

    // Rain reduces Innings 2 to 5 overs
    b = await scoringRepo.applyRainInterruption({
      matchId,
      inningsId: inn2Id,
      reason: 'Heavy rain delay',
      revisedOvers: 5,
    });

    const inn2Rev = computeAllInningsStates(b)[1];
    expect(inn2Rev.maxOvers).toBe(5);
    expect(inn2Rev.target).toBeLessThan(61);
    expect(inn2Rev.target).toBeGreaterThan(20);
    expect(inn2Rev.requiredRunRate).toBeGreaterThan(0);
    expect(b.interruptions).toHaveLength(1);
  });

  it('handles Tied Match -> Super Over #1 Tie -> Super Over #2 Win', async () => {
    const { bundle, aPlayers, bPlayers } = await setupMatch('CUSTOM', 1);
    const matchId = bundle.match.id;
    const inn1Id = bundle.innings[0].id;

    // Innings 1: 1 over, score 12 (2 per ball)
    let b = bundle;
    for (let i = 0; i < 6; i += 1) {
      const s = computeAllInningsStates(b)[0];
      b = await scoringRepo.recordBall(matchId, inn1Id, {
        strikerId: s.strikerId!,
        nonStrikerId: s.nonStrikerId!,
        bowlerId: bPlayers[10].id,
        batRuns: 2,
        extraType: 'none',
      });
    }

    // Innings 2: 1 over, score 12 (tied!)
    b = await scoringRepo.startNextInnings({
      matchId,
      battingSide: 'B',
      bowlingSide: 'A',
      openingStrikerId: bPlayers[0].id,
      openingNonStrikerId: bPlayers[1].id,
      openingBowlerId: aPlayers[10].id,
    });
    const inn2Id = b.innings[1].id;
    for (let i = 0; i < 6; i += 1) {
      const s = computeAllInningsStates(b)[1];
      b = await scoringRepo.recordBall(matchId, inn2Id, {
        strikerId: s.strikerId!,
        nonStrikerId: s.nonStrikerId!,
        bowlerId: aPlayers[10].id,
        batRuns: 2,
        extraType: 'none',
      });
    }

    const suggestion1 = getNextSuperOverSetup({
      inningsStates: computeAllInningsStates(b),
      superOverBallsPerInnings: 6,
      superOverMaxWickets: 2,
    });
    expect(suggestion1?.superOverNumber).toBe(1);
    expect(suggestion1?.firstBattingSide).toBe('B'); // ICC rule: chasing team bats first in SO#1

    // Super Over #1 - Team B scores 6 (1 per ball)
    b = await scoringRepo.startNextInnings({
      matchId,
      battingSide: 'B',
      bowlingSide: 'A',
      openingStrikerId: bPlayers[0].id,
      openingNonStrikerId: bPlayers[1].id,
      openingBowlerId: aPlayers[10].id,
      inningsType: 'super_over',
      superOverNumber: 1,
    });
    const so1aId = b.innings[2].id;
    for (let i = 0; i < 6; i += 1) {
      const s = computeAllInningsStates(b)[2];
      b = await scoringRepo.recordBall(matchId, so1aId, {
        strikerId: s.strikerId!,
        nonStrikerId: s.nonStrikerId!,
        bowlerId: aPlayers[10].id,
        batRuns: 1,
        extraType: 'none',
      });
    }

    // Super Over #1 - Team A also scores 6 -> SO#1 tied!
    b = await scoringRepo.startNextInnings({
      matchId,
      battingSide: 'A',
      bowlingSide: 'B',
      openingStrikerId: aPlayers[0].id,
      openingNonStrikerId: aPlayers[1].id,
      openingBowlerId: bPlayers[10].id,
      inningsType: 'super_over',
      superOverNumber: 1,
    });
    const so1bId = b.innings[3].id;
    for (let i = 0; i < 6; i += 1) {
      const s = computeAllInningsStates(b)[3];
      b = await scoringRepo.recordBall(matchId, so1bId, {
        strikerId: s.strikerId!,
        nonStrikerId: s.nonStrikerId!,
        bowlerId: bPlayers[10].id,
        batRuns: 1,
        extraType: 'none',
      });
    }

    // Super Over #2 required!
    const suggestion2 = getNextSuperOverSetup({
      inningsStates: computeAllInningsStates(b),
      superOverBallsPerInnings: 6,
      superOverMaxWickets: 2,
    });
    expect(suggestion2?.superOverNumber).toBe(2);
    expect(suggestion2?.firstBattingSide).toBe('A');

    b = await scoringRepo.startNextInnings({
      matchId,
      battingSide: 'A',
      bowlingSide: 'B',
      openingStrikerId: aPlayers[0].id,
      openingNonStrikerId: aPlayers[1].id,
      openingBowlerId: bPlayers[10].id,
      inningsType: 'super_over',
      superOverNumber: 2,
    });
    const so2aId = b.innings[4].id;
    for (let i = 0; i < 6; i += 1) {
      const s = computeAllInningsStates(b)[4];
      b = await scoringRepo.recordBall(matchId, so2aId, {
        strikerId: s.strikerId!,
        nonStrikerId: s.nonStrikerId!,
        bowlerId: bPlayers[10].id,
        batRuns: 1,
        extraType: 'none',
      });
    }

    b = await scoringRepo.startNextInnings({
      matchId,
      battingSide: 'B',
      bowlingSide: 'A',
      openingStrikerId: bPlayers[0].id,
      openingNonStrikerId: bPlayers[1].id,
      openingBowlerId: aPlayers[10].id,
      inningsType: 'super_over',
      superOverNumber: 2,
    });
    const so2bId = b.innings[5].id;
    // Team B hits 6 + 4 = 10 to win Super Over #2 by 2 wickets!
    for (const r of [6, 4]) {
      const s = computeAllInningsStates(b)[5];
      b = await scoringRepo.recordBall(matchId, so2bId, {
        strikerId: s.strikerId!,
        nonStrikerId: s.nonStrikerId!,
        bowlerId: aPlayers[10].id,
        batRuns: r,
        extraType: 'none',
      });
    }

    expect(b.match.status).toBe('completed');
    expect(b.result?.resultType).toBe('super_over_win');
    expect(b.result?.summaryText).toContain('Super Over #2');
  });

  it('handles Test match Declaration, Follow-on enforcement, Lead tracking, and Innings & Runs victory', async () => {
    const { bundle, aPlayers, bPlayers } = await setupMatch('TEST');
    const matchId = bundle.match.id;
    const inn1Id = bundle.innings[0].id;

    // Team A scores 240 in 40 deliveries (6s) and declares!
    let b = bundle;
    for (let i = 0; i < 40; i += 1) {
      const s = computeAllInningsStates(b)[0];
      if (s.needsNextBowler) {
        const bowl = Math.floor(i / 6) % 2 === 0 ? bPlayers[10].id : bPlayers[9].id;
        b = await scoringRepo.appendSimpleEvent({
          matchId,
          inningsId: inn1Id,
          eventKind: 'bowler_change',
          bowlerId: bowl,
        });
      }
      const s2 = computeAllInningsStates(b)[0];
      b = await scoringRepo.recordBall(matchId, inn1Id, {
        strikerId: s2.strikerId!,
        nonStrikerId: s2.nonStrikerId!,
        bowlerId: s2.currentBowlerId!,
        batRuns: 6,
        extraType: 'none',
      });
    }

    b = await scoringRepo.appendSimpleEvent({
      matchId,
      inningsId: inn1Id,
      eventKind: 'declaration',
      notes: 'Declared at 240',
    });
    expect(computeAllInningsStates(b)[0].status).toBe('declared');
    expect(computeAllInningsStates(b)[0].totalRuns).toBe(240);

    // Team B bats Innings 2: scores 12 and forfeits/declares -> trails by 228 (>= 200 follow-on margin!)
    b = await scoringRepo.startNextInnings({
      matchId,
      battingSide: 'B',
      bowlingSide: 'A',
      openingStrikerId: bPlayers[0].id,
      openingNonStrikerId: bPlayers[1].id,
      openingBowlerId: aPlayers[10].id,
    });
    const inn2Id = b.innings[1].id;
    for (let i = 0; i < 2; i += 1) {
      const s = computeAllInningsStates(b)[1];
      b = await scoringRepo.recordBall(matchId, inn2Id, {
        strikerId: s.strikerId!,
        nonStrikerId: s.nonStrikerId!,
        bowlerId: s.currentBowlerId!,
        batRuns: 6,
        extraType: 'none',
      });
    }
    b = await scoringRepo.appendSimpleEvent({
      matchId,
      inningsId: inn2Id,
      eventKind: 'declaration',
    });

    const leadCheck = analyzeTestMatchLead({
      inningsStates: computeAllInningsStates(b),
      teamAName: 'TIT',
      teamBName: 'RNG',
    });
    expect(leadCheck.leadRuns).toBe(228);

    const followOn = evaluateFollowOn({
      inningsStates: computeAllInningsStates(b),
      rules: b.match.rules,
    });
    expect(followOn.canEnforceFollowOn).toBe(true);

    // Enforce Follow-On -> Team B bats Innings 3 immediately, scores 10, gets bowled/declares -> loses by an innings and 218 runs!
    b = await scoringRepo.startNextInnings({
      matchId,
      battingSide: 'B',
      bowlingSide: 'A',
      openingStrikerId: bPlayers[0].id,
      openingNonStrikerId: bPlayers[1].id,
      openingBowlerId: aPlayers[10].id,
      isFollowOn: true,
    });
    const inn3Id = b.innings[2].id;
    const s3 = computeAllInningsStates(b)[2];
    b = await scoringRepo.recordBall(matchId, inn3Id, {
      strikerId: s3.strikerId!,
      nonStrikerId: s3.nonStrikerId!,
      bowlerId: s3.currentBowlerId!,
      batRuns: 4,
      extraType: 'none',
    });
    b = await scoringRepo.appendSimpleEvent({
      matchId,
      inningsId: inn3Id,
      eventKind: 'forfeiture',
    });

    expect(b.match.status).toBe('completed');
    expect(b.result?.resultType).toBe('won_by_innings_and_runs');
    expect(b.result?.marginRuns).toBe(224);
    expect(b.result?.summaryText).toContain('won by an innings and 224 runs');
  });
});

