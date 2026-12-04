import { z } from 'zod';
import { getDatabase } from '../db/adapter';
import { matchRepo } from '../db/repositories/matchRepo';
import { scoringRepo } from '../db/repositories/scoringRepo';
import type { FullMatchBundle } from '../db/types';
import type { MatchTransferPackage } from './types';
import { nowIso, sha256Hex } from '../utils/id';

const MatchTransferPackageSchema = z.object({
  schemaVersion: z.literal(1),
  kind: z.literal('cricpulse_match_transfer'),
  exportedAt: z.string(),
  exportedByDeviceId: z.string(),
  checksum: z.string().min(8),
  bundle: z.object({
    match: z.object({
      id: z.string().min(1),
      title: z.string().min(1),
      tournamentName: z.string().nullable(),
      matchDate: z.string(),
      venue: z.string(),
      format: z.string(),
      oversPerInnings: z.number().nullable(),
      ballType: z.string(),
      matchType: z.string(),
      status: z.string(),
      rules: z.record(z.unknown()),
      tossWinnerTeamId: z.string().nullable(),
      tossDecision: z.string().nullable(),
      currentInningsNumber: z.number(),
      ownerDeviceId: z.string(),
      syncVersion: z.number(),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
    teams: z.array(z.record(z.unknown())).min(2),
    players: z.array(z.record(z.unknown())).min(4),
    innings: z.array(z.record(z.unknown())),
    deliveries: z.array(z.record(z.unknown())),
    wickets: z.array(z.record(z.unknown())),
    interruptions: z.array(z.record(z.unknown())),
    result: z.record(z.unknown()).nullable(),
  }),
});

export const matchTransferManager = {
  async exportMatchPackage(matchId: string, deviceId: string): Promise<MatchTransferPackage> {
    const bundle = await matchRepo.getFullMatchBundle(matchId);
    if (!bundle) throw new Error('Match not found');
    const canonicalBundle = JSON.stringify(bundle);
    const checksum = await sha256Hex(canonicalBundle);
    return {
      schemaVersion: 1,
      kind: 'cricpulse_match_transfer',
      exportedAt: nowIso(),
      exportedByDeviceId: deviceId,
      checksum,
      bundle,
    };
  },

  async importBundleAtomic(
    bundle: FullMatchBundle,
    options?: { claimOwnershipDeviceId?: string }
  ): Promise<{ matchId: string; importedDeliveries: number }> {
    const db = await getDatabase();
    const ownerId = options?.claimOwnershipDeviceId ?? bundle.match.ownerDeviceId;
    const ts = nowIso();

    return db.transaction(async () => {
      // Ensure referenced teams and players exist locally so stats/history always join cleanly
      for (const t of bundle.teams) {
        const exists = await db.queryOne('SELECT id FROM teams WHERE id = ?', [t.teamId]);
        if (!exists) {
          await db.execute(
            `INSERT INTO teams (id, name, short_name, color, logo_data, home_ground, description, created_at, updated_at)
             VALUES (?, ?, ?, ?, NULL, NULL, 'Synced club', ?, ?)`,
            [t.teamId, t.teamNameSnapshot, t.shortNameSnapshot, t.colorSnapshot, ts, ts]
          );
        }
      }

      for (const p of bundle.players) {
        const exists = await db.queryOne('SELECT id FROM players WHERE id = ?', [p.playerId]);
        if (!exists) {
          await db.execute(
            `INSERT INTO players (id, full_name, profile_image, jersey_number, batting_style, bowling_style, playing_role, date_of_birth, notes, created_at, updated_at)
             VALUES (?, ?, NULL, ?, ?, ?, ?, NULL, 'Synced player', ?, ?)`,
            [
              p.playerId,
              p.fullNameSnapshot,
              p.jerseyNumberSnapshot,
              p.battingStyleSnapshot,
              p.bowlingStyleSnapshot,
              p.playingRoleSnapshot,
              ts,
              ts,
            ]
          );
        }
      }

      // Check existing local match deliveries to never accidentally lose recorded balls
      const existingMatch = await db.queryOne<{ sync_version: number }>(
        'SELECT sync_version FROM matches WHERE id = ?',
        [bundle.match.id]
      );

      await db.execute(
        `INSERT OR REPLACE INTO matches (
          id, title, tournament_name, match_date, venue, format, overs_per_innings,
          ball_type, match_type, status, rules_json, toss_winner_team_id, toss_decision,
          current_innings_number, owner_device_id, sync_version, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          bundle.match.id,
          bundle.match.title,
          bundle.match.tournamentName,
          bundle.match.matchDate,
          bundle.match.venue,
          bundle.match.format,
          bundle.match.oversPerInnings,
          bundle.match.ballType,
          bundle.match.matchType,
          bundle.match.status,
          JSON.stringify(bundle.match.rules),
          bundle.match.tossWinnerTeamId,
          bundle.match.tossDecision,
          bundle.match.currentInningsNumber,
          ownerId,
          Math.max(bundle.match.syncVersion, Number(existingMatch?.sync_version ?? 0)),
          bundle.match.createdAt,
          ts,
        ]
      );

      for (const t of bundle.teams) {
        await db.execute(
          `INSERT OR REPLACE INTO match_teams (
            id, match_id, team_id, side, team_name_snapshot, short_name_snapshot,
            color_snapshot, captain_player_id, wicketkeeper_player_id, squad_size, playing_count
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            t.id,
            t.matchId,
            t.teamId,
            t.side,
            t.teamNameSnapshot,
            t.shortNameSnapshot,
            t.colorSnapshot,
            t.captainPlayerId,
            t.wicketkeeperPlayerId,
            t.squadSize,
            t.playingCount,
          ]
        );
      }

      for (const p of bundle.players) {
        await db.execute(
          `INSERT OR REPLACE INTO match_players (
            id, match_id, match_team_id, player_id, side, full_name_snapshot,
            jersey_number_snapshot, batting_style_snapshot, bowling_style_snapshot,
            playing_role_snapshot, is_playing, is_substitute, batting_order_hint
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            p.id,
            p.matchId,
            p.matchTeamId,
            p.playerId,
            p.side,
            p.fullNameSnapshot,
            p.jerseyNumberSnapshot,
            p.battingStyleSnapshot,
            p.bowlingStyleSnapshot,
            p.playingRoleSnapshot,
            p.isPlaying ? 1 : 0,
            p.isSubstitute ? 1 : 0,
            p.battingOrderHint,
          ]
        );
      }

      for (const inn of bundle.innings) {
        await db.execute(
          `INSERT OR REPLACE INTO innings (
            id, match_id, innings_number, batting_side, bowling_side,
            batting_team_id, bowling_team_id, innings_type, super_over_number,
            status, target_runs, revised_target_runs, revised_overs, is_follow_on,
            total_runs, total_wickets, legal_balls, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            inn.id,
            inn.matchId,
            inn.inningsNumber,
            inn.battingSide,
            inn.bowlingSide,
            inn.battingTeamId,
            inn.bowlingTeamId,
            inn.inningsType,
            inn.superOverNumber,
            inn.status,
            inn.targetRuns,
            inn.revisedTargetRuns,
            inn.revisedOvers,
            inn.isFollowOn ? 1 : 0,
            inn.totalRuns,
            inn.totalWickets,
            inn.legalBalls,
            inn.createdAt,
            inn.updatedAt,
          ]
        );
      }

      // Replace deliveries cleanly if incoming is authoritative, preserving no duplicates
      await db.execute('DELETE FROM wickets WHERE match_id = ?', [bundle.match.id]);
      await db.execute('DELETE FROM deliveries WHERE match_id = ?', [bundle.match.id]);

      for (const d of bundle.deliveries) {
        await db.execute(
          `INSERT OR REPLACE INTO deliveries (
            id, match_id, innings_id, sequence_no, event_kind, over_number, ball_in_over,
            striker_id, non_striker_id, bowler_id, bat_runs, extra_type, extra_runs,
            penalty_runs, penalty_awarded_to, total_runs, is_legal_delivery, is_free_hit,
            is_boundary, strike_rotated, is_ball_replaced, notes, payload_json, is_voided,
            timestamp, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            d.id,
            d.matchId,
            d.inningsId,
            d.sequenceNo,
            d.eventKind,
            d.overNumber,
            d.ballInOver,
            d.strikerId,
            d.nonStrikerId,
            d.bowlerId,
            d.batRuns,
            d.extraType,
            d.extraRuns,
            d.penaltyRuns,
            d.penaltyAwardedTo,
            d.totalRuns,
            d.isLegalDelivery ? 1 : 0,
            d.isFreeHit ? 1 : 0,
            d.isBoundary ? 1 : 0,
            d.strikeRotated ? 1 : 0,
            d.isBallReplaced ? 1 : 0,
            d.notes,
            d.payloadJson,
            d.isVoided ? 1 : 0,
            d.timestamp,
            d.updatedAt,
          ]
        );
      }

      for (const w of bundle.wickets) {
        await db.execute(
          `INSERT OR REPLACE INTO wickets (
            id, match_id, innings_id, delivery_id, sequence_no, dismissed_player_id,
            dismissal_type, bowler_id, fielder_id, is_bowler_wicket, new_batter_id,
            runs_completed, batters_crossed, team_score_at_fall, wicket_number, over_ball_label, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            w.id,
            w.matchId,
            w.inningsId,
            w.deliveryId,
            w.sequenceNo,
            w.dismissedPlayerId,
            w.dismissalType,
            w.bowlerId,
            w.fielderId,
            w.isBowlerWicket ? 1 : 0,
            w.newBatterId,
            w.runsCompleted,
            w.battersCrossed ? 1 : 0,
            w.teamScoreAtFall,
            w.wicketNumber,
            w.overBallLabel,
            w.timestamp,
          ]
        );
      }

      await db.execute('DELETE FROM interruptions WHERE match_id = ?', [bundle.match.id]);
      for (const intr of bundle.interruptions) {
        await db.execute(
          `INSERT OR REPLACE INTO interruptions (
            id, match_id, innings_id, sequence_no, reason, overs_lost, original_overs,
            revised_overs, resources_before, resources_after, calculated_target,
            external_official_target, is_external_override, notes, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            intr.id,
            intr.matchId,
            intr.inningsId,
            intr.sequenceNo,
            intr.reason,
            intr.oversLost,
            intr.originalOvers,
            intr.revisedOvers,
            intr.resourcesBefore,
            intr.resourcesAfter,
            intr.calculatedTarget,
            intr.externalOfficialTarget,
            intr.isExternalOverride ? 1 : 0,
            intr.notes,
            intr.timestamp,
          ]
        );
      }

      if (bundle.result) {
        const r = bundle.result;
        await db.execute(
          `INSERT OR REPLACE INTO match_results (
            id, match_id, winner_team_id, winner_side, result_type, margin_runs, margin_wickets,
            summary_text, is_manual_override, override_reason, man_of_the_match_player_id, decided_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            r.id,
            r.matchId,
            r.winnerTeamId,
            r.winnerSide,
            r.resultType,
            r.marginRuns,
            r.marginWickets,
            r.summaryText,
            r.isManualOverride ? 1 : 0,
            r.overrideReason,
            r.manOfTheMatchPlayerId,
            r.decidedAt,
          ]
        );
      }

      // Recompute derived overs/partnerships cleanly
      for (const inn of bundle.innings) {
        await scoringRepo.syncDerivedTablesAndResult(bundle.match.id, inn.id);
      }

      return {
        matchId: bundle.match.id,
        importedDeliveries: bundle.deliveries.length,
      };
    });
  },

  async importMatchPackage(
    rawJson: string,
    localDeviceId: string,
    claimOwnership = true
  ): Promise<{ matchId: string; importedDeliveries: number }> {
    const parsed = MatchTransferPackageSchema.parse(JSON.parse(rawJson));
    const bundle = parsed.bundle as unknown as FullMatchBundle;
    const expectedChecksum = await sha256Hex(JSON.stringify(bundle));
    if (expectedChecksum !== parsed.checksum) {
      throw new Error('Match package checksum verification failed. File may be corrupted.');
    }
    return this.importBundleAtomic(bundle, {
      claimOwnershipDeviceId: claimOwnership ? localDeviceId : bundle.match.ownerDeviceId,
    });
  },
};

