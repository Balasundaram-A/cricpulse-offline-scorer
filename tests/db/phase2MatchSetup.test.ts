import { beforeEach, describe, expect, it } from 'vitest';
import { createInMemoryTestDatabase } from '../../src/db/adapter';
import { teamRepo } from '../../src/db/repositories/teamRepo';
import { playerRepo } from '../../src/db/repositories/playerRepo';
import { matchRepo } from '../../src/db/repositories/matchRepo';
import { createRulesPreset } from '../../src/engine/constants';

describe('Phase 2 Match Setup & Toss', () => {
  beforeEach(async () => {
    await createInMemoryTestDatabase();
  });

  it('supports custom 5-a-side squads, custom overs, toss & opening setup', async () => {
    const t1 = await teamRepo.createTeam({ name: 'Alpha Sixers', shortName: 'AL6', color: '#06472d' });
    const t2 = await teamRepo.createTeam({ name: 'Beta Blazers', shortName: 'BTZ', color: '#0b1220' });

    const aPlayers = [];
    const bPlayers = [];
    for (let i = 1; i <= 5; i += 1) {
      aPlayers.push(
        await playerRepo.createPlayer({
          fullName: `Alpha P${i}`,
          jerseyNumber: i,
          battingStyle: 'right_hand',
          bowlingStyle: 'right_arm_medium',
          playingRole: i === 1 ? 'wicketkeeper' : 'all_rounder',
          teamId: t1.id,
        })
      );
      bPlayers.push(
        await playerRepo.createPlayer({
          fullName: `Beta P${i}`,
          jerseyNumber: 10 + i,
          battingStyle: 'left_hand',
          bowlingStyle: 'left_arm_orthodox',
          playingRole: i === 1 ? 'wicketkeeper' : 'all_rounder',
          teamId: t2.id,
        })
      );
    }

    const rules = createRulesPreset('CUSTOM', 5, 6);
    expect(rules.oversPerInnings).toBe(6);
    expect(rules.maxWickets).toBe(4);

    const created = await matchRepo.createMatch({
      title: 'Box Cricket Final',
      matchDate: '2026-12-04',
      venue: 'Rooftop Arena',
      format: 'CUSTOM',
      oversPerInnings: 6,
      ballType: 'tennis_soft',
      matchType: 'tournament',
      rules,
      ownerDeviceId: 'dev-1',
      teamA: {
        teamId: t1.id,
        teamName: t1.name,
        shortName: t1.shortName,
        color: t1.color,
        captainPlayerId: aPlayers[0].id,
        wicketkeeperPlayerId: aPlayers[0].id,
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
        teamId: t2.id,
        teamName: t2.name,
        shortName: t2.shortName,
        color: t2.color,
        captainPlayerId: bPlayers[0].id,
        wicketkeeperPlayerId: bPlayers[0].id,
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

    expect(created.match.status).toBe('upcoming');
    expect(created.teams.find((t) => t.side === 'A')?.playingCount).toBe(5);

    const live = await matchRepo.setupTossAndStartInnings({
      matchId: created.match.id,
      tossWinnerTeamId: t2.id,
      tossDecision: 'bowl',
      openingStrikerId: aPlayers[0].id,
      openingNonStrikerId: aPlayers[1].id,
      openingBowlerId: bPlayers[2].id,
    });

    expect(live.match.status).toBe('live');
    expect(live.innings).toHaveLength(1);
    expect(live.innings[0].battingSide).toBe('A'); // B won toss & chose bowl -> A bats!
    expect(live.innings[0].bowlingSide).toBe('B');
    expect(live.deliveries).toHaveLength(1);
    expect(live.deliveries[0].strikerId).toBe(aPlayers[0].id);
    expect(live.deliveries[0].bowlerId).toBe(bPlayers[2].id);
  });
});

