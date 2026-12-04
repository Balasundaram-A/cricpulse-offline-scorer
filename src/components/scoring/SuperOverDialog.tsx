import { useEffect, useState } from 'react';
import { Zap } from 'lucide-react';
import { BottomSheet, Button, Select } from '../ui/Primitives';
import type { FullMatchBundle } from '../../db/types';
import type { InningsState, TeamSide } from '../../engine/types';
import { getNextSuperOverSetup } from '../../engine/superOverManager';
import { toMatchPlayerSnapshots } from '../../db/repositories/scoringRepo';

export function SuperOverDialog({
  open,
  onClose,
  bundle,
  inningsStates,
  onStartSuperOver,
}: {
  open: boolean;
  onClose: () => void;
  bundle: FullMatchBundle;
  inningsStates: InningsState[];
  onStartSuperOver: (params: {
    battingSide: TeamSide;
    bowlingSide: TeamSide;
    openingStrikerId: string;
    openingNonStrikerId: string;
    openingBowlerId: string;
    inningsType: 'super_over';
    superOverNumber: number;
  }) => Promise<void>;
}) {
  const suggestion = getNextSuperOverSetup({
    inningsStates,
    superOverBallsPerInnings: bundle.match.rules.superOverBallsPerInnings,
    superOverMaxWickets: bundle.match.rules.superOverMaxWickets,
  });

  const [battingSide, setBattingSide] = useState<TeamSide>(suggestion?.firstBattingSide ?? 'B');
  const [strikerId, setStrikerId] = useState('');
  const [nonStrikerId, setNonStrikerId] = useState('');
  const [bowlerId, setBowlerId] = useState('');
  const [starting, setStarting] = useState(false);

  const bowlingSide: TeamSide = battingSide === 'A' ? 'B' : 'A';
  const snapshots = toMatchPlayerSnapshots(bundle);
  const batSquad = snapshots.filter((p) => p.side === battingSide && p.isPlaying);
  const bowlSquad = snapshots.filter((p) => p.side === bowlingSide && p.isPlaying);

  useEffect(() => {
    if (open && suggestion) {
      setBattingSide(suggestion.firstBattingSide);
    }
  }, [open, suggestion?.superOverNumber, suggestion?.firstBattingSide]);

  useEffect(() => {
    setStrikerId(batSquad[0]?.playerId ?? '');
    setNonStrikerId(batSquad[1]?.playerId ?? '');
    setBowlerId(
      bowlSquad.find((p) => p.playingRole === 'bowler' || p.playingRole === 'all_rounder')?.playerId ??
        bowlSquad[0]?.playerId ??
        ''
    );
  }, [battingSide, open]);

  if (!suggestion) return null;

  const teamA = bundle.teams.find((t) => t.side === 'A')!;
  const teamB = bundle.teams.find((t) => t.side === 'B')!;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`Super Over #${suggestion.superOverNumber}`}
      subtitle={`${suggestion.ballsPerInnings} balls • Max ${suggestion.maxWickets} wickets • Stats stored separately`}
    >
      <div className="space-y-3.5">
        <Select
          label="Super Over Batting Team"
          value={battingSide}
          onChange={(e) => setBattingSide(e.target.value as TeamSide)}
        >
          <option value="A">{teamA.teamNameSnapshot} ({teamA.shortNameSnapshot})</option>
          <option value="B">{teamB.teamNameSnapshot} ({teamB.shortNameSnapshot})</option>
        </Select>

        <Select label="Opening Striker" value={strikerId} onChange={(e) => setStrikerId(e.target.value)}>
          {batSquad.map((p) => (
            <option key={p.playerId} value={p.playerId}>
              {p.fullName}
            </option>
          ))}
        </Select>

        <Select label="Opening Non-Striker" value={nonStrikerId} onChange={(e) => setNonStrikerId(e.target.value)}>
          {batSquad.map((p) => (
            <option key={p.playerId} value={p.playerId}>
              {p.fullName}
            </option>
          ))}
        </Select>

        <Select label="Super Over Bowler" value={bowlerId} onChange={(e) => setBowlerId(e.target.value)}>
          {bowlSquad.map((p) => (
            <option key={p.playerId} value={p.playerId}>
              {p.fullName}
            </option>
          ))}
        </Select>

        <Button
          variant="accent"
          size="xl"
          className="w-full"
          disabled={starting || !strikerId || !nonStrikerId || strikerId === nonStrikerId || !bowlerId}
          onClick={async () => {
            setStarting(true);
            try {
              await onStartSuperOver({
                battingSide,
                bowlingSide,
                openingStrikerId: strikerId,
                openingNonStrikerId: nonStrikerId,
                openingBowlerId: bowlerId,
                inningsType: 'super_over',
                superOverNumber: suggestion.superOverNumber,
              });
              onClose();
            } finally {
              setStarting(false);
            }
          }}
        >
          <Zap className="w-4 h-4 fill-current" /> Start Super Over #{suggestion.superOverNumber}
        </Button>
      </div>
    </BottomSheet>
  );
}

