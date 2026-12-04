import { getDatabase } from '../adapter';
import type { PlayerRecord } from '../types';
import type { BattingStyle, BowlingStyle, PlayingRole } from '../../engine/types';
import { generateId, nowIso } from '../../utils/id';

export interface CreatePlayerInput {
  fullName: string;
  profileImage?: string | null;
  jerseyNumber?: number | null;
  battingStyle: BattingStyle;
  bowlingStyle: BowlingStyle;
  playingRole: PlayingRole;
  dateOfBirth?: string | null;
  notes?: string | null;
  teamId?: string | null;
  isPlayingXiDefault?: boolean;
}

export interface UpdatePlayerInput extends Partial<Omit<CreatePlayerInput, 'teamId' | 'isPlayingXiDefault'>> {
  id: string;
}

export interface PlayerWithTeams extends PlayerRecord {
  teams: Array<{ teamId: string; teamName: string; shortName: string; color: string; isPlayingXiDefault: boolean }>;
}

function mapPlayerRow(row: Record<string, unknown>): PlayerRecord {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    profileImage: row.profile_image ? String(row.profile_image) : null,
    jerseyNumber: row.jersey_number !== null && row.jersey_number !== undefined ? Number(row.jersey_number) : null,
    battingStyle: row.batting_style as BattingStyle,
    bowlingStyle: row.bowling_style as BowlingStyle,
    playingRole: row.playing_role as PlayingRole,
    dateOfBirth: row.date_of_birth ? String(row.date_of_birth) : null,
    notes: row.notes ? String(row.notes) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export const playerRepo = {
  async listPlayers(): Promise<PlayerWithTeams[]> {
    const db = await getDatabase();
    const players = (await db.query('SELECT * FROM players ORDER BY full_name ASC')).map(mapPlayerRow);
    const links = await db.query(
      `SELECT tp.player_id, tp.team_id, tp.is_playing_xi_default, t.name AS team_name, t.short_name, t.color
       FROM team_players tp
       JOIN teams t ON t.id = tp.team_id
       WHERE tp.is_active = 1`
    );

    const teamsByPlayer = new Map<string, PlayerWithTeams['teams']>();
    for (const l of links) {
      const pid = String(l.player_id);
      const arr = teamsByPlayer.get(pid) ?? [];
      arr.push({
        teamId: String(l.team_id),
        teamName: String(l.team_name),
        shortName: String(l.short_name),
        color: String(l.color),
        isPlayingXiDefault: Number(l.is_playing_xi_default) === 1,
      });
      teamsByPlayer.set(pid, arr);
    }

    return players.map((p) => ({
      ...p,
      teams: teamsByPlayer.get(p.id) ?? [],
    }));
  },

  async getPlayer(playerId: string): Promise<PlayerWithTeams | null> {
    const db = await getDatabase();
    const row = await db.queryOne('SELECT * FROM players WHERE id = ?', [playerId]);
    if (!row) return null;
    const player = mapPlayerRow(row);
    const links = await db.query(
      `SELECT tp.team_id, tp.is_playing_xi_default, t.name AS team_name, t.short_name, t.color
       FROM team_players tp
       JOIN teams t ON t.id = tp.team_id
       WHERE tp.player_id = ? AND tp.is_active = 1`,
      [playerId]
    );
    return {
      ...player,
      teams: links.map((l) => ({
        teamId: String(l.team_id),
        teamName: String(l.team_name),
        shortName: String(l.short_name),
        color: String(l.color),
        isPlayingXiDefault: Number(l.is_playing_xi_default) === 1,
      })),
    };
  },

  async createPlayer(input: CreatePlayerInput): Promise<PlayerRecord> {
    const db = await getDatabase();
    const id = generateId();
    const ts = nowIso();

    await db.transaction(async () => {
      await db.execute(
        `INSERT INTO players (id, full_name, profile_image, jersey_number, batting_style, bowling_style, playing_role, date_of_birth, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.fullName.trim(),
          input.profileImage ?? null,
          input.jerseyNumber ?? null,
          input.battingStyle,
          input.bowlingStyle,
          input.playingRole,
          input.dateOfBirth || null,
          input.notes?.trim() || null,
          ts,
          ts,
        ]
      );

      if (input.teamId) {
        await db.execute(
          `INSERT INTO team_players (id, team_id, player_id, is_active, is_playing_xi_default, role_tag, joined_at)
           VALUES (?, ?, ?, 1, ?, NULL, ?)`,
          [generateId(), input.teamId, id, input.isPlayingXiDefault ?? true ? 1 : 0, ts]
        );
      }
    });

    return {
      id,
      fullName: input.fullName.trim(),
      profileImage: input.profileImage ?? null,
      jerseyNumber: input.jerseyNumber ?? null,
      battingStyle: input.battingStyle,
      bowlingStyle: input.bowlingStyle,
      playingRole: input.playingRole,
      dateOfBirth: input.dateOfBirth || null,
      notes: input.notes?.trim() || null,
      createdAt: ts,
      updatedAt: ts,
    };
  },

  async updatePlayer(input: UpdatePlayerInput): Promise<PlayerRecord> {
    const db = await getDatabase();
    const row = await db.queryOne('SELECT * FROM players WHERE id = ?', [input.id]);
    if (!row) throw new Error(`Player not found: ${input.id}`);
    const current = mapPlayerRow(row);
    const ts = nowIso();
    const updated: PlayerRecord = {
      ...current,
      fullName: input.fullName !== undefined ? input.fullName.trim() : current.fullName,
      profileImage: input.profileImage !== undefined ? input.profileImage : current.profileImage,
      jerseyNumber: input.jerseyNumber !== undefined ? input.jerseyNumber : current.jerseyNumber,
      battingStyle: input.battingStyle ?? current.battingStyle,
      bowlingStyle: input.bowlingStyle ?? current.bowlingStyle,
      playingRole: input.playingRole ?? current.playingRole,
      dateOfBirth: input.dateOfBirth !== undefined ? input.dateOfBirth || null : current.dateOfBirth,
      notes: input.notes !== undefined ? input.notes?.trim() || null : current.notes,
      updatedAt: ts,
    };

    await db.execute(
      `UPDATE players
       SET full_name = ?, profile_image = ?, jersey_number = ?, batting_style = ?, bowling_style = ?, playing_role = ?, date_of_birth = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      [
        updated.fullName,
        updated.profileImage,
        updated.jerseyNumber,
        updated.battingStyle,
        updated.bowlingStyle,
        updated.playingRole,
        updated.dateOfBirth,
        updated.notes,
        updated.updatedAt,
        updated.id,
      ]
    );
    return updated;
  },

  async deletePlayer(playerId: string): Promise<void> {
    const db = await getDatabase();
    await db.execute('DELETE FROM players WHERE id = ?', [playerId]);
  },
};

