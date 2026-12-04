import type { InningsTimelineEvent, MatchRules, PowerplayState } from './types';

export function computePowerplayState(params: {
  events: InningsTimelineEvent[];
  completedOvers: number;
  ballsInCurrentOver: number;
  rules: MatchRules;
  inningsType: 'regular' | 'super_over';
}): PowerplayState {
  const { events, completedOvers, ballsInCurrentOver, rules, inningsType } = params;

  if (inningsType === 'super_over' || rules.powerplays.length === 0) {
    return {
      activePeriod: null,
      powerplayRuns: 0,
      powerplayWickets: 0,
      oversRemainingInPowerplay: 0,
      ballsRemainingInPowerplay: 0,
      periodsSummary: [],
    };
  }

  const current1BasedOver = completedOvers + 1;
  const activePeriod =
    rules.powerplays.find((pp) => current1BasedOver >= pp.startOver && current1BasedOver <= pp.endOver) ?? null;

  const periodsSummary = rules.powerplays.map((period) => {
    let runs = 0;
    let wickets = 0;
    for (const ev of events) {
      if (ev.isVoided) continue;
      if (ev.eventKind !== 'delivery' && ev.eventKind !== 'penalty') continue;
      const ev1BasedOver = ev.overNumber + 1;
      if (ev1BasedOver >= period.startOver && ev1BasedOver <= period.endOver) {
        if (ev.penaltyAwardedTo !== 'bowling') {
          runs += ev.totalRuns;
        }
        if (ev.wicket) {
          wickets += 1;
        }
      }
    }
    const isActive = activePeriod?.id === period.id;
    const isCompleted = completedOvers >= period.endOver;
    return {
      period,
      runs,
      wickets,
      isCompleted,
      isActive,
    };
  });

  let powerplayRuns = 0;
  let powerplayWickets = 0;
  let oversRemainingInPowerplay = 0;
  let ballsRemainingInPowerplay = 0;

  if (activePeriod) {
    const activeSummary = periodsSummary.find((p) => p.period.id === activePeriod.id);
    powerplayRuns = activeSummary?.runs ?? 0;
    powerplayWickets = activeSummary?.wickets ?? 0;
    const totalBallsPlayedInInnings = completedOvers * rules.ballsPerOver + ballsInCurrentOver;
    const periodEndBalls = activePeriod.endOver * rules.ballsPerOver;
    ballsRemainingInPowerplay = Math.max(0, periodEndBalls - totalBallsPlayedInInnings);
    oversRemainingInPowerplay = Number((ballsRemainingInPowerplay / rules.ballsPerOver).toFixed(1));
  }

  return {
    activePeriod,
    powerplayRuns,
    powerplayWickets,
    oversRemainingInPowerplay,
    ballsRemainingInPowerplay,
    periodsSummary,
  };
}

