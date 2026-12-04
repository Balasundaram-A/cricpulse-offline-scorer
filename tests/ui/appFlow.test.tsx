import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createInMemoryTestDatabase } from '../../src/db/adapter';
import { seedSampleTeamsIfEmpty } from '../../src/db/seedData';
import { settingsRepo } from '../../src/db/repositories/settingsRepo';
import { teamRepo } from '../../src/db/repositories/teamRepo';
import { matchRepo } from '../../src/db/repositories/matchRepo';
import { createRulesPreset } from '../../src/engine/constants';
import { useAppStore } from '../../src/store/useAppStore';
import { useTeamStore } from '../../src/store/useTeamStore';
import { usePlayerStore } from '../../src/store/usePlayerStore';
import { useMatchStore } from '../../src/store/useMatchStore';
import App from '../../src/App';

describe('Phase 7 UI Flow & End-to-End Scoring Verification', () => {
  beforeEach(async () => {
    await createInMemoryTestDatabase();
    await seedSampleTeamsIfEmpty();
    await settingsRepo.set('onboarding_completed', 'true');
    useAppStore.setState({
      ready: false,
      showSplash: false,
      activeTab: 'home',
      routeStack: [{ name: 'home' }],
    });
  });

  it('renders Home dashboard, starts a live match, scores deliveries via one-handed keypad, and undoes accurately', async () => {
    const teams = await teamRepo.listTeamsWithRoster();
    const created = await matchRepo.createMatch({
      title: 'EMS vs ROM UI Test',
      matchDate: '2026-12-04',
      venue: 'Test Turf',
      format: 'T20',
      oversPerInnings: 20,
      ballType: 'leather_white',
      matchType: 'friendly',
      rules: createRulesPreset('T20', 11),
      ownerDeviceId: (await settingsRepo.getAll()).deviceId,
      teamA: {
        teamId: teams[0].id,
        teamName: teams[0].name,
        shortName: teams[0].shortName,
        color: teams[0].color,
        captainPlayerId: teams[0].players[0].id,
        wicketkeeperPlayerId: teams[0].players[2].id,
        players: teams[0].players.map((p, idx) => ({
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
        teamId: teams[1].id,
        teamName: teams[1].name,
        shortName: teams[1].shortName,
        color: teams[1].color,
        captainPlayerId: teams[1].players[0].id,
        wicketkeeperPlayerId: teams[1].players[1].id,
        players: teams[1].players.map((p, idx) => ({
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

    await matchRepo.setupTossAndStartInnings({
      matchId: created.match.id,
      tossWinnerTeamId: teams[0].id,
      tossDecision: 'bat',
      openingStrikerId: teams[0].players[0].id,
      openingNonStrikerId: teams[0].players[1].id,
      openingBowlerId: teams[1].players[6].id,
    });

    await useTeamStore.getState().loadTeams();
    await usePlayerStore.getState().loadPlayers();
    await useMatchStore.getState().loadMatches();

    render(<App />);

    // Home screen should show Continue Live Match
    await waitFor(() => {
      expect(screen.getByText(/Continue Live Match/i)).toBeInTheDocument();
    });

    // Click live match card to enter Live Scoring
    fireEvent.click(screen.getByText(/LIVE • T20/i));

    await waitFor(() => {
      expect(screen.getByText('0/0')).toBeInTheDocument();
    });

    // Score a 4 and a 6 via the one-handed scoring buttons
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    await waitFor(() => {
      expect(screen.getByText('4/0')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '6' }));
    await waitFor(() => {
      expect(screen.getByText('10/0')).toBeInTheDocument();
    });

    // Open Undo dialog & confirm undo -> reverts back to 4/0
    fireEvent.click(screen.getByRole('button', { name: /Undo/i }));
    await waitFor(() => {
      expect(screen.getByText(/Undo Last Ball\?/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Undo Ball/i }));

    await waitFor(() => {
      expect(screen.getByText('4/0')).toBeInTheDocument();
    });
  }, 20000);

  it('auto-refreshes Home immediately after match completion and limits Home Recent Matches to 2 with View More linking to Matches page', async () => {
    const teams = await teamRepo.listTeamsWithRoster();
    const deviceId = (await settingsRepo.getAll()).deviceId;
    const makeFinishedOrLiveMatch = async (title: string, finishImmediately: boolean) => {
      const m = await matchRepo.createMatch({
        title,
        matchDate: '2026-12-04',
        venue: 'Turf',
        format: 'CUSTOM',
        oversPerInnings: 1,
        ballType: 'leather_white',
        matchType: 'friendly',
        rules: createRulesPreset('CUSTOM', 4, 1),
        ownerDeviceId: deviceId,
        teamA: {
          teamId: teams[0].id,
          teamName: teams[0].name,
          shortName: teams[0].shortName,
          color: teams[0].color,
          captainPlayerId: teams[0].players[0].id,
          wicketkeeperPlayerId: teams[0].players[1].id,
          players: teams[0].players.slice(0, 4).map((p, idx) => ({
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
          teamId: teams[1].id,
          teamName: teams[1].name,
          shortName: teams[1].shortName,
          color: teams[1].color,
          captainPlayerId: teams[1].players[0].id,
          wicketkeeperPlayerId: teams[1].players[1].id,
          players: teams[1].players.slice(0, 4).map((p, idx) => ({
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
      await matchRepo.setupTossAndStartInnings({
        matchId: m.match.id,
        tossWinnerTeamId: teams[0].id,
        tossDecision: 'bat',
        openingStrikerId: teams[0].players[0].id,
        openingNonStrikerId: teams[0].players[1].id,
        openingBowlerId: teams[1].players[3].id,
      });
      if (finishImmediately) {
        await matchRepo.abandonMatch(m.match.id, `${title} finished`);
      }
      return m.match.id;
    };

    await makeFinishedOrLiveMatch('Match One', true);
    await makeFinishedOrLiveMatch('Match Two', true);
    const liveId = await makeFinishedOrLiveMatch('Match Three', false);

    await useTeamStore.getState().loadTeams();
    await usePlayerStore.getState().loadPlayers();
    await useMatchStore.getState().loadMatches();

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Continue Live Match/i)).toBeInTheDocument();
    });

    // Click live match -> go to Live Scoring -> declare / end -> verify Home auto-updates without reload!
    fireEvent.click(screen.getByText(/LIVE • CUSTOM/i));
    await waitFor(() => {
      expect(screen.getByText('0/0')).toBeInTheDocument();
    });

    // Abandon match via store action / declare & go back to Home
    const { useLiveScoringStore } = await import('../../src/store/useLiveScoringStore');
    await useLiveScoringStore.getState().declareInnings();
    await useLiveScoringStore.getState().startNextInnings({
      battingSide: 'B',
      bowlingSide: 'A',
      openingStrikerId: teams[1].players[0].id,
      openingNonStrikerId: teams[1].players[1].id,
      openingBowlerId: teams[0].players[3].id,
    });
    await useLiveScoringStore.getState().recordBall({
      strikerId: teams[1].players[0].id,
      nonStrikerId: teams[1].players[1].id,
      bowlerId: teams[0].players[3].id,
      batRuns: 4,
      extraType: 'none',
    });

    // Navigate back to Home using Back button (no browser reload!)
    fireEvent.click(screen.getByRole('button', { name: /Go back/i }));

    // Home must automatically update: NO Continue Live Match, 2 recent matches shown, + View 1 More Match button!
    await waitFor(() => {
      expect(screen.queryByText(/Continue Live Match/i)).not.toBeInTheDocument();
      expect(screen.getByText(/View 1 More Match/i)).toBeInTheDocument();
    });
    expect(liveId).toBeTruthy();

    // Clicking "View 1 More Match" navigates to separate Match Center page showing all 3 matches
    fireEvent.click(screen.getByText(/View 1 More Match/i));
    await waitFor(() => {
      expect(screen.getByText(/Match Center/i)).toBeInTheDocument();
      expect(screen.getByText('Match One')).toBeInTheDocument();
      expect(screen.getByText('Match Two')).toBeInTheDocument();
      expect(screen.getByText('Match Three')).toBeInTheDocument();
    });
  }, 25000);

  it('allows clearing Custom Overs completely and blocks advancing while empty, plus displays Developed by Bala', async () => {
    await useTeamStore.getState().loadTeams();
    await usePlayerStore.getState().loadPlayers();
    await useMatchStore.getState().loadMatches();

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Developed by Bala/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Start New Match/i }));
    await waitFor(() => {
      expect(screen.getByText(/New Match Wizard/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'CUSTOM' }));
    const oversInput = screen.getByLabelText(/Custom Overs per Innings/i) as HTMLInputElement;
    expect(oversInput.value).toBe('12');

    // Clear input completely -> stays empty (does NOT snap back to 1) and disables Next button
    fireEvent.change(oversInput, { target: { value: '' } });
    expect(oversInput.value).toBe('');
    expect(screen.getByText(/Enter a valid number of overs/i)).toBeInTheDocument();
    const nextBtn = screen.getByRole('button', { name: /Select Teams & Squads/i });
    expect(nextBtn).toBeDisabled();

    // Enter valid overs -> enables Next button and advances to Step 2
    fireEvent.change(oversInput, { target: { value: '15' } });
    expect(oversInput.value).toBe('15');
    expect(nextBtn).not.toBeDisabled();
    fireEvent.click(nextBtn);

    await waitFor(() => {
      expect(screen.getByText(/Step 2 of 3/i)).toBeInTheDocument();
    });
  }, 20000);
});

