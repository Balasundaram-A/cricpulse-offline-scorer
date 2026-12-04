import { getDatabase } from '../adapter';
import { matchRepo } from './matchRepo';
import type { DeliveryRowRecord, FullMatchBundle, WicketRowRecord } from '../types';
import { computeInningsState } from '../../engine/inningsManager';
import { buildDeliveryEvent } from '../../engine/scoringEngine';
import { calculateMatchResult } from '../../engine/matchResultCalculator';
import { isBowlerWicket } from '../../engine/wicketManager';
import type {
  InningsState,
  InningsTimelineEvent,
  MatchPlayerSnapshot,
  MatchResultSummary,
  RecordBallInput,
  TeamSide,
  WicketEventPayload,
} from '../../engine/types';
import { generateId, nowIso } from '../../utils/id';

export function toMatchPlayerSnapshots(bundle: FullMatchBundle): MatchPlayerSnapshot[] {
  const teamMap = new Map(bundle.teams.map((t) => [t.side, t]));
  return bundle.players.map((p) => {
    const team = teamMap.get(p.side);
    return {
      playerId: p.playerId,
      fullName: p.fullNameSnapshot,
      jerseyNumber: p.jerseyNumberSnapshot,
      battingStyle: p.battingStyleSnapshot,
      bowlingStyle: p.bowlingStyleSnapshot,
      playingRole: p.playingRoleSnapshot,
      side: p.side,
      isPlaying: p.isPlaying,
      isSubstitute: p.isSubstitute,
      isCaptain: team?.captainPlayerId === p.playerId,
      isWicketkeeper: team?.wicketkeeperPlayerId === p.playerId,
      battingOrderHint: p.battingOrderHint,
    };
  });
}

export function bundleToTimelineEvents(bundle: FullMatchBundle, inningsId: string): InningsTimelineEvent[] {
  const wicketByDelivery = new Map<string, WicketRowRecord>(
    bundle.wickets.filter((w) => w.inningsId === inningsId).map((w) => [w.deliveryId, w])
  );

  return bundle.deliveries
    .filter((d) => d.inningsId === inningsId && !d.isVoided)
    .sort((a, b) => a.sequenceNo - b.sequenceNo)
    .map((d) => {
      const w = wicketByDelivery.get(d.id);
      let newBatterAtEnd: 'striker' | 'non_striker' | undefined;
      if (d.payloadJson) {
        try {
          const parsed = JSON.parse(d.payloadJson) as { newBatterAtEnd?: 'striker' | 'non_striker' };
          newBatterAtEnd = parsed.newBatterAtEnd;
        } catch {
          // ignore
        }
      }
      const wicket: WicketEventPayload | null = w
        ? {
            dismissalType: w.dismissalType,
            dismissedBatterId: w.dismissedPlayerId,
            fielderId: w.fielderId,
            newBatterId: w.newBatterId,
            newBatterAtEnd,
            isBowlerWicket: w.isBowlerWicket,
            runsCompleted: w.runsCompleted,
            battersCrossed: w.battersCrossed,
          }
        : null;

      return {
        id: d.id,
        matchId: d.matchId,
        inningsId: d.inningsId,
        sequenceNo: d.sequenceNo,
        eventKind: d.eventKind,
        overNumber: d.overNumber,
        ballInOver: d.ballInOver,
        strikerId: d.strikerId,
        nonStrikerId: d.nonStrikerId,
        bowlerId: d.bowlerId,
        batRuns: d.batRuns,
        extraType: d.extraType,
        extraRuns: d.extraRuns,
        penaltyRuns: d.penaltyRuns,
        penaltyAwardedTo: d.penaltyAwardedTo ?? undefined,
        totalRuns: d.totalRuns,
        isLegalDelivery: d.isLegalDelivery,
        isFreeHit: d.isFreeHit,
        isBoundary: d.isBoundary,
        strikeRotated: d.strikeRotated,
        isBallReplaced: d.isBallReplaced,
        wicket,
        notes: d.notes,
        payloadJson: d.payloadJson,
        isVoided: d.isVoided,
        timestamp: d.timestamp,
        updatedAt: d.updatedAt,
      };
    });
}

