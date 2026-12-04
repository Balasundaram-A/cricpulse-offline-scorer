import {
  BallType,
  BattingStyle,
  BowlingStyle,
  DismissalType,
  ExtraType,
  InningsEventKind,
  InningsStatus,
  MatchFormat,
  MatchResultType,
  MatchRules,
  MatchStatus,
  MatchType,
  PlayingRole,
  TeamSide,
  TossDecision,
} from '../engine/types';

export interface TeamRecord {
  id: string;
  name: string;
  shortName: string;
  color: string;
  logoData: string | null;
  homeGround: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlayerRecord {
  id: string;
  fullName: string;
  profileImage: string | null;
  jerseyNumber: number | null;
  battingStyle: BattingStyle;
  bowlingStyle: BowlingStyle;
  playingRole: PlayingRole;
  dateOfBirth: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeamPlayerRecord {
  id: string;
  teamId: string;
  playerId: string;
  isActive: boolean;
  isPlayingXiDefault: boolean;
  roleTag: string | null;
  joinedAt: string;
}

export interface TeamWithRoster extends TeamRecord {
  players: Array<PlayerRecord & { teamPlayerId: string; isPlayingXiDefault: boolean; roleTag: string | null }>;
}

export interface MatchRecord {
  id: string;
  title: string;
  tournamentName: string | null;
  matchDate: string;
  venue: string;
  format: MatchFormat;
  oversPerInnings: number | null;
  ballType: BallType;
  matchType: MatchType;
  status: MatchStatus;
  rules: MatchRules;
  tossWinnerTeamId: string | null;
  tossDecision: TossDecision | null;
  currentInningsNumber: number;
  ownerDeviceId: string;
  syncVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface MatchTeamRecord {
  id: string;
  matchId: string;
  teamId: string;
  side: TeamSide;
  teamNameSnapshot: string;
  shortNameSnapshot: string;
  colorSnapshot: string;
  captainPlayerId: string | null;
  wicketkeeperPlayerId: string | null;
  squadSize: number;
  playingCount: number;
}

export interface MatchPlayerRecord {
  id: string;
  matchId: string;
  matchTeamId: string;
  playerId: string;
  side: TeamSide;
  fullNameSnapshot: string;
  jerseyNumberSnapshot: number | null;
  battingStyleSnapshot: BattingStyle;
  bowlingStyleSnapshot: BowlingStyle;
  playingRoleSnapshot: PlayingRole;
  isPlaying: boolean;
  isSubstitute: boolean;
  battingOrderHint: number | null;
}

export interface InningsRecord {
  id: string;
  matchId: string;
  inningsNumber: number;
  battingSide: TeamSide;
  bowlingSide: TeamSide;
  battingTeamId: string;
  bowlingTeamId: string;
  inningsType: 'regular' | 'super_over';
  superOverNumber: number;
  status: InningsStatus;
  targetRuns: number | null;
  revisedTargetRuns: number | null;
  revisedOvers: number | null;
  isFollowOn: boolean;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryRowRecord {
  id: string;
  matchId: string;
  inningsId: string;
  sequenceNo: number;
  eventKind: InningsEventKind;
  overNumber: number;
  ballInOver: number;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  batRuns: number;
  extraType: ExtraType;
  extraRuns: number;
  penaltyRuns: number;
  penaltyAwardedTo: 'batting' | 'bowling' | null;
  totalRuns: number;
  isLegalDelivery: boolean;
  isFreeHit: boolean;
  isBoundary: boolean;
  strikeRotated: boolean;
  isBallReplaced: boolean;
  notes: string | null;
  payloadJson: string | null;
  isVoided: boolean;
  timestamp: string;
  updatedAt: string;
}

export interface WicketRowRecord {
  id: string;
  matchId: string;
  inningsId: string;
  deliveryId: string;
  sequenceNo: number;
  dismissedPlayerId: string;
  dismissalType: DismissalType;
  bowlerId: string | null;
  fielderId: string | null;
  isBowlerWicket: boolean;
  newBatterId: string | null;
  runsCompleted: number;
  battersCrossed: boolean;
  teamScoreAtFall: number;
  wicketNumber: number;
  overBallLabel: string;
  timestamp: string;
}

export interface InterruptionRowRecord {
  id: string;
  matchId: string;
  inningsId: string;
  sequenceNo: number;
  reason: string;
  oversLost: number;
  originalOvers: number;
  revisedOvers: number;
  resourcesBefore: number;
  resourcesAfter: number;
  calculatedTarget: number | null;
  externalOfficialTarget: number | null;
  isExternalOverride: boolean;
  notes: string | null;
  timestamp: string;
}

export interface MatchResultRowRecord {
  id: string;
  matchId: string;
  winnerTeamId: string | null;
  winnerSide: TeamSide | null;
  resultType: MatchResultType;
  marginRuns: number | null;
  marginWickets: number | null;
  summaryText: string;
  isManualOverride: boolean;
  overrideReason: string | null;
  manOfTheMatchPlayerId: string | null;
  decidedAt: string;
}

export interface SyncDeviceRecord {
  id: string;
  deviceId: string;
  deviceName: string;
  role: 'scorer' | 'viewer';
  lastHost: string | null;
  lastPort: number | null;
  connectionStatus: 'connected' | 'disconnected' | 'paired';
  lastSyncedAt: string | null;
  createdAt: string;
}

export interface SyncEventRecord {
  id: string;
  eventId: string;
  matchId: string;
  sequenceNo: number;
  sourceDeviceId: string;
  eventType: string;
  payloadJson: string;
  createdAt: string;
  appliedAt: string;
}

export interface FullMatchBundle {
  match: MatchRecord;
  teams: MatchTeamRecord[];
  players: MatchPlayerRecord[];
  innings: InningsRecord[];
  deliveries: DeliveryRowRecord[];
  wickets: WicketRowRecord[];
  interruptions: InterruptionRowRecord[];
  result: MatchResultRowRecord | null;
}

