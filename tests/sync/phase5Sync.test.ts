import { beforeEach, describe, expect, it } from 'vitest';
import { createInMemoryTestDatabase } from '../../src/db/adapter';
import { teamRepo } from '../../src/db/repositories/teamRepo';
import { playerRepo } from '../../src/db/repositories/playerRepo';
import { matchRepo } from '../../src/db/repositories/matchRepo';
import { computeAllInningsStates, scoringRepo } from '../../src/db/repositories/scoringRepo';
import { syncRepo } from '../../src/db/repositories/syncRepo';
import { createRulesPreset } from '../../src/engine/constants';
import { matchTransferManager } from '../../src/sync/matchTransferManager';
import { SynchronizationManager } from '../../src/sync/synchronizationManager';
import type { SyncTransport } from '../../src/sync/localSyncPlugin';
import type { SyncEnvelope } from '../../src/sync/types';
import { decodePairingPayload, encodePairingPayload } from '../../src/sync/qrCodec';

describe('Phase 5 Offline Device-to-Device Sync & Match Transfer', () => {
  beforeEach(async () => {
    await createInMemoryTestDatabase();
  });

  async function buildLiveMatch(ownerDeviceId: string) {
    const tA = await teamRepo.createTeam({ name: 'Alpha', shortName: 'ALP', color: '#06472d' });
    const tB = await teamRepo.createTeam({ name: 'Beta', shortName: 'BET', color: '#0b1220' });
    const aPlayers = [];
    const bPlayers = [];
    for (let i = 1; i <= 4; i += 1) {
      aPlayers.push(
        await playerRepo.createPlayer({
          fullName: `Alpha ${i}`,
          jerseyNumber: i,
          battingStyle: 'right_hand',
          bowlingStyle: 'right_arm_medium',
          playingRole: 'all_rounder',
          teamId: tA.id,
        })
      );
      bPlayers.push(
        await playerRepo.createPlayer({
          fullName: `Beta ${i}`,
          jerseyNumber: 10 + i,
          battingStyle: 'left_hand',
          bowlingStyle: 'left_arm_fast',
          playingRole: 'all_rounder',
          teamId: tB.id,
        })
      );
    }

    const created = await matchRepo.createMatch({
      title: 'ALP vs BET',
      matchDate: '2026-12-04',
      venue: 'Sync Oval',
      format: 'T10',
      oversPerInnings: 10,
      ballType: 'leather_white',
      matchType: 'friendly',
      rules: createRulesPreset('T10', 4),
      ownerDeviceId,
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

    return matchRepo.setupTossAndStartInnings({
      matchId: created.match.id,
      tossWinnerTeamId: tA.id,
      tossDecision: 'bat',
      openingStrikerId: aPlayers[0].id,
      openingNonStrikerId: aPlayers[1].id,
      openingBowlerId: bPlayers[0].id,
    });
  }

  it('deduplicates duplicate sync events, handles reconnect catch-up, and rejects non-owner writes', async () => {
    const bundle = await buildLiveMatch('device-scorer-A');
    const innId = bundle.innings[0].id;
    const s0 = computeAllInningsStates(bundle)[0];

    // Record 2 balls on scorer device A
    let updated = await scoringRepo.recordBall(bundle.match.id, innId, {
      strikerId: s0.strikerId!,
      nonStrikerId: s0.nonStrikerId!,
      bowlerId: s0.currentBowlerId!,
      batRuns: 4,
      extraType: 'none',
    });
    const s1 = computeAllInningsStates(updated)[0];
    updated = await scoringRepo.recordBall(bundle.match.id, innId, {
      strikerId: s1.strikerId!,
      nonStrikerId: s1.nonStrikerId!,
      bowlerId: s1.currentBowlerId!,
      batRuns: 6,
      extraType: 'none',
    });

    // Switch to clean Device B SQLite DB to simulate second mobile device!
    await createInMemoryTestDatabase();

    const sentEnvelopes: SyncEnvelope[] = [];
    const mockTransport: SyncTransport = {
      transportKind: 'lan-ws',
      startHost: async (_m, port = 8765) => ({ host: '192.168.1.50', port, transport: 'lan-ws' }),
      connectClient: async () => {},
      send: async (env) => {
        sentEnvelopes.push(env);
      },
      onMessage: () => () => {},
      close: async () => {},
    };

    const viewerSync = new SynchronizationManager(mockTransport);
    viewerSync.setDeviceIdentity('device-viewer-B', 'Viewer Phone');

    // QR payload round-trip
    const qrRaw = encodePairingPayload({
      v: 1,
      matchId: updated.match.id,
      matchTitle: updated.match.title,
      host: '192.168.1.50',
      port: 8765,
      pin: '654321',
      hostDeviceId: 'device-scorer-A',
      hostDeviceName: 'Scorer Phone',
      transport: 'lan-ws',
    });
    const decoded = decodePairingPayload(qrRaw);
    await viewerSync.joinAsViewer(decoded);

    const envSnapshot: SyncEnvelope = {
      eventId: 'evt-snap-1',
      matchId: updated.match.id,
      sequenceNo: updated.deliveries.length,
      syncVersion: updated.match.syncVersion,
      sourceDeviceId: 'device-scorer-A',
      sourceDeviceName: 'Scorer Phone',
      type: 'MATCH_SNAPSHOT',
      timestamp: new Date().toISOString(),
      payload: { bundle: updated },
    };

    // First delivery applies cleanly
    const res1 = await viewerSync.handleIncomingEnvelope(envSnapshot);
    expect(res1.applied).toBe(true);
    const localB = await matchRepo.getFullMatchBundle(updated.match.id);
    expect(computeAllInningsStates(localB!)[0].totalRuns).toBe(10);

    // Duplicate delivery of exact same eventId MUST be ignored idempotently
    const resDup = await viewerSync.handleIncomingEnvelope(envSnapshot);
    expect(resDup.applied).toBe(false);
    expect(resDup.duplicate).toBe(true);

    // Unauthorized write from rogue device C (not ownerDeviceId) MUST be rejected!
    const rogueRes = await viewerSync.handleIncomingEnvelope({
      eventId: 'evt-rogue-1',
      matchId: updated.match.id,
      sequenceNo: 99,
      syncVersion: 999,
      sourceDeviceId: 'rogue-device-C',
      sourceDeviceName: 'Rogue',
      type: 'SYNC_EVENT',
      timestamp: new Date().toISOString(),
      payload: { bundle: updated },
    });
    expect(rogueRes.applied).toBe(false);

    // Simulate connection loss & reconnect catch-up
    viewerSync.simulateConnectionDrop();
    expect(viewerSync.getState().connectionStatus).toBe('disconnected');
    await viewerSync.reconnectViewer();
    expect(sentEnvelopes.some((e) => e.type === 'SYNC_RESUME')).toBe(true);

    // Ownership transfer from device-scorer-A -> device-viewer-B
    await viewerSync.handleIncomingEnvelope({
      eventId: 'evt-xfer-1',
      matchId: updated.match.id,
      sequenceNo: updated.deliveries.length,
      syncVersion: updated.match.syncVersion + 1,
      sourceDeviceId: 'device-scorer-A',
      sourceDeviceName: 'Scorer Phone',
      type: 'TRANSFER_OWNERSHIP',
      timestamp: new Date().toISOString(),
      payload: {
        targetDeviceId: 'device-viewer-B',
        bundle: {
          ...updated,
          match: {
            ...updated.match,
            ownerDeviceId: 'device-viewer-B',
            syncVersion: updated.match.syncVersion + 1,
          },
        },
      },
    });
    expect(viewerSync.getState().mode).toBe('hosting');
    const afterTransfer = await matchRepo.getFullMatchBundle(updated.match.id);
    expect(afterTransfer?.match.ownerDeviceId).toBe('device-viewer-B');
    expect((await syncRepo.listSyncEvents(updated.match.id)).length).toBeGreaterThanOrEqual(2);
  });

  it('exports checksummed match JSON package and transfers match to a second device to continue scoring', async () => {
    const bundle = await buildLiveMatch('device-A');
    const innId = bundle.innings[0].id;
    const s = computeAllInningsStates(bundle)[0];
    await scoringRepo.recordBall(bundle.match.id, innId, {
      strikerId: s.strikerId!,
      nonStrikerId: s.nonStrikerId!,
      bowlerId: s.currentBowlerId!,
      batRuns: 3,
      extraType: 'none',
    });

    const pkg = await matchTransferManager.exportMatchPackage(bundle.match.id, 'device-A');
    const pkgJson = JSON.stringify(pkg);

    // Reset to brand new device-B SQLite DB
    await createInMemoryTestDatabase();

    const imported = await matchTransferManager.importMatchPackage(pkgJson, 'device-B', true);
    expect(imported.matchId).toBe(bundle.match.id);

    const restored = await matchRepo.getFullMatchBundle(bundle.match.id);
    expect(restored?.match.ownerDeviceId).toBe('device-B');
    const stateB = computeAllInningsStates(restored!)[0];
    expect(stateB.totalRuns).toBe(3);

    // Continue scoring on device B!
    await scoringRepo.recordBall(bundle.match.id, innId, {
      strikerId: stateB.strikerId!,
      nonStrikerId: stateB.nonStrikerId!,
      bowlerId: stateB.currentBowlerId!,
      batRuns: 4,
      extraType: 'none',
    });

    const afterContinue = await matchRepo.getFullMatchBundle(bundle.match.id);
    expect(computeAllInningsStates(afterContinue!)[0].totalRuns).toBe(7);
  });
});