export function computeAllInningsStates(bundle: FullMatchBundle): InningsState[] {
  const snapshots = toMatchPlayerSnapshots(bundle);
  return bundle.innings
    .slice()
    .sort((a, b) => a.inningsNumber - b.inningsNumber)
    .map((inn) =>
      computeInningsState({
        inningsId: inn.id,
        inningsNumber: inn.inningsNumber,
        inningsType: inn.inningsType,
        superOverNumber: inn.superOverNumber,
        battingSide: inn.battingSide,
        bowlingSide: inn.bowlingSide,
        battingTeamId: inn.battingTeamId,
        bowlingTeamId: inn.bowlingTeamId,
        persistedStatus: inn.status,
        targetRuns: inn.targetRuns,
        revisedTargetRuns: inn.revisedTargetRuns,
        revisedOvers: inn.revisedOvers,
        rules: bundle.match.rules,
        players: snapshots,
        events: bundleToTimelineEvents(bundle, inn.id),
      })
    );
}

async function syncDerivedTablesAndResult(matchId: string, inningsId: string): Promise<FullMatchBundle> {
  const db = await getDatabase();
  const bundle = await matchRepo.getFullMatchBundle(matchId);
  if (!bundle) throw new Error('Match not found');

  const states = computeAllInningsStates(bundle);
  const state = states.find((s) => s.inningsId === inningsId);
  const ts = nowIso();

  if (state) {
    await db.execute(
      `UPDATE innings
       SET status = ?, total_runs = ?, total_wickets = ?, legal_balls = ?, updated_at = ?
       WHERE id = ?`,
      [state.status, state.totalRuns, state.wickets, state.legalBalls, ts, inningsId]
    );

    // Refresh overs materialized rows
    await db.execute('DELETE FROM overs WHERE innings_id = ?', [inningsId]);
    for (const ov of state.overSummaries) {
      await db.execute(
        `INSERT INTO overs (id, match_id, innings_id, over_number, bowler_id, is_completed, is_maiden, runs_conceded, wickets_taken, legal_balls)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generateId(),
          matchId,
          inningsId,
          ov.overNumber,
          ov.bowlerId,
          ov.isCompleted ? 1 : 0,
          ov.isMaiden ? 1 : 0,
          ov.runs,
          ov.wickets,
          ov.legalBalls,
        ]
      );
    }

    // Refresh partnerships materialized rows
    await db.execute('DELETE FROM partnerships WHERE innings_id = ?', [inningsId]);
    for (const p of state.partnerships) {
      await db.execute(
        `INSERT INTO partnerships (
          id, match_id, innings_id, partnership_number, batter1_id, batter2_id,
          runs, balls, batter1_runs, batter1_balls, batter2_runs, batter2_balls,
          extras, is_active, ended_reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generateId(),
          matchId,
          inningsId,
          p.partnershipNumber,
          p.batter1Id,
          p.batter2Id,
          p.runs,
          p.balls,
          p.batter1Runs,
          p.batter1Balls,
          p.batter2Runs,
          p.batter2Balls,
          p.extras,
          p.isActive ? 1 : 0,
          p.endedReason,
        ]
      );
    }

    // Refresh wicket fall metadata (in case edit delivery changed earlier runs/over)
    for (const fow of state.fallOfWickets) {
      await db.execute(
        `UPDATE wickets SET team_score_at_fall = ?, wicket_number = ?, over_ball_label = ?
         WHERE innings_id = ? AND sequence_no = ?`,
        [fow.score, fow.wicketNumber, fow.overBall, inningsId, fow.sequenceNo]
      );
    }
  }

  // Recompute Match Result unless manually overridden as abandoned/manual
  if (!bundle.result?.isManualOverride && bundle.match.status !== 'abandoned') {
    const teamA = bundle.teams.find((t) => t.side === 'A')!;
    const teamB = bundle.teams.find((t) => t.side === 'B')!;
    const result = calculateMatchResult({
      rules: bundle.match.rules,
      teamAId: teamA.teamId,
      teamBId: teamB.teamId,
      teamAName: teamA.teamNameSnapshot,
      teamBName: teamB.teamNameSnapshot,
      inningsStates: states,
    });

    if (result.isDecided) {
      await db.execute("UPDATE matches SET status = 'completed', sync_version = sync_version + 1, updated_at = ? WHERE id = ?", [
        ts,
        matchId,
      ]);
      await db.execute(
        `INSERT OR REPLACE INTO match_results (
          id, match_id, winner_team_id, winner_side, result_type, margin_runs, margin_wickets,
          summary_text, is_manual_override, override_reason, man_of_the_match_player_id, decided_at
        ) VALUES (
          COALESCE((SELECT id FROM match_results WHERE match_id = ?), ?),
          ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?
        )`,
        [
          matchId,
          generateId(),
          matchId,
          result.winnerTeamId,
          result.winnerSide,
          result.resultType,
          result.marginRuns ?? null,
          result.marginWickets ?? null,
          result.summaryText,
          ts,
        ]
      );
    } else {
      await db.execute("UPDATE matches SET status = 'live', sync_version = sync_version + 1, updated_at = ? WHERE id = ?", [
        ts,
        matchId,
      ]);
      await db.execute('DELETE FROM match_results WHERE match_id = ? AND is_manual_override = 0', [matchId]);
    }
  } else {
    await db.execute('UPDATE matches SET sync_version = sync_version + 1, updated_at = ? WHERE id = ?', [ts, matchId]);
  }

  const updated = await matchRepo.getFullMatchBundle(matchId);
  if (!updated) throw new Error('Match disappeared during sync');
  return updated;
}

