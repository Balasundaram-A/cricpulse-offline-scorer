import { getDatabase } from '../adapter';
import type {
  FullMatchBundle,
  InningsRecord,
  MatchPlayerRecord,
  MatchRecord,
  MatchResultRowRecord,
  MatchTeamRecord,
  DeliveryRowRecord,
  WicketRowRecord,
  InterruptionRowRecord,
} from '../types';
import type {
  BallType,
  MatchFormat,
  MatchRules,
  MatchStatus,
  MatchType,
  TeamSide,
  TossDecision,
} from '../../engine/types';
import { generateId, nowIso } from '../../utils/id';

export interface CreateMatchInput {
  title: string;
  tournamentName?: string | null;
  matchDate: string;
  venue: string;
  format: MatchFormat;
  oversPerInnings: number | null;
  ballType: BallType;
  matchType: MatchType;
  rules: MatchRules;
  ownerDeviceId: string;
  teamA: {
    teamId: string;
    teamName: string;
    shortName: string;
    color: string;
    captainPlayerId: string | null;
    wicketkeeperPlayerId: string | null;
    players: Array<{
      playerId: string;
      fullName: string;
      jerseyNumber: number | null;
      battingStyle: MatchPlayerRecord['battingStyleSnapshot'];
      bowlingStyle: MatchPlayerRecord['bowlingStyleSnapshot'];
      playingRole: MatchPlayerRecord['playingRoleSnapshot'];
      isPlaying: boolean;
      isSubstitute: boolean;
      battingOrderHint?: number | null;
    }>;
  };
  teamB: CreateMatchInput['teamA'];
}

function mapMatchRow(row: Record<string, unknown>): MatchRecord {
  return {
    id: String(row.id),
    title: String(row.title),
    tournamentName: row.tournament_name ? String(row.tournament_name) : null,
    matchDate: String(row.match_date),
    venue: String(row.venue),
    format: row.format as MatchFormat,
    oversPerInnings:
      row.overs_per_innings !== null && row.overs_per_innings !== undefined ? Number(row.overs_per_innings) : null,
    ballType: row.ball_type as BallType,
    matchType: row.match_type as MatchType,
    status: row.status as MatchStatus,
    rules: JSON.parse(String(row.rules_json)) as MatchRules,
    tossWinnerTeamId: row.toss_winner_team_id ? String(row.toss_winner_team_id) : null,
    tossDecision: row.toss_decision ? (String(row.toss_decision) as TossDecision) : null,
    currentInningsNumber: Number(row.current_innings_number ?? 1),
    ownerDeviceId: String(row.owner_device_id),
    syncVersion: Number(row.sync_version ?? 1),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapMatchTeamRow(row: Record<string, unknown>): MatchTeamRecord {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    teamId: String(row.team_id),
    side: row.side as TeamSide,
    teamNameSnapshot: String(row.team_name_snapshot),
    shortNameSnapshot: String(row.short_name_snapshot),
    colorSnapshot: String(row.color_snapshot),
    captainPlayerId: row.captain_player_id ? String(row.captain_player_id) : null,
    wicketkeeperPlayerId: row.wicketkeeper_player_id ? String(row.wicketkeeper_player_id) : null,
    squadSize: Number(row.squad_size),
    playingCount: Number(row.playing_count),
  };
}

function mapMatchPlayerRow(row: Record<string, unknown>): MatchPlayerRecord {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    matchTeamId: String(row.match_team_id),
    playerId: String(row.player_id),
    side: row.side as TeamSide,
    fullNameSnapshot: String(row.full_name_snapshot),
    jerseyNumberSnapshot:
      row.jersey_number_snapshot !== null && row.jersey_number_snapshot !== undefined
        ? Number(row.jersey_number_snapshot)
        : null,
    battingStyleSnapshot: row.batting_style_snapshot as MatchPlayerRecord['battingStyleSnapshot'],
    bowlingStyleSnapshot: row.bowling_style_snapshot as MatchPlayerRecord['bowlingStyleSnapshot'],
    playingRoleSnapshot: row.playing_role_snapshot as MatchPlayerRecord['playingRoleSnapshot'],
    isPlaying: Number(row.is_playing) === 1,
    isSubstitute: Number(row.is_substitute) === 1,
    battingOrderHint:
      row.batting_order_hint !== null && row.batting_order_hint !== undefined ? Number(row.batting_order_hint) : null,
  };
}

