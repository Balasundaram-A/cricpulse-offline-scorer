import { getDatabase } from './adapter';
import { playerRepo } from './repositories/playerRepo';
import { teamRepo } from './repositories/teamRepo';
import type { BattingStyle, BowlingStyle, PlayingRole } from '../engine/types';

interface StarterPlayerSpec {
  fullName: string;
  jerseyNumber: number;
  battingStyle: BattingStyle;
  bowlingStyle: BowlingStyle;
  playingRole: PlayingRole;
}

const STARTER_TEAMS: Array<{
  name: string;
  shortName: string;
  color: string;
  homeGround: string;
  description: string;
  players: StarterPlayerSpec[];
}> = [
  {
    name: 'Emerald Strikers',
    shortName: 'EMS',
    color: '#06472d',
    homeGround: 'Central Turf Oval',
    description: 'Aggressive T20 club outfit built around powerplay hitting and death bowling.',
    players: [
      { fullName: 'Aarav Kulkarni', jerseyNumber: 18, battingStyle: 'right_hand', bowlingStyle: 'right_arm_medium', playingRole: 'batsman' },
      { fullName: 'Zayan Qureshi', jerseyNumber: 45, battingStyle: 'left_hand', bowlingStyle: 'right_arm_off_spin', playingRole: 'batsman' },
      { fullName: 'Rohan Deshmukh', jerseyNumber: 7, battingStyle: 'right_hand', bowlingStyle: 'right_arm_medium', playingRole: 'wicketkeeper' },
      { fullName: 'Kabir Malhotra', jerseyNumber: 33, battingStyle: 'right_hand', bowlingStyle: 'right_arm_fast', playingRole: 'all_rounder' },
      { fullName: 'Vikramjit Gill', jerseyNumber: 12, battingStyle: 'left_hand', bowlingStyle: 'left_arm_orthodox', playingRole: 'all_rounder' },
      { fullName: 'Devansh Nair', jerseyNumber: 24, battingStyle: 'right_hand', bowlingStyle: 'right_arm_off_spin', playingRole: 'batsman' },
      { fullName: 'Siddharth Rao', jerseyNumber: 99, battingStyle: 'right_hand', bowlingStyle: 'right_arm_fast', playingRole: 'bowler' },
      { fullName: 'Tahir Hussain', jerseyNumber: 19, battingStyle: 'left_hand', bowlingStyle: 'left_arm_fast', playingRole: 'bowler' },
      { fullName: 'Pranav Joshi', jerseyNumber: 8, battingStyle: 'right_hand', bowlingStyle: 'right_arm_leg_spin', playingRole: 'bowler' },
      { fullName: 'Nikhil Menon', jerseyNumber: 63, battingStyle: 'right_hand', bowlingStyle: 'right_arm_medium', playingRole: 'bowler' },
      { fullName: 'Harshvardhan Roy', jerseyNumber: 11, battingStyle: 'left_hand', bowlingStyle: 'left_arm_medium', playingRole: 'all_rounder' },
    ],
  },
  {
    name: 'Royal Mariners',
    shortName: 'ROM',
    color: '#0b1220',
    homeGround: 'Harbour Bay Ground',
    description: 'Disciplined coastal side featuring strong left-arm pace and wrist spin.',
    players: [
      { fullName: 'Arjun Shetty', jerseyNumber: 1, battingStyle: 'right_hand', bowlingStyle: 'right_arm_off_spin', playingRole: 'batsman' },
      { fullName: 'Ishan Verma', jerseyNumber: 77, battingStyle: 'left_hand', bowlingStyle: 'right_arm_medium', playingRole: 'wicketkeeper' },
      { fullName: 'Karanveer Singh', jerseyNumber: 10, battingStyle: 'right_hand', bowlingStyle: 'right_arm_fast', playingRole: 'all_rounder' },
      { fullName: 'Mahesh Iyer', jerseyNumber: 4, battingStyle: 'right_hand', bowlingStyle: 'right_arm_leg_spin', playingRole: 'batsman' },
      { fullName: 'Farhan Siddiqui', jerseyNumber: 27, battingStyle: 'left_hand', bowlingStyle: 'left_arm_orthodox', playingRole: 'all_rounder' },
      { fullName: 'Yashwant Patel', jerseyNumber: 55, battingStyle: 'right_hand', bowlingStyle: 'right_arm_medium', playingRole: 'batsman' },
      { fullName: 'Deepak Chaharwal', jerseyNumber: 90, battingStyle: 'right_hand', bowlingStyle: 'right_arm_fast', playingRole: 'bowler' },
      { fullName: 'Samarth Bedi', jerseyNumber: 14, battingStyle: 'left_hand', bowlingStyle: 'left_arm_chinaman', playingRole: 'bowler' },
      { fullName: 'Omkar Sawant', jerseyNumber: 21, battingStyle: 'right_hand', bowlingStyle: 'right_arm_medium', playingRole: 'bowler' },
      { fullName: 'Bilal Ahmad', jerseyNumber: 88, battingStyle: 'left_hand', bowlingStyle: 'left_arm_fast', playingRole: 'bowler' },
      { fullName: 'Chetan Gowda', jerseyNumber: 5, battingStyle: 'right_hand', bowlingStyle: 'right_arm_off_spin', playingRole: 'all_rounder' },
    ],
  },
];

export async function seedSampleTeamsIfEmpty(): Promise<boolean> {
  const db = await getDatabase();
  const countRow = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM teams');
  if (countRow && Number(countRow.cnt) > 0) {
    return false;
  }

  for (const spec of STARTER_TEAMS) {
    const team = await teamRepo.createTeam({
      name: spec.name,
      shortName: spec.shortName,
      color: spec.color,
      homeGround: spec.homeGround,
      description: spec.description,
    });
    for (const p of spec.players) {
      await playerRepo.createPlayer({
        ...p,
        teamId: team.id,
        isPlayingXiDefault: true,
      });
    }
  }
  return true;
}

