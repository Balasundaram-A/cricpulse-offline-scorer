import { beforeEach, describe, expect, it } from 'vitest';
import { createInMemoryTestDatabase } from '../../src/db/adapter';
import { teamRepo } from '../../src/db/repositories/teamRepo';
import { playerRepo } from '../../src/db/repositories/playerRepo';
import { seedSampleTeamsIfEmpty } from '../../src/db/seedData';
import { settingsRepo } from '../../src/db/repositories/settingsRepo';

describe('Phase 1 Foundation: SQLite, Teams & Players', () => {
  beforeEach(async () => {
    await createInMemoryTestDatabase();
  });

  it('seeds sample teams once and persists across SQLite byte export/reopen', async () => {
    const seededFirst = await seedSampleTeamsIfEmpty();
    expect(seededFirst).toBe(true);
    const seededSecond = await seedSampleTeamsIfEmpty();
    expect(seededSecond).toBe(false);

    const db = await createInMemoryTestDatabase(
      await (await import('../../src/db/adapter')).getDatabase().then((d) => d.exportBytes())
    );
    expect(db.driverName).toBe('memory-sqljs');

    const teams = await teamRepo.listTeamsWithRoster();
    expect(teams).toHaveLength(2);
    expect(teams[0].players).toHaveLength(11);
    expect(teams[1].players).toHaveLength(11);
  });

  it('creates teams, adds players, transfers between teams, and exports/imports squads', async () => {
    const teamA = await teamRepo.createTeam({
      name: 'Thunderbolts',
      shortName: 'thb',
      color: '#06472d',
      homeGround: 'Green Park',
    });
    const teamB = await teamRepo.createTeam({
      name: 'Nighthawks',
      shortName: 'nhk',
      color: '#0b1220',
    });

    expect(teamA.shortName).toBe('THB');

    const p1 = await playerRepo.createPlayer({
      fullName: 'Virat Tester',
      jerseyNumber: 18,
      battingStyle: 'right_hand',
      bowlingStyle: 'right_arm_medium',
      playingRole: 'batsman',
      teamId: teamA.id,
    });
    const p2 = await playerRepo.createPlayer({
      fullName: 'Jasprit Tester',
      jerseyNumber: 93,
      battingStyle: 'right_hand',
      bowlingStyle: 'right_arm_fast',
      playingRole: 'bowler',
      teamId: teamA.id,
    });

    await teamRepo.setPlayerDefaultXi(teamA.id, p2.id, false);
    let rosterA = await teamRepo.getTeamWithRoster(teamA.id);
    expect(rosterA?.players.find((p) => p.id === p2.id)?.isPlayingXiDefault).toBe(false);

    // Transfer p1 from teamA to teamB
    await teamRepo.transferPlayer(p1.id, teamA.id, teamB.id, false);
    rosterA = await teamRepo.getTeamWithRoster(teamA.id);
    const rosterB = await teamRepo.getTeamWithRoster(teamB.id);
    expect(rosterA?.players.map((p) => p.id)).toEqual([p2.id]);
    expect(rosterB?.players.map((p) => p.id)).toEqual([p1.id]);

    // Export squad JSON and import into a new team
    const exported = await teamRepo.exportSquadJson(teamB.id);
    const imported = await teamRepo.importSquadJson(JSON.stringify(exported));
    const importedTeam = await teamRepo.getTeamWithRoster(imported.teamId);
    expect(imported.importedPlayers).toBe(1);
    expect(importedTeam?.players[0].fullName).toBe('Virat Tester');

    // Settings persistence
    await settingsRepo.set('theme', 'dark');
    const settings = await settingsRepo.getAll();
    expect(settings.theme).toBe('dark');
    expect(settings.deviceId.length).toBeGreaterThan(10);
  });
});

