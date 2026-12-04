import { z } from 'zod';

export const BattingStyleSchema = z.enum(['right_hand', 'left_hand']);

export const BowlingStyleSchema = z.enum([
  'right_arm_fast',
  'right_arm_medium',
  'right_arm_off_spin',
  'right_arm_leg_spin',
  'left_arm_fast',
  'left_arm_medium',
  'left_arm_orthodox',
  'left_arm_chinaman',
]);

export const PlayingRoleSchema = z.enum(['batsman', 'bowler', 'all_rounder', 'wicketkeeper']);

export const SquadExportPlayerSchema = z.object({
  id: z.string().optional(),
  fullName: z.string().min(1).max(120),
  profileImage: z.string().nullable().optional(),
  jerseyNumber: z.number().int().min(0).max(999).nullable().optional(),
  battingStyle: BattingStyleSchema,
  bowlingStyle: BowlingStyleSchema,
  playingRole: PlayingRoleSchema,
  dateOfBirth: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  isPlayingXiDefault: z.boolean().optional(),
});

export const SquadExportSchema = z.object({
  schemaVersion: z.literal(1),
  kind: z.literal('cricpulse_squad'),
  exportedAt: z.string(),
  team: z.object({
    name: z.string().min(1),
    shortName: z.string().min(1).max(6),
    color: z.string().min(4),
    homeGround: z.string().nullable().optional(),
    description: z.string().nullable().optional(),
  }),
  players: z.array(SquadExportPlayerSchema),
});

export type SquadExportPackage = z.infer<typeof SquadExportSchema>;

export const PowerplayPeriodSchema = z.object({
  id: z.string(),
  name: z.string(),
  startOver: z.number().int().min(1),
  endOver: z.number().int().min(1),
  maxFieldersOutside: z.number().int().min(0).max(11).optional(),
});

export const MatchRulesSchema = z.object({
  oversPerInnings: z.number().int().min(1).nullable(),
  ballsPerOver: z.number().int().min(1).max(12),
  maxOversPerBowler: z.number().int().min(1).nullable(),
  powerplays: z.array(PowerplayPeriodSchema),
  numberOfInnings: z.union([z.literal(2), z.literal(4)]),
  maxWickets: z.number().int().min(1).max(15),
  widePenalty: z.number().int().min(0).max(10),
  noBallPenalty: z.number().int().min(0).max(10),
  byesEnabled: z.boolean(),
  legByesEnabled: z.boolean(),
  freeHitEnabled: z.boolean(),
  lbwEnabled: z.boolean(),
  retiredHurtAllowed: z.boolean(),
  superOverEnabled: z.boolean(),
  superOverMaxWickets: z.number().int().min(1).max(10),
  superOverBallsPerInnings: z.number().int().min(1).max(12),
  dlsEnabled: z.boolean(),
  followOnMargin: z.number().int().min(1).nullable(),
  customNotes: z.string().optional(),
});

