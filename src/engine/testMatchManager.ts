import type { InningsState, MatchRules, TeamSide, TestFollowOnAnalysis } from './types';

export function analyzeTestMatchLead(params: {
  inningsStates: InningsState[];
  teamAName: string;
  teamBName: string;
}): {
  teamATotal: number;
  teamBTotal: number;
  leadText: string;
  leadingSide: TeamSide | null;
  leadRuns: number;
} {
  const { inningsStates, teamAName, teamBName } = params;
  const reg = inningsStates.filter((i) => i.inningsType === 'regular');
  const teamATotal = reg.filter((i) => i.battingSide === 'A').reduce((s, i) => s + i.totalRuns, 0);
  const teamBTotal = reg.filter((i) => i.battingSide === 'B').reduce((s, i) => s + i.totalRuns, 0);

  if (teamATotal === teamBTotal) {
    return { teamATotal, teamBTotal, leadText: 'Scores are level', leadingSide: null, leadRuns: 0 };
  }

  const leadingSide: TeamSide = teamATotal > teamBTotal ? 'A' : 'B';
  const leadRuns = Math.abs(teamATotal - teamBTotal);
  const leaderName = leadingSide === 'A' ? teamAName : teamBName;

  const active = reg[reg.length - 1];
  if (active && active.status === 'in_progress') {
    const activeName = active.battingSide === 'A' ? teamAName : teamBName;
    if (active.battingSide === leadingSide) {
      return {
        teamATotal,
        teamBTotal,
        leadText: `${activeName} lead by ${leadRuns} run${leadRuns === 1 ? '' : 's'}`,
        leadingSide,
        leadRuns,
      };
    }
    return {
      teamATotal,
      teamBTotal,
      leadText: `${activeName} trail by ${leadRuns} run${leadRuns === 1 ? '' : 's'}`,
      leadingSide,
      leadRuns,
    };
  }

  return {
    teamATotal,
    teamBTotal,
    leadText: `${leaderName} lead by ${leadRuns} run${leadRuns === 1 ? '' : 's'}`,
    leadingSide,
    leadRuns,
  };
}

export function evaluateFollowOn(params: {
  inningsStates: InningsState[];
  rules: MatchRules;
}): TestFollowOnAnalysis {
  const { inningsStates, rules } = params;
  const requiredMargin = rules.followOnMargin ?? 200;
  const reg = inningsStates.filter((i) => i.inningsType === 'regular');

  if (rules.numberOfInnings !== 4 || reg.length !== 2) {
    return {
      canEnforceFollowOn: false,
      teamALead: 0,
      teamBDeficit: 0,
      requiredMargin,
      message: 'Follow-on is evaluated only after the 2nd innings of a 4-innings match.',
    };
  }

  const inn1 = reg[0];
  const inn2 = reg[1];
  const lead = inn1.totalRuns - inn2.totalRuns;
  const inn2Done = inn2.status === 'completed' || inn2.status === 'declared' || inn2.status === 'forfeited';

  const canEnforceFollowOn = inn2Done && lead >= requiredMargin;
  return {
    canEnforceFollowOn,
    teamALead: lead,
    teamBDeficit: Math.max(0, lead),
    requiredMargin,
    message: canEnforceFollowOn
      ? `Follow-on eligible: lead of ${lead} runs meets minimum margin of ${requiredMargin}.`
      : `Follow-on not eligible: lead is ${lead} runs (requires ${requiredMargin}).`,
  };
}