function mapInningsRow(row: Record<string, unknown>): InningsRecord {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    inningsNumber: Number(row.innings_number),
    battingSide: row.batting_side as TeamSide,
    bowlingSide: row.bowling_side as TeamSide,
    battingTeamId: String(row.batting_team_id),
    bowlingTeamId: String(row.bowling_team_id),
    inningsType: (row.innings_type as 'regular' | 'super_over') || 'regular',
    superOverNumber: Number(row.super_over_number ?? 0),
    status: row.status as InningsRecord['status'],
    targetRuns: row.target_runs !== null && row.target_runs !== undefined ? Number(row.target_runs) : null,
    revisedTargetRuns:
      row.revised_target_runs !== null && row.revised_target_runs !== undefined ? Number(row.revised_target_runs) : null,
    revisedOvers: row.revised_overs !== null && row.revised_overs !== undefined ? Number(row.revised_overs) : null,
    isFollowOn: Number(row.is_follow_on) === 1,
    totalRuns: Number(row.total_runs ?? 0),
    totalWickets: Number(row.total_wickets ?? 0),
    legalBalls: Number(row.legal_balls ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapDeliveryRow(row: Record<string, unknown>): DeliveryRowRecord {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    inningsId: String(row.innings_id),
    sequenceNo: Number(row.sequence_no),
    eventKind: row.event_kind as DeliveryRowRecord['eventKind'],
    overNumber: Number(row.over_number),
    ballInOver: Number(row.ball_in_over),
    strikerId: String(row.striker_id),
    nonStrikerId: String(row.non_striker_id),
    bowlerId: String(row.bowler_id),
    batRuns: Number(row.bat_runs ?? 0),
    extraType: row.extra_type as DeliveryRowRecord['extraType'],
    extraRuns: Number(row.extra_runs ?? 0),
    penaltyRuns: Number(row.penalty_runs ?? 0),
    penaltyAwardedTo: row.penalty_awarded_to ? (String(row.penalty_awarded_to) as 'batting' | 'bowling') : null,
    totalRuns: Number(row.total_runs ?? 0),
    isLegalDelivery: Number(row.is_legal_delivery) === 1,
    isFreeHit: Number(row.is_free_hit) === 1,
    isBoundary: Number(row.is_boundary) === 1,
    strikeRotated: Number(row.strike_rotated) === 1,
    isBallReplaced: Number(row.is_ball_replaced) === 1,
    notes: row.notes ? String(row.notes) : null,
    payloadJson: row.payload_json ? String(row.payload_json) : null,
    isVoided: Number(row.is_voided) === 1,
    timestamp: String(row.timestamp),
    updatedAt: String(row.updated_at),
  };
}

function mapWicketRow(row: Record<string, unknown>): WicketRowRecord {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    inningsId: String(row.innings_id),
    deliveryId: String(row.delivery_id),
    sequenceNo: Number(row.sequence_no),
    dismissedPlayerId: String(row.dismissed_player_id),
    dismissalType: row.dismissal_type as WicketRowRecord['dismissalType'],
    bowlerId: row.bowler_id ? String(row.bowler_id) : null,
    fielderId: row.fielder_id ? String(row.fielder_id) : null,
    isBowlerWicket: Number(row.is_bowler_wicket) === 1,
    newBatterId: row.new_batter_id ? String(row.new_batter_id) : null,
    runsCompleted: Number(row.runs_completed ?? 0),
    battersCrossed: Number(row.batters_crossed) === 1,
    teamScoreAtFall: Number(row.team_score_at_fall ?? 0),
    wicketNumber: Number(row.wicket_number ?? 1),
    overBallLabel: String(row.over_ball_label),
    timestamp: String(row.timestamp),
  };
}

function mapInterruptionRow(row: Record<string, unknown>): InterruptionRowRecord {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    inningsId: String(row.innings_id),
    sequenceNo: Number(row.sequence_no),
    reason: String(row.reason),
    oversLost: Number(row.overs_lost),
    originalOvers: Number(row.original_overs),
    revisedOvers: Number(row.revised_overs),
    resourcesBefore: Number(row.resources_before),
    resourcesAfter: Number(row.resources_after),
    calculatedTarget:
      row.calculated_target !== null && row.calculated_target !== undefined ? Number(row.calculated_target) : null,
    externalOfficialTarget:
      row.external_official_target !== null && row.external_official_target !== undefined
        ? Number(row.external_official_target)
        : null,
    isExternalOverride: Number(row.is_external_override) === 1,
    notes: row.notes ? String(row.notes) : null,
    timestamp: String(row.timestamp),
  };
}

