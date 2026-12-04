export type BattingStyle = 'right_hand' | 'left_hand';

export type BowlingStyle =
  | 'right_arm_fast'
  | 'right_arm_medium'
  | 'right_arm_off_spin'
  | 'right_arm_leg_spin'
  | 'left_arm_fast'
  | 'left_arm_medium'
  | 'left_arm_orthodox'
  | 'left_arm_chinaman';

export type PlayingRole = 'batsman' | 'bowler' | 'all_rounder' | 'wicketkeeper';

export type MatchFormat = 'T10' | 'T20' | 'T25' | 'T30' | 'ODI' | 'TEST' | 'CUSTOM';

export type BallType =
  | 'leather_red'
  | 'leather_white'
  | 'leather_pink'
  | 'tennis_heavy'
  | 'tennis_soft'
  | 'synthetic';

export type MatchType = 'friendly' | 'tournament' | 'league' | 'practice' | 'bilateral';

export type MatchStatus = 'upcoming' | 'live' | 'completed' | 'abandoned';

export type TossDecision = 'bat' | 'bowl';

export type TeamSide = 'A' | 'B';

export type DismissalType =
  | 'bowled'
  | 'caught'
  | 'caught_and_bowled'
  | 'lbw'
  | 'run_out'
  | 'stumped'
  | 'hit_wicket'
  | 'retired_out'
  | 'obstructing_the_field'
  | 'hit_ball_twice'
  | 'timed_out';

export type ExtraType =
  | 'none'
  | 'wide'
  | 'noball'
  | 'bye'
  | 'legbye'
  | 'noball_bye'
  | 'noball_legbye'
  | 'penalty';

export type InningsEventKind =
  | 'delivery'
  | 'retired_hurt'
  | 'retired_out'
  | 'penalty'
  | 'bowler_change'
  | 'strike_swap'
  | 'declaration'
  | 'forfeiture'
  | 'interruption';

export interface PowerplayPeriod {
  id: string;
  name: string;
  startOver: number; // 1-indexed inclusive
  endOver: number; // 1-indexed inclusive
  maxFieldersOutside?: number;
}

export interface MatchRules {
  oversPerInnings: number | null; // null = unlimited (Test)
  ballsPerOver: number;
  maxOversPerBowler: number | null;
  powerplays: PowerplayPeriod[];
  numberOfInnings: 2 | 4;
  maxWickets: number; // defaults to playingCount - 1
  widePenalty: number;
  noBallPenalty: number;
  byesEnabled: boolean;
  legByesEnabled: boolean;
  freeHitEnabled: boolean;
  lbwEnabled: boolean;
  retiredHurtAllowed: boolean;
  superOverEnabled: boolean;
  superOverMaxWickets: number;
  superOverBallsPerInnings: number;
  dlsEnabled: boolean;
  followOnMargin: number | null;
  customNotes?: string;
}

export interface MatchPlayerSnapshot {
  playerId: string;
  fullName: string;
  jerseyNumber?: number | null;
  battingStyle: BattingStyle;
  bowlingStyle: BowlingStyle;
  playingRole: PlayingRole;
  side: TeamSide;
  isPlaying: boolean;
  isSubstitute: boolean;
  isCaptain: boolean;
  isWicketkeeper: boolean;
  battingOrderHint?: number | null;
}

export interface WicketEventPayload {
  dismissalType: DismissalType;
  dismissedBatterId: string;
  fielderId?: string | null;
  newBatterId?: string | null;
  newBatterAtEnd?: 'striker' | 'non_striker';
  isBowlerWicket: boolean;
  runsCompleted?: number;
  battersCrossed?: boolean;
}

export interface InningsTimelineEvent {
  id: string;
  matchId: string;
  inningsId: string;
  sequenceNo: number;
  eventKind: InningsEventKind;
  overNumber: number; // 0-indexed completed overs before ball (e.g. 0 = 1st over)
  ballInOver: number; // 1-indexed within over for display
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  batRuns: number;
  extraType: ExtraType;
  extraRuns: number; // total extra runs added to batting team on this ball
  penaltyRuns: number;
  penaltyAwardedTo?: 'batting' | 'bowling';
  totalRuns: number;
  isLegalDelivery: boolean;
  isFreeHit: boolean;
  isBoundary: boolean;
  strikeRotated: boolean;
  isBallReplaced: boolean;
  wicket?: WicketEventPayload | null;
  notes?: string | null;
  payloadJson?: string | null;
  isVoided?: boolean;
  timestamp: string;
  updatedAt?: string;
}

export interface RecordBallInput {
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  batRuns: number;
  extraType: ExtraType;
  additionalExtraRuns?: number; // extra runs beyond base wide/noball penalty, or total bye/legbye runs
  penaltyRuns?: number;
  penaltyAwardedTo?: 'batting' | 'bowling';
  isBoundary?: boolean;
  isBallReplaced?: boolean;
  wicket?: Omit<WicketEventPayload, 'isBowlerWicket'> | null;
  notes?: string | null;
}

export interface BatterStats {
  playerId: string;
  playerName: string;
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  status: 'batting' | 'out' | 'retired_hurt' | 'dnb';
  isStriker: boolean;
  isNonStriker: boolean;
  dismissalText: string;
  dismissalType?: DismissalType;
  bowlerId?: string | null;
  fielderId?: string | null;
  battingPosition: number;
}

