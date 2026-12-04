import { useEffect, useState } from 'react';
import { TopBar } from '../components/layout/TopBar';
import {
  BallByBallCommentaryView,
  BattingScorecardView,
  BowlingScorecardView,
} from '../components/scorecard/ScorecardViews';
import { EditBallDialog } from '../components/scoring/EditBallDialog';
import { matchRepo } from '../db/repositories/matchRepo';
import { computeAllInningsStates, scoringRepo, toMatchPlayerSnapshots } from '../db/repositories/scoringRepo';
import type { DeliveryRowRecord, FullMatchBundle } from '../db/types';
import { useAppStore } from '../store/useAppStore';
import { useMatchStore } from '../store/useMatchStore';

export function MatchScorecardScreen({
  matchId,
  initialTab = 'batting',
}: {
  matchId: string;
  initialTab?: 'batting' | 'bowling' | 'commentary' | 'summary';
}) {
  const goBack = useAppStore((s) => s.goBack);
  const navigate = useAppStore((s) => s.navigate);
  const settings = useAppStore((s) => s.settings);
  const showToast = useAppStore((s) => s.showToast);
  const upsertMatchBundle = useMatchStore((s) => s.upsertMatchBundle);

  const [bundle, setBundle] = useState<FullMatchBundle | null>(null);
  const [selectedInningsIdx, setSelectedInningsIdx] = useState(0);
  const [tab, setTab] = useState<'batting' | 'bowling' | 'commentary'>(
    initialTab === 'summary' ? 'batting' : initialTab
  );
  const [editingDelivery, setEditingDelivery] = useState<DeliveryRowRecord | null>(null);

  const load = async () => {
    const b = await matchRepo.getFullMatchBundle(matchId);
    if (b) {
      setBundle(b);
      upsertMatchBundle(b);
      setSelectedInningsIdx(Math.max(0, b.innings.length - 1));
    }
  };

  useEffect(() => {
    setBundle(null);
    load();
  }, [matchId]);

  if (!bundle || bundle.match.id !== matchId) {
    return (
      <div>
        <TopBar title="Scorecard" onBack={() => goBack()} />
        <div className="p-6 text-center text-xs text-slate-500">Loading scorecard...</div>
      </div>
    );
  }

  const states = computeAllInningsStates(bundle);
  const activeState = states[selectedInningsIdx] ?? states[0];
  const isOwner = bundle.match.ownerDeviceId === settings?.deviceId;
  const snapshots = toMatchPlayerSnapshots(bundle);

  return (
    <div className="pb-16">
      <TopBar title={bundle.match.title} subtitle="Match Scorecard" onBack={() => goBack()} />

      <div className="mx-auto max-w-lg p-4 space-y-3">
        {states.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {states.map((st, idx) => {
              const team = bundle.teams.find((t) => t.side === st.battingSide);
              return (
                <button
                  key={st.inningsId}
                  type="button"
                  onClick={() => setSelectedInningsIdx(idx)}
                  className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap border ${
                    selectedInningsIdx === idx
                      ? 'bg-emeraldDeep-800 text-white border-emeraldDeep-800'
                      : 'bg-white dark:bg-surface-darkCard border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {st.inningsType === 'super_over' ? `SO#${st.superOverNumber} ` : `Inn ${st.inningsNumber}: `}
                  {team?.shortNameSnapshot} {st.totalRuns}/{st.wickets}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5 bg-slate-200/70 dark:bg-navyDark-900 p-1 rounded-2xl">
          {(
            [
              ['batting', 'Batting'],
              ['bowling', 'Bowling'],
              ['commentary', 'Commentary'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-2 rounded-xl text-xs font-bold transition-colors ${
                tab === id
                  ? 'bg-white dark:bg-surface-darkCard text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeState ? (
          <>
            {tab === 'batting' && (
              <BattingScorecardView
                innings={activeState}
                onOpenPlayer={(playerId) => navigate({ name: 'player_profile', playerId })}
              />
            )}
            {tab === 'bowling' && (
              <BowlingScorecardView
                innings={activeState}
                onOpenPlayer={(playerId) => navigate({ name: 'player_profile', playerId })}
              />
            )}
            {tab === 'commentary' && (
              <BallByBallCommentaryView
                innings={activeState}
                bundle={bundle}
                canEdit={isOwner}
                onEditDelivery={(d) => setEditingDelivery(d)}
              />
            )}
          </>
        ) : (
          <div className="p-6 text-center text-xs text-slate-500">Match has not started yet.</div>
        )}
      </div>

      {activeState && (
        <EditBallDialog
          open={Boolean(editingDelivery)}
          delivery={editingDelivery}
          bowlingSquad={snapshots.filter((p) => p.side === activeState.bowlingSide)}
          onClose={() => setEditingDelivery(null)}
          onSave={async (deliveryId, patch) => {
            const updated = await scoringRepo.editDelivery(bundle.match.id, activeState.inningsId, deliveryId, patch);
            setBundle(updated);
            upsertMatchBundle(updated);
            showToast('Delivery updated & scorecard recalculated');
          }}
        />
      )}
    </div>
  );
}