export const scoringRepo = {
  async recordBall(matchId: string, inningsId: string, input: RecordBallInput): Promise<FullMatchBundle> {
    const db = await getDatabase();
    return db.transaction(async () => {
      const bundle = await matchRepo.getFullMatchBundle(matchId);
      if (!bundle) throw new Error('Match not found');
      const states = computeAllInningsStates(bundle);
      const state = states.find((s) => s.inningsId === inningsId);
      if (!state) throw new Error('Innings not found');

      const maxSeqRow = await db.queryOne<{ max_seq: number }>(
        'SELECT COALESCE(MAX(sequence_no), 0) AS max_seq FROM deliveries WHERE innings_id = ?',
        [inningsId]
      );
      const nextSeq = Number(maxSeqRow?.max_seq ?? 0) + 1;

      const { event, error } = buildDeliveryEvent({
        matchId,
        inningsId,
        currentState: state,
        nextSequenceNo: nextSeq,
        input,
        rules: bundle.match.rules,
      });

      if (error) {
        throw new Error(error);
      }

      const payloadObj: Record<string, unknown> = event.payloadJson ? JSON.parse(event.payloadJson) : {};
      if (event.wicket?.newBatterAtEnd) {
        payloadObj.newBatterAtEnd = event.wicket.newBatterAtEnd;
      }
      const payloadJson = Object.keys(payloadObj).length > 0 ? JSON.stringify(payloadObj) : null;

      await db.execute(
        `INSERT INTO deliveries (
          id, match_id, innings_id, sequence_no, event_kind, over_number, ball_in_over,
          striker_id, non_striker_id, bowler_id, bat_runs, extra_type, extra_runs,
          penalty_runs, penalty_awarded_to, total_runs, is_legal_delivery, is_free_hit,
          is_boundary, strike_rotated, is_ball_replaced, notes, payload_json, is_voided,
          timestamp, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        [
          event.id,
          matchId,
          inningsId,
          event.sequenceNo,
          event.eventKind,
          event.overNumber,
          event.ballInOver,
          event.strikerId,
          event.nonStrikerId,
          event.bowlerId,
          event.batRuns,
          event.extraType,
          event.extraRuns,
          event.penaltyRuns,
          event.penaltyAwardedTo ?? null,
          event.totalRuns,
          event.isLegalDelivery ? 1 : 0,
          event.isFreeHit ? 1 : 0,
          event.isBoundary ? 1 : 0,
          event.strikeRotated ? 1 : 0,
          event.isBallReplaced ? 1 : 0,
          event.notes ?? null,
          payloadJson,
          event.timestamp,
          event.timestamp,
        ]
      );

      if (event.wicket) {
        await db.execute(
          `INSERT INTO wickets (
            id, match_id, innings_id, delivery_id, sequence_no, dismissed_player_id,
            dismissal_type, bowler_id, fielder_id, is_bowler_wicket, new_batter_id,
            runs_completed, batters_crossed, team_score_at_fall, wicket_number, over_ball_label, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            generateId(),
            matchId,
            inningsId,
            event.id,
            event.sequenceNo,
            event.wicket.dismissedBatterId,
            event.wicket.dismissalType,
            event.wicket.isBowlerWicket ? event.bowlerId : null,
            event.wicket.fielderId ?? null,
            event.wicket.isBowlerWicket ? 1 : 0,
            event.wicket.newBatterId ?? null,
            event.wicket.runsCompleted ?? 0,
            event.wicket.battersCrossed ? 1 : 0,
            state.totalRuns + event.totalRuns,
            state.wickets + 1,
            `${event.overNumber}.${event.ballInOver}`,
            event.timestamp,
          ]
        );
      }

      return syncDerivedTablesAndResult(matchId, inningsId);
    });
  },

  async undoLastEvent(matchId: string, inningsId: string): Promise<FullMatchBundle> {
    const db = await getDatabase();
    return db.transaction(async () => {
      const last = await db.queryOne<{ id: string; sequence_no: number; event_kind: string }>(
        `SELECT id, sequence_no, event_kind FROM deliveries
         WHERE innings_id = ? AND is_voided = 0
         ORDER BY sequence_no DESC LIMIT 1`,
        [inningsId]
      );
      if (!last) {
        const bundle = await matchRepo.getFullMatchBundle(matchId);
        if (!bundle) throw new Error('Match not found');
        return bundle;
      }
      // Don't void initial opening setup at sequence 1 if it's the only event
      if (Number(last.sequence_no) === 1 && last.event_kind === 'bowler_change') {
        const bundle = await matchRepo.getFullMatchBundle(matchId);
        if (!bundle) throw new Error('Match not found');
        return bundle;
      }

      await db.execute('DELETE FROM wickets WHERE delivery_id = ?', [last.id]);
      await db.execute('UPDATE deliveries SET is_voided = 1, updated_at = ? WHERE id = ?', [nowIso(), last.id]);
      // Restore innings status back to in_progress before recompute
      await db.execute("UPDATE innings SET status = 'in_progress' WHERE id = ?", [inningsId]);

      return syncDerivedTablesAndResult(matchId, inningsId);
    });
  },

  async editDelivery(
    matchId: string,
    inningsId: string,
    deliveryId: string,
    patch: Partial<RecordBallInput>
  ): Promise<FullMatchBundle> {
    const db = await getDatabase();
    return db.transaction(async () => {
      const bundle = await matchRepo.getFullMatchBundle(matchId);
      if (!bundle) throw new Error('Match not found');
      const targetRow = bundle.deliveries.find((d) => d.id === deliveryId);
      if (!targetRow) throw new Error('Delivery not found');

      const existingWicket = bundle.wickets.find((w) => w.deliveryId === deliveryId);
      const rules = bundle.match.rules;

      const mergedInput: RecordBallInput = {
        strikerId: patch.strikerId ?? targetRow.strikerId,
        nonStrikerId: patch.nonStrikerId ?? targetRow.nonStrikerId,
        bowlerId: patch.bowlerId ?? targetRow.bowlerId,
        batRuns: patch.batRuns ?? targetRow.batRuns,
        extraType: patch.extraType ?? targetRow.extraType,
        additionalExtraRuns:
          patch.additionalExtraRuns ??
          (targetRow.extraType === 'wide'
            ? Math.max(0, targetRow.extraRuns - rules.widePenalty)
            : targetRow.extraType === 'noball_bye' || targetRow.extraType === 'noball_legbye'
            ? Math.max(0, targetRow.extraRuns - rules.noBallPenalty)
            : targetRow.extraRuns),
        penaltyRuns: patch.penaltyRuns ?? targetRow.penaltyRuns,
        penaltyAwardedTo: patch.penaltyAwardedTo ?? targetRow.penaltyAwardedTo ?? undefined,
        isBoundary: patch.isBoundary,
        isBallReplaced: patch.isBallReplaced ?? targetRow.isBallReplaced,
        notes: patch.notes !== undefined ? patch.notes : targetRow.notes,
        wicket:
          patch.wicket !== undefined
            ? patch.wicket
            : existingWicket
            ? {
                dismissalType: existingWicket.dismissalType,
                dismissedBatterId: existingWicket.dismissedPlayerId,
                fielderId: existingWicket.fielderId,
                newBatterId: existingWicket.newBatterId,
                runsCompleted: existingWicket.runsCompleted,
                battersCrossed: existingWicket.battersCrossed,
              }
            : null,
      };

      const { calculateDeliveryRuns } = await import('../../engine/extrasCalculator');
      const calc = calculateDeliveryRuns(mergedInput, rules);
      const ts = nowIso();

      await db.execute(
        `UPDATE deliveries
         SET striker_id = ?, non_striker_id = ?, bowler_id = ?, bat_runs = ?, extra_type = ?,
             extra_runs = ?, penalty_runs = ?, penalty_awarded_to = ?, total_runs = ?,
             is_legal_delivery = ?, is_boundary = ?, is_ball_replaced = ?, notes = ?, updated_at = ?
         WHERE id = ?`,
        [
          mergedInput.strikerId,
          mergedInput.nonStrikerId,
          mergedInput.bowlerId,
          calc.batRuns,
          calc.extraType,
          calc.extraRuns,
          calc.penaltyRuns,
          calc.penaltyAwardedTo ?? null,
          calc.totalRunsToBattingTeam,
          calc.isLegalDelivery ? 1 : 0,
          calc.isBoundary ? 1 : 0,
          mergedInput.isBallReplaced ? 1 : 0,
          mergedInput.notes ?? null,
          ts,
          deliveryId,
        ]
      );

      await db.execute('DELETE FROM wickets WHERE delivery_id = ?', [deliveryId]);
      if (mergedInput.wicket) {
        const isBowler = isBowlerWicket(mergedInput.wicket.dismissalType);
        await db.execute(
          `INSERT INTO wickets (
            id, match_id, innings_id, delivery_id, sequence_no, dismissed_player_id,
            dismissal_type, bowler_id, fielder_id, is_bowler_wicket, new_batter_id,
            runs_completed, batters_crossed, team_score_at_fall, wicket_number, over_ball_label, timestamp
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`,
          [
            generateId(),
            matchId,
            inningsId,
            deliveryId,
            targetRow.sequenceNo,
            mergedInput.wicket.dismissedBatterId,
            mergedInput.wicket.dismissalType,
            isBowler ? mergedInput.bowlerId : null,
            mergedInput.wicket.fielderId ?? null,
            isBowler ? 1 : 0,
            mergedInput.wicket.newBatterId ?? null,
            mergedInput.wicket.runsCompleted ?? 0,
            mergedInput.wicket.battersCrossed ? 1 : 0,
            `${targetRow.overNumber}.${targetRow.ballInOver}`,
            ts,
          ]
        );
      }

      // Reset innings status to in_progress so recompute cleanly evaluates completion
      await db.execute("UPDATE innings SET status = 'in_progress' WHERE id = ?", [inningsId]);
      return syncDerivedTablesAndResult(matchId, inningsId);
    });
  },

  async assignIncomingBatter(
    matchId: string,
    inningsId: string,
    newBatterId: string
  ): Promise<FullMatchBundle> {
    const db = await getDatabase();
    return db.transaction(async () => {
      const latestWicket = await db.queryOne<{ id: string }>(
        'SELECT id FROM wickets WHERE innings_id = ? AND new_batter_id IS NULL ORDER BY sequence_no DESC LIMIT 1',
        [inningsId]
      );
      if (latestWicket) {
        await db.execute('UPDATE wickets SET new_batter_id = ? WHERE id = ?', [newBatterId, latestWicket.id]);
      } else {
        // Check retired_hurt / retired_out event without newBatterId
        const latestRetire = await db.queryOne<{ id: string; payload_json: string | null }>(
          `SELECT id, payload_json FROM deliveries
           WHERE innings_id = ? AND is_voided = 0 AND event_kind IN ('retired_hurt', 'retired_out')
           ORDER BY sequence_no DESC LIMIT 1`,
          [inningsId]
        );
        if (latestRetire) {
          const payload = latestRetire.payload_json ? JSON.parse(latestRetire.payload_json) : {};
          payload.newBatterId = newBatterId;
          await db.execute('UPDATE deliveries SET payload_json = ?, updated_at = ? WHERE id = ?', [
            JSON.stringify(payload),
            nowIso(),
            latestRetire.id,
          ]);
        }
      }
      return syncDerivedTablesAndResult(matchId, inningsId);
    });
  },

  async appendSimpleEvent(params: {
    matchId: string;
    inningsId: string;
    eventKind: DeliveryRowRecord['eventKind'];
    strikerId?: string;
    nonStrikerId?: string;
    bowlerId?: string;
    penaltyRuns?: number;
    penaltyAwardedTo?: 'batting' | 'bowling';
    notes?: string;
    payload?: Record<string, unknown>;
  }): Promise<FullMatchBundle> {
    const db = await getDatabase();
    return db.transaction(async () => {
      const maxSeqRow = await db.queryOne<{ max_seq: number }>(
        'SELECT COALESCE(MAX(sequence_no), 0) AS max_seq FROM deliveries WHERE innings_id = ?',
        [params.inningsId]
      );
      const nextSeq = Number(maxSeqRow?.max_seq ?? 0) + 1;
      const ts = nowIso();

      await db.execute(
        `INSERT INTO deliveries (
          id, match_id, innings_id, sequence_no, event_kind, over_number, ball_in_over,
          striker_id, non_striker_id, bowler_id, bat_runs, extra_type, extra_runs,
          penalty_runs, penalty_awarded_to, total_runs, is_legal_delivery, is_free_hit,
          is_boundary, strike_rotated, is_ball_replaced, notes, payload_json, is_voided,
          timestamp, updated_at
        ) VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?, 0, ?, 0, ?, ?, ?, 0, 0, 0, 0, 0, ?, ?, 0, ?, ?)`,
        [
          generateId(),
          params.matchId,
          params.inningsId,
          nextSeq,
          params.eventKind,
          params.strikerId ?? '',
          params.nonStrikerId ?? '',
          params.bowlerId ?? '',
          params.eventKind === 'penalty' ? 'penalty' : 'none',
          params.penaltyRuns ?? 0,
          params.penaltyAwardedTo ?? null,
          params.penaltyAwardedTo === 'bowling' ? 0 : params.penaltyRuns ?? 0,
          params.notes ?? null,
          params.payload ? JSON.stringify(params.payload) : null,
          ts,
          ts,
        ]
      );

      return syncDerivedTablesAndResult(params.matchId, params.inningsId);
    });
  },

  async startNextInnings(params: {
    matchId: string;
    battingSide: TeamSide;
    bowlingSide: TeamSide;
    openingStrikerId: string;
    openingNonStrikerId: string;
    openingBowlerId: string;
    inningsType?: 'regular' | 'super_over';
    superOverNumber?: number;
    isFollowOn?: boolean;
    targetRuns?: number | null;
  }): Promise<FullMatchBundle> {
    const db = await getDatabase();
    return db.transaction(async () => {
      const bundle = await matchRepo.getFullMatchBundle(params.matchId);
      if (!bundle) throw new Error('Match not found');

      const teamA = bundle.teams.find((t) => t.side === 'A')!;
      const teamB = bundle.teams.find((t) => t.side === 'B')!;
      const battingTeamId = params.battingSide === 'A' ? teamA.teamId : teamB.teamId;
      const bowlingTeamId = params.bowlingSide === 'A' ? teamA.teamId : teamB.teamId;

      const states = computeAllInningsStates(bundle);
      const nextNum = bundle.innings.length + 1;
      const inningsType = params.inningsType ?? 'regular';
      const superOverNumber = params.superOverNumber ?? 0;

      // Mark previous active innings completed if not already declared/forfeited/completed
      for (const inn of bundle.innings) {
        if (inn.status === 'in_progress') {
          await db.execute("UPDATE innings SET status = 'completed', updated_at = ? WHERE id = ?", [nowIso(), inn.id]);
        }
      }

      let computedTarget: number | null = params.targetRuns ?? null;
      let initialRevisedOvers: number | null = null;
      if (computedTarget === null && inningsType === 'regular' && bundle.match.rules.numberOfInnings === 2 && nextNum === 2) {
        const inn1 = states[0];
        const inn1Row = bundle.innings[0];
        if (inn1 && inn1Row) {
          const inn1Stops = bundle.interruptions
            .filter((i) => i.inningsId === inn1.inningsId && i.notes)
            .map((i) => {
              try {
                return JSON.parse(i.notes!) as {
                  oversRemainingBefore: number;
                  oversRemainingAfter: number;
                  wicketsLostAtStop: number;
                };
              } catch {
                return null;
              }
            })
            .filter((x): x is { oversRemainingBefore: number; oversRemainingAfter: number; wicketsLostAtStop: number } =>
              Boolean(x && typeof x.oversRemainingBefore === 'number')
            );

          if (inn1Stops.length > 0 && bundle.match.rules.dlsEnabled) {
            const { calculateDlsTarget } = await import('../../engine/dlsCalculator');
            const initialOv = bundle.match.oversPerInnings ?? 20;
            const inn1RevOv = inn1Row.revisedOvers ?? initialOv;
            initialRevisedOvers = inn1RevOv;
            const dls = calculateDlsTarget({
              team1Score: inn1.totalRuns,
              team1InitialOvers: initialOv,
              team1RevisedOvers: inn1RevOv,
              team1Interruptions: inn1Stops,
              team2InitialOvers: initialOv,
              team2RevisedOvers: inn1RevOv,
              team2Interruptions: [],
              ballsPerOver: inn1.ballsPerOver,
            });
            computedTarget = dls.revisedTarget;
          } else {
            computedTarget = inn1.totalRuns + 1;
          }
        }
      } else if (computedTarget === null && inningsType === 'regular' && bundle.match.rules.numberOfInnings === 4 && nextNum === 4) {
        const reg = states.filter((s) => s.inningsType === 'regular');
        const batTotal = reg.filter((s) => s.battingSide === params.battingSide).reduce((a, s) => a + s.totalRuns, 0);
        const bowlTotal = reg.filter((s) => s.battingSide === params.bowlingSide).reduce((a, s) => a + s.totalRuns, 0);
        if (bowlTotal >= batTotal) {
          computedTarget = bowlTotal - batTotal + 1;
        }
      } else if (computedTarget === null && inningsType === 'super_over') {
        const sameSoInnings = states.filter(
          (s) => s.inningsType === 'super_over' && s.superOverNumber === superOverNumber
        );
        if (sameSoInnings.length === 1) {
          computedTarget = sameSoInnings[0].totalRuns + 1;
        }
      }

      const inningsId = generateId();
      const ts = nowIso();
      await db.execute(
        `INSERT INTO innings (
          id, match_id, innings_number, batting_side, bowling_side,
          batting_team_id, bowling_team_id, innings_type, super_over_number,
          status, target_runs, revised_target_runs, revised_overs, is_follow_on,
          total_runs, total_wickets, legal_balls, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'in_progress', ?, NULL, ?, ?, 0, 0, 0, ?, ?)`,
        [
          inningsId,
          params.matchId,
          nextNum,
          params.battingSide,
          params.bowlingSide,
          battingTeamId,
          bowlingTeamId,
          inningsType,
          superOverNumber,
          computedTarget,
          initialRevisedOvers,
          params.isFollowOn ? 1 : 0,
          ts,
          ts,
        ]
      );

      await db.execute(
        `UPDATE matches SET current_innings_number = ?, status = 'live', sync_version = sync_version + 1, updated_at = ?
         WHERE id = ?`,
        [nextNum, ts, params.matchId]
      );

      await db.execute(
        `INSERT INTO deliveries (
          id, match_id, innings_id, sequence_no, event_kind, over_number, ball_in_over,
          striker_id, non_striker_id, bowler_id, bat_runs, extra_type, extra_runs,
          penalty_runs, penalty_awarded_to, total_runs, is_legal_delivery, is_free_hit,
          is_boundary, strike_rotated, is_ball_replaced, notes, payload_json, is_voided,
          timestamp, updated_at
        ) VALUES (?, ?, ?, 1, 'bowler_change', 0, 0, ?, ?, ?, 0, 'none', 0, 0, NULL, 0, 0, 0, 0, 0, 0, 'Innings opening setup', NULL, 0, ?, ?)`,
        [
          generateId(),
          params.matchId,
          inningsId,
          params.openingStrikerId,
          params.openingNonStrikerId,
          params.openingBowlerId,
          ts,
          ts,
        ]
      );

      // If Super Over starts after regular tie, clear regular tie result so SO result governs
      if (inningsType === 'super_over') {
        await db.execute('DELETE FROM match_results WHERE match_id = ? AND is_manual_override = 0', [
          params.matchId,
        ]);
      }

      return syncDerivedTablesAndResult(params.matchId, inningsId);
    });
  },

  async saveManualResultOverride(params: {
    matchId: string;
    winnerTeamId: string | null;
    winnerSide: TeamSide | null;
    resultType: MatchResultSummary['resultType'];
    summaryText: string;
    reason: string;
  }): Promise<FullMatchBundle> {
    const db = await getDatabase();
    const ts = nowIso();
    await db.transaction(async () => {
      await db.execute("UPDATE matches SET status = 'completed', sync_version = sync_version + 1, updated_at = ? WHERE id = ?", [
        ts,
        params.matchId,
      ]);
      await db.execute(
        `INSERT OR REPLACE INTO match_results (
          id, match_id, winner_team_id, winner_side, result_type, margin_runs, margin_wickets,
          summary_text, is_manual_override, override_reason, man_of_the_match_player_id, decided_at
        ) VALUES (
          COALESCE((SELECT id FROM match_results WHERE match_id = ?), ?),
          ?, ?, ?, ?, NULL, NULL, ?, 1, ?, NULL, ?
        )`,
        [
          params.matchId,
          generateId(),
          params.matchId,
          params.winnerTeamId,
          params.winnerSide,
          params.resultType,
          params.summaryText,
          params.reason,
          ts,
        ]
      );
    });
    const updated = await matchRepo.getFullMatchBundle(params.matchId);
    if (!updated) throw new Error('Match not found');
    return updated;
  },

  async applyRainInterruption(params: {
    matchId: string;
    inningsId: string;
    reason: string;
    revisedOvers: number;
    externalOfficialTarget?: number | null;
    notes?: string;
  }): Promise<FullMatchBundle> {
    const db = await getDatabase();
    return db.transaction(async () => {
      const bundle = await matchRepo.getFullMatchBundle(params.matchId);
      if (!bundle) throw new Error('Match not found');
      const states = computeAllInningsStates(bundle);
      const innRow = bundle.innings.find((i) => i.id === params.inningsId);
      const innState = states.find((s) => s.inningsId === params.inningsId);
      if (!innRow || !innState) throw new Error('Innings not found');

      const { calculateDlsTarget } = await import('../../engine/dlsCalculator');
      const { oversBallsToDecimal } = await import('../../engine/dlsTable');

      const initialMatchOvers = bundle.match.oversPerInnings ?? 20;
      const currentAllocatedOvers = innRow.revisedOvers ?? initialMatchOvers;
      const oversCompletedDec = oversBallsToDecimal(innState.legalBalls, innState.ballsPerOver);
      const oversRemBefore = Math.max(0, currentAllocatedOvers - oversCompletedDec);
      const oversRemAfter = Math.max(0, params.revisedOvers - oversCompletedDec);
      const oversLost = Math.max(0, Number((currentAllocatedOvers - params.revisedOvers).toFixed(2)));

      const prevInn1 = states[0];
      const prevInterruptionsForThis = bundle.interruptions.filter((i) => i.inningsId === params.inningsId);
      const seqNo = prevInterruptionsForThis.length + 1;

      // Record interruption first (before target calc if innings 1, or with target calc if innings 2)
      let calculatedTarget: number | null = null;
      let resourcesBefore = 0;
      let resourcesAfter = 0;

      if (innRow.inningsNumber === 2 && prevInn1) {
        const inn1Stops = bundle.interruptions
          .filter((i) => i.inningsId === prevInn1.inningsId)
          .map((i) => ({
            oversRemainingBefore: i.resourcesBefore, // fallback handled cleanly below
            oversRemainingAfter: i.resourcesAfter,
            wicketsLostAtStop: 0,
          }));
        void inn1Stops;

        const dls = calculateDlsTarget({
          team1Score: prevInn1.totalRuns,
          team1InitialOvers: initialMatchOvers,
          team1RevisedOvers: bundle.innings[0].revisedOvers ?? initialMatchOvers,
          team1Interruptions: bundle.interruptions
            .filter((i) => i.inningsId === prevInn1.inningsId && i.notes)
            .map((i) => {
              try {
                return JSON.parse(i.notes!) as {
                  oversRemainingBefore: number;
                  oversRemainingAfter: number;
                  wicketsLostAtStop: number;
                };
              } catch {
                return { oversRemainingBefore: 0, oversRemainingAfter: 0, wicketsLostAtStop: 0 };
              }
            }),
          team2InitialOvers: initialMatchOvers,
          team2RevisedOvers: params.revisedOvers,
          team2Interruptions: [
            ...prevInterruptionsForThis
              .map((i) => {
                try {
                  return JSON.parse(i.notes ?? '{}') as {
                    oversRemainingBefore: number;
                    oversRemainingAfter: number;
                    wicketsLostAtStop: number;
                  };
                } catch {
                  return null;
                }
              })
              .filter((x): x is { oversRemainingBefore: number; oversRemainingAfter: number; wicketsLostAtStop: number } =>
                Boolean(x && typeof x.oversRemainingBefore === 'number')
              ),
            {
              oversRemainingBefore: oversRemBefore,
              oversRemainingAfter: oversRemAfter,
              wicketsLostAtStop: innState.wickets,
            },
          ],
          ballsPerOver: innState.ballsPerOver,
          externalOfficialTarget: params.externalOfficialTarget ?? null,
        });

        calculatedTarget = dls.revisedTarget;
        resourcesBefore = dls.resourcesTeam1Percent;
        resourcesAfter = dls.resourcesTeam2Percent;
      }

      const stopMeta = JSON.stringify({
        oversRemainingBefore: oversRemBefore,
        oversRemainingAfter: oversRemAfter,
        wicketsLostAtStop: innState.wickets,
        userNotes: params.notes ?? '',
      });

      const ts = nowIso();
      await db.execute(
        `INSERT INTO interruptions (
          id, match_id, innings_id, sequence_no, reason, overs_lost, original_overs,
          revised_overs, resources_before, resources_after, calculated_target,
          external_official_target, is_external_override, notes, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          generateId(),
          params.matchId,
          params.inningsId,
          seqNo,
          params.reason,
          oversLost,
          currentAllocatedOvers,
          params.revisedOvers,
          resourcesBefore,
          resourcesAfter,
          calculatedTarget,
          params.externalOfficialTarget ?? null,
          params.externalOfficialTarget !== undefined && params.externalOfficialTarget !== null ? 1 : 0,
          stopMeta,
          ts,
        ]
      );

      await db.execute(
        `UPDATE innings
         SET revised_overs = ?, revised_target_runs = COALESCE(?, revised_target_runs), updated_at = ?
         WHERE id = ?`,
        [
          params.revisedOvers,
          params.externalOfficialTarget ?? calculatedTarget,
          ts,
          params.inningsId,
        ]
      );

      return syncDerivedTablesAndResult(params.matchId, params.inningsId);
    });
  },

  syncDerivedTablesAndResult,
};
