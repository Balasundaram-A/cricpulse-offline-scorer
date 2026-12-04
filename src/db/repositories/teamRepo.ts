import { getDatabase } from '../adapter';
import type { PlayerRecord, TeamRecord, TeamWithRoster } from '../types';
import { generateId, nowIso } from '../../utils/id';
import { SquadExportPackage, SquadExportSchema } from '../../utils/validation';

export interface CreateTeamInput {
  name: string;
  shortName: string;
  color: string;
  logoData?: string | null;
  homeGround?: string | null;
  description?: string | null;
}

export interface UpdateTeamInput extends Partial<CreateTeamInput> {
  id: string;
}

function mapTeamRow(row: Record<string, unknown>): TeamRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    shortName: String(row.short_name),
    color: String(row.color),
    logoData: row.logo_data ? String(row.logo_data) : null,
    homeGround: row.home_ground ? String(row.home_ground) : null,
    description: row.description ? String(row.description) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapPlayerRow(row: Record<string, unknown>): PlayerRecord {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    profileImage: row.profile_image ? String(row.profile_image) : null,
    jerseyNumber: row.jersey_number !== null && row.jersey_number !== undefined ? Number(row.jersey_number) : null,
    battingStyle: row.batting_style as PlayerRecord['battingStyle'],
    bowlingStyle: row.bowling_style as PlayerRecord['bowlingStyle'],
    playingRole: row.playing_role as PlayerRecord['playingRole'],
    dateOfBirth: row.date_of_birth ? String(row.date_of_birth) : null,
    notes: row.notes ? String(row.notes) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export const teamRepo = {
  async listTeams(): Promise<TeamRecord[]> {
    const db = await getDatabase();
    const rows = await db.query('SELECT * FROM teams ORDER BY updated_at DESC, name ASC');
    return rows.map(mapTeamRow);
  },

  async listTeamsWithRoster(): Promise<TeamWithRoster[]> {
    const db = await getDatabase();
    const teams = (await db.query('SELECT * FROM teams ORDER BY updated_at DESC, name ASC')).map(mapTeamRow);
    const links = await db.query(
      `SELECT tp.id AS team_player_id, tp.team_id, tp.is_playing_xi_default, tp.role_tag, p.*
       FROM team_players tp
       JOIN players p ON p.id = tp.player_id
       WHERE tp.is_active = 1
       ORDER BY tp.is_playing_xi_default DESC, p.full_name ASC`
    );

    const byTeam = new Map<string, TeamWithRoster['players']>();
    for (const row of links) {
      const teamId = String(row.team_id);
      const list = byTeam.get(teamId) ?? [];
      list.push({
        ...mapPlayerRow(row),
        teamPlayerId: String(row.team_player_id),
        isPlayingXiDefault: Number(row.is_playing_xi_default) === 1,
        roleTag: row.role_tag ? String(row.role_tag) : null,
      });
      byTeam.set(teamId, list);
    }

    return teams.map((t) => ({
      ...t,
      players: byTeam.get(t.id) ?? [],
    }));
  },

  async getTeamWithRoster(teamId: string): Promise<TeamWithRoster | null> {
    const db = await getDatabase();
    const row = await db.queryOne('SELECT * FROM teams WHERE id = ?', [teamId]);
    if (!row) return null;
    const team = mapTeamRow(row);
    const links = await db.query(
      `SELECT tp.id AS team_player_id, tp.is_playing_xi_default, tp.role_tag, p.*
       FROM team_players tp
       JOIN players p ON p.id = tp.player_id
       WHERE tp.team_id = ? AND tp.is_active = 1
       ORDER BY tp.is_playing_xi_default DESC, p.full_name ASC`,
      [teamId]
    );
    return {
      ...team,
      players: links.map((l) => ({
        ...mapPlayerRow(l),
        teamPlayerId: String(l.team_player_id),
        isPlayingXiDefault: Number(l.is_playing_xi_default) === 1,
        roleTag: l.role_tag ? String(l.role_tag) : null,
      })),
    };
  },

  async createTeam(input: CreateTeamInput): Promise<TeamRecord> {
    const db = await getDatabase();
    const id = generateId();
    const ts = nowIso();
    const shortName = input.shortName.trim().toUpperCase().slice(0, 6);
    await db.execute(
      `INSERT INTO teams (id, name, short_name, color, logo_data, home_ground, description, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name.trim(),
        shortName,
        input.color,
        input.logoData ?? null,
        input.homeGround?.trim() || null,
        input.description?.trim() || null,
        ts,
        ts,
      ]
    );
    return {
      id,
      name: input.name.trim(),
      shortName,
      color: input.color,
      logoData: input.logoData ?? null,
      homeGround: input.homeGround?.trim() || null,
      description: input.description?.trim() || null,
      createdAt: ts,
      updatedAt: ts,
    };
  },

  async updateTeam(input: UpdateTeamInput): Promise<TeamRecord> {
    const db = await getDatabase();
    const existing = await db.queryOne('SELECT * FROM teams WHERE id = ?', [input.id]);
    if (!existing) throw new Error(`Team not found: ${input.id}`);
    const current = mapTeamRow(existing);
    const ts = nowIso();
    const updated: TeamRecord = {
      ...current,
      name: input.name !== undefined ? input.name.trim() : current.name,
      shortName: input.shortName !== undefined ? input.shortName.trim().toUpperCase().slice(0, 6) : current.shortName,
      color: input.color !== undefined ? input.color : current.color,
      logoData: input.logoData !== undefined ? input.logoData : current.logoData,
      homeGround: input.homeGround !== undefined ? input.homeGround?.trim() || null : current.homeGround,
      description: input.description !== undefined ? input.description?.trim() || null : current.description,
      updatedAt: ts,
    };
    await db.execute(
      `UPDATE teams SET name = ?, short_name = ?, color = ?, logo_data = ?, home_ground = ?, description = ?, updated_at = ?
       WHERE id = ?`,
      [
        updated.name,
        updated.shortName,
        updated.color,
        updated.logoData,
        updated.homeGround,
        updated.description,
        updated.updatedAt,
        updated.id,
      ]
    );
    return updated;
  },

  async deleteTeam(teamId: string): Promise<void> {
    const db = await getDatabase();
    await db.execute('DELETE FROM teams WHERE id = ?', [teamId]);
  },

  async addPlayerToTeam(teamId: string, playerId: string, isPlayingXiDefault = true): Promise<void> {
    const db = await getDatabase();
    const existing = await db.queryOne('SELECT id FROM team_players WHERE team_id = ? AND player_id = ?', [
      teamId,
      playerId,
    ]);
    if (existing) {
      await db.execute('UPDATE team_players SET is_active = 1, is_playing_xi_default = ? WHERE id = ?', [
        isPlayingXiDefault ? 1 : 0,
        String(existing.id),
      ]);
      return;
    }
    await db.execute(
      `INSERT INTO team_players (id, team_id, player_id, is_active, is_playing_xi_default, role_tag, joined_at)
       VALUES (?, ?, ?, 1, ?, NULL, ?)`,
      [generateId(), teamId, playerId, isPlayingXiDefault ? 1 : 0, nowIso()]
    );
  },

  async removePlayerFromTeam(teamId: string, playerId: string): Promise<void> {
    const db = await getDatabase();
    await db.execute('DELETE FROM team_players WHERE team_id = ? AND player_id = ?', [teamId, playerId]);
  },

  async setPlayerDefaultXi(teamId: string, playerId: string, isPlayingXi: boolean): Promise<void> {
    const db = await getDatabase();
    await db.execute('UPDATE team_players SET is_playing_xi_default = ? WHERE team_id = ? AND player_id = ?', [
      isPlayingXi ? 1 : 0,
      teamId,
      playerId,
    ]);
  },

  async transferPlayer(playerId: string, fromTeamId: string | null, toTeamId: string, keepInOldTeam = false): Promise<void> {
    const db = await getDatabase();
    await db.transaction(async () => {
      if (fromTeamId && !keepInOldTeam) {
        await db.execute('DELETE FROM team_players WHERE team_id = ? AND player_id = ?', [fromTeamId, playerId]);
      }
      const existing = await db.queryOne('SELECT id FROM team_players WHERE team_id = ? AND player_id = ?', [
        toTeamId,
        playerId,
      ]);
      if (existing) {
        await db.execute('UPDATE team_players SET is_active = 1 WHERE id = ?', [String(existing.id)]);
      } else {
        await db.execute(
          `INSERT INTO team_players (id, team_id, player_id, is_active, is_playing_xi_default, role_tag, joined_at)
           VALUES (?, ?, ?, 1, 1, NULL, ?)`,
          [generateId(), toTeamId, playerId, nowIso()]
        );
      }
    });
  },

  async exportSquadJson(teamId: string): Promise<SquadExportPackage> {
    const team = await this.getTeamWithRoster(teamId);
    if (!team) throw new Error('Team not found');
    return {
      schemaVersion: 1,
      kind: 'cricpulse_squad',
      exportedAt: nowIso(),
      team: {
        name: team.name,
        shortName: team.shortName,
        color: team.color,
        homeGround: team.homeGround,
        description: team.description,
      },
      players: team.players.map((p) => ({
        id: p.id,
        fullName: p.fullName,
        profileImage: p.profileImage,
        jerseyNumber: p.jerseyNumber,
        battingStyle: p.battingStyle,
        bowlingStyle: p.bowlingStyle,
        playingRole: p.playingRole,
        dateOfBirth: p.dateOfBirth,
        notes: p.notes,
        isPlayingXiDefault: p.isPlayingXiDefault,
      })),
    };
  },

  async importSquadJson(rawJson: string, targetTeamId?: string): Promise<{ teamId: string; importedPlayers: number }> {
    const parsed = SquadExportSchema.parse(JSON.parse(rawJson));
    const db = await getDatabase();
    const ts = nowIso();

    return db.transaction(async () => {
      let teamId = targetTeamId;
      if (!teamId) {
        teamId = generateId();
        await db.execute(
          `INSERT INTO teams (id, name, short_name, color, logo_data, home_ground, description, created_at, updated_at)
           VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
          [
            teamId,
            parsed.team.name,
            parsed.team.shortName.toUpperCase().slice(0, 6),
            parsed.team.color,
            parsed.team.homeGround ?? null,
            parsed.team.description ?? null,
            ts,
            ts,
          ]
        );
      }

      let count = 0;
      for (const p of parsed.players) {
        let playerId = p.id;
        if (playerId) {
          const existing = await db.queryOne('SELECT id FROM players WHERE id = ?', [playerId]);
          if (!existing) {
            await db.execute(
              `INSERT INTO players (id, full_name, profile_image, jersey_number, batting_style, bowling_style, playing_role, date_of_birth, notes, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                playerId,
                p.fullName.trim(),
                p.profileImage ?? null,
                p.jerseyNumber ?? null,
                p.battingStyle,
                p.bowlingStyle,
                p.playingRole,
                p.dateOfBirth ?? null,
                p.notes ?? null,
                ts,
                ts,
              ]
            );
          }
        } else {
          playerId = generateId();
          await db.execute(
            `INSERT INTO players (id, full_name, profile_image, jersey_number, batting_style, bowling_style, playing_role, date_of_birth, notes, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              playerId,
              p.fullName.trim(),
              p.profileImage ?? null,
              p.jerseyNumber ?? null,
              p.battingStyle,
              p.bowlingStyle,
              p.playingRole,
              p.dateOfBirth ?? null,
              p.notes ?? null,
              ts,
              ts,
            ]
          );
        }

        const link = await db.queryOne('SELECT id FROM team_players WHERE team_id = ? AND player_id = ?', [
          teamId,
          playerId,
        ]);
        if (!link) {
          await db.execute(
            `INSERT INTO team_players (id, team_id, player_id, is_active, is_playing_xi_default, role_tag, joined_at)
             VALUES (?, ?, ?, 1, ?, NULL, ?)`,
            [generateId(), teamId, playerId, p.isPlayingXiDefault ?? true ? 1 : 0, ts]
          );
        }
        count += 1;
      }

      return { teamId, importedPlayers: count };
    });
  },
};

