import { beforeEach, describe, expect, it } from 'vitest';
import { createInMemoryTestDatabase } from '../../src/db/adapter';
import { teamRepo } from '../../src/db/repositories/teamRepo';
import { playerRepo } from '../../src/db/repositories/playerRepo';
import { matchRepo } from '../../src/db/repositories/matchRepo';
import { computeAllInningsStates, scoringRepo } from '../../src/db/repositories/scoringRepo';
import { createRulesPreset } from '../../src/engine/constants';
import { calculatePlayerCareerStats, calculateTeamStats } from '../../src/engine/statisticsCalculator';
import { backupManager } from '../../src/db/backupManager';

describe('Phase 6 Statistics & Full Application Backup/Restore', () => {
  beforeEach(async () => {
    await createInMemoryTestDatabase();
  });

  it('computes player career stats, team stats (excluding Super Overs), and restores full JSON backup cleanly', async () => {
    const tA = await teamRepo.createTeam({ name: 'Emerald Lions', shortName: 'EML', color: '#06472d' });
    const tB = await teamRepo.createTeam({ name: 'Navy Sharks', shortName: 'NVS', color: '#0b1220' });
    const aPlayers = [];
    const bPlayers = [];
    for (let i = 1; i <= 4; i += 1) {
      aPlayers.push(
        await playerRepo.createPlayer({
          fullName: `Lion ${i}`,
          jerseyNumber: i,
          battingStyle: 'right_hand',
          bowlingStyle: 'right_arm_fast',
          playingRole: 'all_rounder',
          teamId: tA.id,
        })
      );
      bPlayers.push(
        await playerRepo.createPlayer({
          fullName: `Shark ${i}`,
          jerseyNumber: 10 + i,
          battingStyle: 'left_hand',
          bowlingStyle: 'left_arm_orthodox',
          playingRole: 'all_rounder',
          teamId: tB.id,
        })
      );
    }

    const created = await matchRepo.createMatch({
      title: 'Cup Final',
      tournamentName: 'Coastal Shield',
      matchDate: '2026-12-04',
      venue: 'Harbour Oval',
      format: 'CUSTOM',
      oversPerInnings: 1,
      ballType: 'leather_white',
      matchType: 'tournament',
      rules: createRulesPreset('CUSTOM', 4, 1),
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

    let b = await matchRepo.setupTossAndStartInnings({
      matchId: created.match.id,
      tossWinnerTeamId: tA.id,
      tossDecision: 'bat',
      openingStrikerId: aPlayers[0].id,
      openingNonStrikerId: aPlayers[1].id,
      openingBowlerId: bPlayers[3].id,
    });
    const inn1Id = b.innings[0].id;

    // 1 over of 4s + 6s = 30 runs? Let's score 5x6 + 1xW = 30/1!
    for (let i = 0; i < 5; i += 1) {
      const s = computeAllInningsStates(b)[0];
      b = await scoringRepo.recordBall(b.match.id, inn1Id, {
        strikerId: s.strikerId!,
        nonStrikerId: s.nonStrikerId!,
        bowlerId: s.currentBowlerId!,
        batRuns: 6,
        extraType: 'none',
      });
    }
    const sPreWkt = computeAllInningsStates(b)[0];
    b = await scoringRepo.recordBall(b.match.id, inn1Id, {
      strikerId: sPreWkt.strikerId!,
      nonStrikerId: sPreWkt.nonStrikerId!,
      bowlerId: sPreWkt.currentBowlerId!,
      batRuns: 0,
      extraType: 'none',
      wicket: {
        dismissalType: 'bowled',
        dismissedBatterId: sPreWkt.strikerId!,
        newBatterId: aPlayers[2].id,
      },
    });

    // Innings 2: Team B scores 12/0 in 1 over -> Team A wins by 18 runs
    b = await scoringRepo.startNextInnings({
      matchId: b.match.id,
      battingSide: 'B',
      bowlingSide: 'A',
      openingStrikerId: bPlayers[0].id,
      openingNonStrikerId: bPlayers[1].id,
      openingBowlerId: aPlayers[3].id,
    });
    const inn2Id = b.innings[1].id;
    for (let i = 0; i < 6; i += 1) {
      const s2 = computeAllInningsStates(b)[1];
      b = await scoringRepo.recordBall(b.match.id, inn2Id, {
        strikerId: s2.strikerId!,
        nonStrikerId: s2.nonStrikerId!,
        bowlerId: s2.currentBowlerId!,
        batRuns: 2,
        extraType: 'none',
      });
    }

    const allMatches = await matchRepo.listFullMatches();
    const p0Stats = calculatePlayerCareerStats(aPlayers[0].id, allMatches);
    expect(p0Stats.matchesPlayed).toBe(1);
    expect(p0Stats.runs).toBe(30);
    expect(p0Stats.sixes).toBe(5);
    expect(p0Stats.bestBowling).toBe('-');

    const bowlerBStats = calculatePlayerCareerStats(bPlayers[3].id, allMatches);
    expect(bowlerBStats.wickets).toBe(1);
    expect(bowlerBStats.bestBowling).toBe('1/30');

    const teamAStats = calculateTeamStats(tA.id, allMatches);
    expect(teamAStats.wins).toBe(1);
    expect(teamAStats.winPercentage).toBe(100);
    expect(teamAStats.highestScore).toBe('30/1');
    expect(teamAStats.tournamentPerformance[0].tournament).toBe('Coastal Shield');

    // Export full backup JSON -> wipe DB -> validate & restore -> verify all restored
    const backup = await backupManager.exportFullBackupJson();
    const backupRaw = JSON.stringify(backup);

    await createInMemoryTestDatabase();
    expect((await matchRepo.listFullMatches()).length).toBe(0);

    const restored = await backupManager.restoreFullBackupJson(backupRaw);
    expect(restored.restoredMatches).toBe(1);
    expect(restored.restoredTeams).toBe(2);

    const restoredMatches = await matchRepo.listFullMatches();
    expect(restoredMatches).toHaveLength(1);
    expect(restoredMatches[0].result?.summaryText).toContain('won by 18 runs');
  });
});