function mapResultRow(row: Record<string, unknown>): MatchResultRowRecord {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    winnerTeamId: row.winner_team_id ? String(row.winner_team_id) : null,
    winnerSide: row.winner_side ? (String(row.winner_side) as TeamSide) : null,
    resultType: row.result_type as MatchResultRowRecord['resultType'],
    marginRuns: row.margin_runs !== null && row.margin_runs !== undefined ? Number(row.margin_runs) : null,
    marginWickets: row.margin_wickets !== null && row.margin_wickets !== undefined ? Number(row.margin_wickets) : null,
    summaryText: String(row.summary_text),
    isManualOverride: Number(row.is_manual_override) === 1,
    overrideReason: row.override_reason ? String(row.override_reason) : null,
    manOfTheMatchPlayerId: row.man_of_the_match_player_id ? String(row.man_of_the_match_player_id) : null,
    decidedAt: String(row.decided_at),
  };
}

export const matchRepo = {
  async createMatch(input: CreateMatchInput): Promise<FullMatchBundle> {
    const db = await getDatabase();
    const matchId = generateId();
    const ts = nowIso();

    return db.transaction(async () => {
      await db.execute(
        `INSERT INTO matches (
          id, title, tournament_name, match_date, venue, format, overs_per_innings,
          ball_type, match_type, status, rules_json, toss_winner_team_id, toss_decision,
          current_innings_number, owner_device_id, sync_version, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'upcoming', ?, NULL, NULL, 1, ?, 1, ?, ?)`,
        [
          matchId,
          input.title.trim(),
          input.tournamentName?.trim() || null,
          input.matchDate,
          input.venue.trim(),
          input.format,
          input.oversPerInnings,
          input.ballType,
          input.matchType,
          JSON.stringify(input.rules),
          input.ownerDeviceId,
          ts,
          ts,
        ]
      );

      const insertSide = async (side: TeamSide, spec: CreateMatchInput['teamA']) => {
        const matchTeamId = generateId();
        const playingCount = spec.players.filter((p) => p.isPlaying).length;
        await db.execute(
          `INSERT INTO match_teams (
            id, match_id, team_id, side, team_name_snapshot, short_name_snapshot,
            color_snapshot, captain_player_id, wicketkeeper_player_id, squad_size, playing_count
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            matchTeamId,
            matchId,
            spec.teamId,
            side,
            spec.teamName,
            spec.shortName,
            spec.color,
            spec.captainPlayerId,
            spec.wicketkeeperPlayerId,
            spec.players.length,
            playingCount,
          ]
        );

        for (let i = 0; i < spec.players.length; i += 1) {
          const p = spec.players[i];
          await db.execute(
            `INSERT INTO match_players (
              id, match_id, match_team_id, player_id, side, full_name_snapshot,
              jersey_number_snapshot, batting_style_snapshot, bowling_style_snapshot,
              playing_role_snapshot, is_playing, is_substitute, batting_order_hint
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              generateId(),
              matchId,
              matchTeamId,
              p.playerId,
              side,
              p.fullName,
              p.jerseyNumber,
              p.battingStyle,
              p.bowlingStyle,
              p.playingRole,
              p.isPlaying ? 1 : 0,
              p.isSubstitute ? 1 : 0,
              p.battingOrderHint ?? i + 1,
            ]
          );
        }
      };

      await insertSide('A', input.teamA);
      await insertSide('B', input.teamB);

      const bundle = await this.getFullMatchBundle(matchId);
      if (!bundle) throw new Error('Failed to load newly created match');
      return bundle;
    });
  },

  async setupTossAndStartInnings(params: {
    matchId: string;
    tossWinnerTeamId: string;
    tossDecision: TossDecision;
    openingStrikerId: string;
    openingNonStrikerId: string;
    openingBowlerId: string;
  }): Promise<FullMatchBundle> {
    const db = await getDatabase();
    const ts = nowIso();

    return db.transaction(async () => {
      const bundle = await this.getFullMatchBundle(params.matchId);
      if (!bundle) throw new Error('Match not found');
      const teamA = bundle.teams.find((t) => t.side === 'A')!;
      const teamB = bundle.teams.find((t) => t.side === 'B')!;

      const winnerIsA = params.tossWinnerTeamId === teamA.teamId;
      const battingSide: TeamSide =
        params.tossDecision === 'bat' ? (winnerIsA ? 'A' : 'B') : winnerIsA ? 'B' : 'A';
      const bowlingSide: TeamSide = battingSide === 'A' ? 'B' : 'A';
      const battingTeam = battingSide === 'A' ? teamA : teamB;
      const bowlingTeam = bowlingSide === 'A' ? teamA : teamB;

      await db.execute(
        `UPDATE matches
         SET toss_winner_team_id = ?, toss_decision = ?, status = 'live', current_innings_number = 1,
             sync_version = sync_version + 1, updated_at = ?
         WHERE id = ?`,
        [params.tossWinnerTeamId, params.tossDecision, ts, params.matchId]
      );

      let innings1 = bundle.innings.find((i) => i.inningsNumber === 1);
      if (!innings1) {
        const inningsId = generateId();
        await db.execute(
          `INSERT INTO innings (
            id, match_id, innings_number, batting_side, bowling_side,
            batting_team_id, bowling_team_id, innings_type, super_over_number,
            status, target_runs, revised_target_runs, revised_overs, is_follow_on,
            total_runs, total_wickets, legal_balls, created_at, updated_at
          ) VALUES (?, ?, 1, ?, ?, ?, ?, 'regular', 0, 'in_progress', NULL, NULL, NULL, 0, 0, 0, 0, ?, ?)`,
          [inningsId, params.matchId, battingSide, bowlingSide, battingTeam.teamId, bowlingTeam.teamId, ts, ts]
        );
        innings1 = {
          id: inningsId,
          matchId: params.matchId,
          inningsNumber: 1,
          battingSide,
          bowlingSide,
          battingTeamId: battingTeam.teamId,
          bowlingTeamId: bowlingTeam.teamId,
          inningsType: 'regular',
          superOverNumber: 0,
          status: 'in_progress',
          targetRuns: null,
          revisedTargetRuns: null,
          revisedOvers: null,
          isFollowOn: false,
          totalRuns: 0,
          totalWickets: 0,
          legalBalls: 0,
          createdAt: ts,
          updatedAt: ts,
        };
      }

      // Store initial opening setup as sequence 0 event if no events yet
      const existingEvents = await db.queryOne<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM deliveries WHERE innings_id = ? AND is_voided = 0',
        [innings1.id]
      );
      if (!existingEvents || Number(existingEvents.cnt) === 0) {
        await db.execute(
          `INSERT INTO deliveries (
            id, match_id, innings_id, sequence_no, event_kind, over_number, ball_in_over,
            striker_id, non_striker_id, bowler_id, bat_runs, extra_type, extra_runs,
            penalty_runs, penalty_awarded_to, total_runs, is_legal_delivery, is_free_hit,
            is_boundary, strike_rotated, is_ball_replaced, notes, payload_json, is_voided,
            timestamp, updated_at
          ) VALUES (?, ?, ?, 1, 'bowler_change', 0, 0, ?, ?, ?, 0, 'none', 0, 0, NULL, 0, 0, 0, 0, 0, 0, 'Opening setup', NULL, 0, ?, ?)`,
          [
            generateId(),
            params.matchId,
            innings1.id,
            params.openingStrikerId,
            params.openingNonStrikerId,
            params.openingBowlerId,
            ts,
            ts,
          ]
        );
      }

      const updated = await this.getFullMatchBundle(params.matchId);
      if (!updated) throw new Error('Match disappeared');
      return updated;
    });
  },

  async listFullMatches(): Promise<FullMatchBundle[]> {
    const db = await getDatabase();
    const matchRows = await db.query('SELECT * FROM matches ORDER BY updated_at DESC, match_date DESC');
    if (matchRows.length === 0) return [];
    const teamRows = await db.query('SELECT * FROM match_teams');
    const playerRows = await db.query('SELECT * FROM match_players ORDER BY batting_order_hint ASC');
    const inningsRows = await db.query('SELECT * FROM innings ORDER BY innings_number ASC');
    const deliveryRows = await db.query(
      'SELECT * FROM deliveries WHERE is_voided = 0 ORDER BY sequence_no ASC'
    );
    const wicketRows = await db.query('SELECT * FROM wickets ORDER BY wicket_number ASC');
    const interruptionRows = await db.query('SELECT * FROM interruptions ORDER BY sequence_no ASC');
    const resultRows = await db.query('SELECT * FROM match_results');

    const mapGroup = <T extends { matchId: string }>(items: T[]) => {
      const m = new Map<string, T[]>();
      for (const item of items) {
        const arr = m.get(item.matchId) ?? [];
        arr.push(item);
        m.set(item.matchId, arr);
      }
      return m;
    };

    const teamsByMatch = mapGroup(teamRows.map(mapMatchTeamRow));
    const playersByMatch = mapGroup(playerRows.map(mapMatchPlayerRow));
    const inningsByMatch = mapGroup(inningsRows.map(mapInningsRow));
    const deliveriesByMatch = mapGroup(deliveryRows.map(mapDeliveryRow));
    const wicketsByMatch = mapGroup(wicketRows.map(mapWicketRow));
    const interruptionsByMatch = mapGroup(interruptionRows.map(mapInterruptionRow));
    const resultsByMatch = new Map<string, MatchResultRowRecord>(
      resultRows.map(mapResultRow).map((r) => [r.matchId, r])
    );

    return matchRows.map((row) => {
      const match = mapMatchRow(row);
      return {
        match,
        teams: teamsByMatch.get(match.id) ?? [],
        players: playersByMatch.get(match.id) ?? [],
        innings: inningsByMatch.get(match.id) ?? [],
        deliveries: deliveriesByMatch.get(match.id) ?? [],
        wickets: wicketsByMatch.get(match.id) ?? [],
        interruptions: interruptionsByMatch.get(match.id) ?? [],
        result: resultsByMatch.get(match.id) ?? null,
      };
    });
  },

  async getFullMatchBundle(matchId: string): Promise<FullMatchBundle | null> {
    const db = await getDatabase();
    const row = await db.queryOne('SELECT * FROM matches WHERE id = ?', [matchId]);
    if (!row) return null;
    const [teamRows, playerRows, inningsRows, deliveryRows, wicketRows, interruptionRows, resultRow] =
      await Promise.all([
        db.query('SELECT * FROM match_teams WHERE match_id = ?', [matchId]),
        db.query('SELECT * FROM match_players WHERE match_id = ? ORDER BY batting_order_hint ASC', [matchId]),
        db.query('SELECT * FROM innings WHERE match_id = ? ORDER BY innings_number ASC', [matchId]),
        db.query(
          'SELECT * FROM deliveries WHERE match_id = ? AND is_voided = 0 ORDER BY sequence_no ASC',
          [matchId]
        ),
        db.query('SELECT * FROM wickets WHERE match_id = ? ORDER BY wicket_number ASC', [matchId]),
        db.query('SELECT * FROM interruptions WHERE match_id = ? ORDER BY sequence_no ASC', [matchId]),
        db.queryOne('SELECT * FROM match_results WHERE match_id = ?', [matchId]),
      ]);

    return {
      match: mapMatchRow(row),
      teams: teamRows.map(mapMatchTeamRow),
      players: playerRows.map(mapMatchPlayerRow),
      innings: inningsRows.map(mapInningsRow),
      deliveries: deliveryRows.map(mapDeliveryRow),
      wickets: wicketRows.map(mapWicketRow),
      interruptions: interruptionRows.map(mapInterruptionRow),
      result: resultRow ? mapResultRow(resultRow) : null,
    };
  },

  async deleteMatch(matchId: string): Promise<void> {
    const db = await getDatabase();
    await db.execute('DELETE FROM matches WHERE id = ?', [matchId]);
  },

  async abandonMatch(matchId: string, reason = 'Match abandoned'): Promise<void> {
    const db = await getDatabase();
    const ts = nowIso();
    await db.transaction(async () => {
      await db.execute("UPDATE matches SET status = 'abandoned', updated_at = ? WHERE id = ?", [ts, matchId]);
      await db.execute(
        `INSERT OR REPLACE INTO match_results (
          id, match_id, winner_team_id, winner_side, result_type, margin_runs, margin_wickets,
          summary_text, is_manual_override, override_reason, man_of_the_match_player_id, decided_at
        ) VALUES (
          COALESCE((SELECT id FROM match_results WHERE match_id = ?), ?),
          ?, NULL, NULL, 'abandoned', NULL, NULL, ?, 1, ?, NULL, ?
        )`,
        [matchId, generateId(), matchId, reason, reason, ts]
      );
    });
  },
};

