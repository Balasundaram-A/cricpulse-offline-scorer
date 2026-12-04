import type { FullMatchBundle } from '../db/types';
import { computeAllInningsStates } from '../db/repositories/scoringRepo';
import { formatOvers } from '../utils/formatters';

export interface PlayerCareerStats {
  playerId: string;
  matchesPlayed: number;
  inningsBatted: number;
  notOuts: number;
  runs: number;
  ballsFaced: number;
  battingAverage: number;
  strikeRate: number;
  highestScore: number;
  highestScoreNotOut: boolean;
  fifties: number;
  hundreds: number;
  fours: number;
  sixes: number;
  inningsBowled: number;
  ballsBowled: number;
  oversDisplay: string;
  runsConceded: number;
  wickets: number;
  bowlingAverage: number;
  economy: number;
  bestBowling: string;
  bestBowlingWickets: number;
  bestBowlingRuns: number;
  fiveWicketHauls: number;
  recentMatches: Array<{
    matchId: string;
    matchTitle: string;
    date: string;
    format: string;
    batRuns: number | null;
    batBalls: number | null;
    bowlWickets: number | null;
    bowlRuns: number | null;
  }>;
}

export interface TeamCareerStats {
  teamId: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  ties: number;
  noResults: number;
  winPercentage: number;
  highestScore: string;
  highestScoreRuns: number;
  lowestScore: string;
  lowestScoreRuns: number | null;
  tournamentPerformance: Array<{
    tournament: string;
    played: number;
    won: number;
    lost: number;
    tied: number;
  }>;
}

export function calculatePlayerCareerStats(
  playerId: string,
  matches: FullMatchBundle[]
): PlayerCareerStats {
  let matchesPlayed = 0;
  let inningsBatted = 0;
  let notOuts = 0;
  let runs = 0;
  let ballsFaced = 0;
  let highestScore = 0;
  let highestScoreNotOut = false;
  let fifties = 0;
  let hundreds = 0;
  let fours = 0;
  let sixes = 0;

  let inningsBowled = 0;
  let ballsBowled = 0;
  let runsConceded = 0;
  let wickets = 0;
  let bestWkts = 0;
  let bestRuns = 9999;
  let fiveWicketHauls = 0;

  const recentMatches: PlayerCareerStats['recentMatches'] = [];

  for (const bundle of matches) {
    const participated = bundle.players.some((p) => p.playerId === playerId && p.isPlaying);
    if (!participated) continue;
    matchesPlayed += 1;

    const states = computeAllInningsStates(bundle).filter((s) => s.inningsType === 'regular');
    let matchBatRuns: number | null = null;
    let matchBatBalls: number | null = null;
    let matchBowlWkts: number | null = null;
    let matchBowlRuns: number | null = null;

    for (const st of states) {
      const bat = st.battingCard.find((b) => b.playerId === playerId && b.status !== 'dnb');
      if (bat) {
        inningsBatted += 1;
        const isNotOut = bat.status === 'batting' || bat.status === 'retired_hurt';
        if (isNotOut) notOuts += 1;
        runs += bat.runs;
        ballsFaced += bat.ballsFaced;
        fours += bat.fours;
        sixes += bat.sixes;
        if (bat.runs >= 100) hundreds += 1;
        else if (bat.runs >= 50) fifties += 1;

        if (bat.runs > highestScore || (bat.runs === highestScore && isNotOut && !highestScoreNotOut)) {
          highestScore = bat.runs;
          highestScoreNotOut = isNotOut;
        }
        matchBatRuns = (matchBatRuns ?? 0) + bat.runs;
        matchBatBalls = (matchBatBalls ?? 0) + bat.ballsFaced;
      }

      const bowl = st.bowlingCard.find((b) => b.playerId === playerId);
      if (bowl && (bowl.legalBalls > 0 || bowl.wides > 0 || bowl.noBalls > 0)) {
        inningsBowled += 1;
        ballsBowled += bowl.legalBalls;
        runsConceded += bowl.runsConceded;
        wickets += bowl.wickets;
        if (bowl.wickets >= 5) fiveWicketHauls += 1;

        if (bowl.wickets > bestWkts || (bowl.wickets === bestWkts && bowl.runsConceded < bestRuns)) {
          bestWkts = bowl.wickets;
          bestRuns = bowl.runsConceded;
        }
        matchBowlWkts = (matchBowlWkts ?? 0) + bowl.wickets;
        matchBowlRuns = (matchBowlRuns ?? 0) + bowl.runsConceded;
      }
    }

    recentMatches.push({
      matchId: bundle.match.id,
      matchTitle: bundle.match.title,
      date: bundle.match.matchDate,
      format: bundle.match.format,
      batRuns: matchBatRuns,
      batBalls: matchBatBalls,
      bowlWickets: matchBowlWkts,
      bowlRuns: matchBowlRuns,
    });
  }

  const dismissals = Math.max(0, inningsBatted - notOuts);
  const battingAverage = dismissals > 0 ? Number((runs / dismissals).toFixed(2)) : runs;
  const strikeRate = ballsFaced > 0 ? Number(((runs * 100) / ballsFaced).toFixed(2)) : 0;
  const bowlingAverage = wickets > 0 ? Number((runsConceded / wickets).toFixed(2)) : 0;
  const economy = ballsBowled > 0 ? Number(((runsConceded * 6) / ballsBowled).toFixed(2)) : 0;
  const bestBowling = inningsBowled > 0 ? `${bestWkts}/${bestRuns === 9999 ? 0 : bestRuns}` : '-';

  return {
    playerId,
    matchesPlayed,
    inningsBatted,
    notOuts,
    runs,
    ballsFaced,
    battingAverage,
    strikeRate,
    highestScore,
    highestScoreNotOut,
    fifties,
    hundreds,
    fours,
    sixes,
    inningsBowled,
    ballsBowled,
    oversDisplay: formatOvers(ballsBowled, 6),
    runsConceded,
    wickets,
    bowlingAverage,
    economy,
    bestBowling,
    bestBowlingWickets: bestWkts,
    bestBowlingRuns: bestRuns === 9999 ? 0 : bestRuns,
    fiveWicketHauls,
    recentMatches: recentMatches.slice(0, 10),
  };
}