export interface BowlerStats {
  playerId: string;
  playerName: string;
  legalBalls: number;
  oversDisplay: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  wides: number; // wide runs conceded
  wideDeliveries: number;
  noBalls: number; // no-ball deliveries bowled
  noBallRuns: number;
  dots: number;
  foursConceded: number;
  sixesConceded: number;
}

export interface ExtrasBreakdown {
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  penalty: number;
  total: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  score: number;
  overBall: string;
  dismissedPlayerId: string;
  dismissedPlayerName: string;
  dismissalText: string;
  sequenceNo: number;
}

export interface PartnershipRecord {
  partnershipNumber: number;
  batter1Id: string;
  batter1Name: string;
  batter2Id: string;
  batter2Name: string;
  runs: number;
  balls: number;
  batter1Runs: number;
  batter1Balls: number;
  batter2Runs: number;
  batter2Balls: number;
  extras: number;
  isActive: boolean;
  endedReason: 'wicket' | 'retired_hurt' | 'innings_end' | 'active';
}

export interface OverSummary {
  overNumber: number; // 0-indexed
  displayOver: number; // 1-indexed
  bowlerId: string;
  bowlerName: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  isCompleted: boolean;
  isMaiden: boolean;
  cumulativeRuns: number;
  cumulativeWickets: number;
  balls: BallBadgeItem[];
}

export interface BallBadgeItem {
  eventId: string;
  sequenceNo: number;
  overNumber: number;
  ballInOver: number;
  label: string;
  shortLabel: string;
  totalRuns: number;
  batRuns: number;
  extraType: ExtraType;
  isLegalDelivery: boolean;
  isWicket: boolean;
  isBoundary: boolean;
  isFour: boolean;
  isSix: boolean;
  isFreeHit: boolean;
  commentary: string;
}

export interface PowerplayState {
  activePeriod: PowerplayPeriod | null;
  powerplayRuns: number;
  powerplayWickets: number;
  oversRemainingInPowerplay: number;
  ballsRemainingInPowerplay: number;
  periodsSummary: Array<{
    period: PowerplayPeriod;
    runs: number;
    wickets: number;
    isCompleted: boolean;
    isActive: boolean;
  }>;
}

export type InningsStatus = 'not_started' | 'in_progress' | 'completed' | 'declared' | 'forfeited';

export interface InningsState {
  inningsId: string;
  inningsNumber: number;
  inningsType: 'regular' | 'super_over';
  superOverNumber: number;
  battingSide: TeamSide;
  bowlingSide: TeamSide;
  battingTeamId: string;
  bowlingTeamId: string;
  status: InningsStatus;
  totalRuns: number;
  bowlingTeamPenaltyAwarded: number;
  wickets: number;
  legalBalls: number;
  completedOvers: number;
  ballsInCurrentOver: number;
  oversDisplay: string;
  maxOvers: number | null;
  maxBalls: number | null;
  maxWickets: number;
  ballsPerOver: number;
  target: number | null;
  remainingRuns: number | null;
  remainingBalls: number | null;
  currentRunRate: number;
  requiredRunRate: number | null;
  strikerId: string | null;
  nonStrikerId: string | null;
  currentBowlerId: string | null;
  previousOverBowlerId: string | null;
  needsOpeningSetup: boolean;
  needsNextBatter: boolean;
  needsNextBowler: boolean;
  isNextBallFreeHit: boolean;
  isOverJustCompleted: boolean;
  isAllOut: boolean;
  isOversCompleted: boolean;
  isTargetAchieved: boolean;
  extras: ExtrasBreakdown;
  battingCard: BatterStats[];
  bowlingCard: BowlerStats[];
  fallOfWickets: FallOfWicket[];
  partnerships: PartnershipRecord[];
  currentPartnership: PartnershipRecord | null;
  overSummaries: OverSummary[];
  lastSixBalls: BallBadgeItem[];
  currentOverBalls: BallBadgeItem[];
  powerplay: PowerplayState;
  retiredHurtPlayerIds: string[];
  outPlayerIds: string[];
  availableNextBatters: MatchPlayerSnapshot[];
  availableBowlers: Array<{
    player: MatchPlayerSnapshot;
    oversBowled: number;
    ballsBowled: number;
    canBowlNextOver: boolean;
    reasonIfDisabled?: string;
  }>;
}

export type MatchResultType =
  | 'won_by_runs'
  | 'won_by_wickets'
  | 'won_by_innings_and_runs'
  | 'tied'
  | 'drawn'
  | 'no_result'
  | 'abandoned'
  | 'super_over_win'
  | 'in_progress';

export interface MatchResultSummary {
  isDecided: boolean;
  resultType: MatchResultType;
  winnerSide: TeamSide | null;
  winnerTeamId: string | null;
  marginRuns?: number;
  marginWickets?: number;
  summaryText: string;
  needsSuperOver?: boolean;
  isManualOverride?: boolean;
  overrideReason?: string;
}

export interface DlsInterruptionInput {
  inningsNumber: 1 | 2;
  oversLost: number;
  ballsCompletedAtInterruption: number;
  wicketsLostAtInterruption: number;
  originalOvers: number;
  revisedTotalOversForInnings: number;
  g50?: number;
}

export interface DlsCalculationResult {
  method: 'dl_standard_table' | 'manual_external_override';
  resourcesTeam1Percent: number;
  resourcesTeam2Percent: number;
  parScore: number;
  revisedTarget: number;
  notes: string;
}

export interface TestFollowOnAnalysis {
  canEnforceFollowOn: boolean;
  teamALead: number;
  teamBDeficit: number;
  requiredMargin: number;
  message: string;
}