export function calculateTeamStats(teamId: string, matches: FullMatchBundle[]): TeamCareerStats {
  let matchesPlayed = 0;
  let wins = 0;
  let losses = 0;
  let ties = 0;
  let noResults = 0;

  let highestRuns = -1;
  let highestScore = '-';
  let lowestRuns: number | null = null;
  let lowestScore = '-';

  const tourneyMap = new Map<string, { played: number; won: number; lost: number; tied: number }>();

  for (const bundle of matches) {
    const teamSideObj = bundle.teams.find((t) => t.teamId === teamId);
    if (!teamSideObj) continue;
    if (bundle.match.status === 'upcoming') continue;

    matchesPlayed += 1;
    const tName = bundle.match.tournamentName || 'Friendly & Bilateral';
    const tStats = tourneyMap.get(tName) ?? { played: 0, won: 0, lost: 0, tied: 0 };
    tStats.played += 1;

    if (bundle.result) {
      if (bundle.result.winnerTeamId === teamId) {
        wins += 1;
        tStats.won += 1;
      } else if (bundle.result.resultType === 'tied') {
        ties += 1;
        tStats.tied += 1;
      } else if (
        bundle.result.resultType === 'no_result' ||
        bundle.result.resultType === 'abandoned' ||
        bundle.result.resultType === 'drawn'
      ) {
        noResults += 1;
      } else if (bundle.result.winnerTeamId) {
        losses += 1;
        tStats.lost += 1;
      }
    }
    tourneyMap.set(tName, tStats);

    const states = computeAllInningsStates(bundle).filter(
      (s) => s.inningsType === 'regular' && s.battingTeamId === teamId && (s.legalBalls > 0 || s.totalRuns > 0)
    );
    for (const st of states) {
      const label = `${st.totalRuns}/${st.wickets}`;
      if (st.totalRuns > highestRuns) {
        highestRuns = st.totalRuns;
        highestScore = label;
      }
      if ((st.status === 'completed' || st.status === 'declared') && (lowestRuns === null || st.totalRuns < lowestRuns)) {
        lowestRuns = st.totalRuns;
        lowestScore = label;
      }
    }
  }

  const decided = wins + losses + ties;
  const winPercentage = decided > 0 ? Number(((wins * 100) / decided).toFixed(1)) : 0;

  return {
    teamId,
    matchesPlayed,
    wins,
    losses,
    ties,
    noResults,
    winPercentage,
    highestScore,
    highestScoreRuns: Math.max(0, highestRuns),
    lowestScore,
    lowestScoreRuns: lowestRuns,
    tournamentPerformance: Array.from(tourneyMap.entries()).map(([tournament, s]) => ({
      tournament,
      ...s,
    })),
  };
}

