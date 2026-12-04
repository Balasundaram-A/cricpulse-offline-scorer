import { useEffect, useMemo, useState } from 'react';
import { Filter, Plus, Trophy, Upload } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Badge, BottomSheet, Button, Card, EmptyState, Input, Select } from '../components/ui/Primitives';
import { useMatchStore } from '../store/useMatchStore';
import { useTeamStore } from '../store/useTeamStore';
import { useAppStore } from '../store/useAppStore';
import { computeAllInningsStates } from '../db/repositories/scoringRepo';
import { matchTransferManager } from '../sync/matchTransferManager';
import { formatShortDate } from '../utils/formatters';
import type { MatchStatus } from '../engine/types';

export function MatchesScreen() {
  const matches = useMatchStore((s) => s.matches);
  const loadMatches = useMatchStore((s) => s.loadMatches);
  const teams = useTeamStore((s) => s.teams);
  const navigate = useAppStore((s) => s.navigate);
  const settings = useAppStore((s) => s.settings);
  const showToast = useAppStore((s) => s.showToast);

  const [statusFilter, setStatusFilter] = useState<'all' | MatchStatus>('all');
  const [teamFilter, setTeamFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState('');
  const [tournamentFilter, setTournamentFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importJson, setImportJson] = useState('');

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const filtered = useMemo(() => {
    return matches.filter((m) => {
      if (statusFilter !== 'all' && m.match.status !== statusFilter) return false;
      if (teamFilter && !m.teams.some((t) => t.teamId === teamFilter)) return false;
      if (formatFilter && m.match.format !== formatFilter) return false;
      if (dateFilter && m.match.matchDate !== dateFilter) return false;
      if (
        tournamentFilter &&
        !(m.match.tournamentName ?? '').toLowerCase().includes(tournamentFilter.toLowerCase())
      ) {
        return false;
      }
      if (resultFilter && m.result?.resultType !== resultFilter) return false;
      return true;
    });
  }, [matches, statusFilter, teamFilter, formatFilter, tournamentFilter, dateFilter, resultFilter]);

  const handleImportMatch = async () => {
    try {
      const res = await matchTransferManager.importMatchPackage(
        importJson,
        settings?.deviceId ?? 'local-device',
        true
      );
      await loadMatches();
      setImportOpen(false);
      setImportJson('');
      showToast(`Imported match (${res.importedDeliveries} deliveries)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid match JSON');
    }
  };

  return (
    <div className="pb-24">
      <TopBar
        title="Match Center"
        subtitle={`${matches.length} stored matches`}
        rightAction={
          <div className="flex gap-1.5">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="w-3.5 h-3.5" /> Import
            </Button>
            <Button size="sm" onClick={() => navigate({ name: 'match_wizard' })}>
              <Plus className="w-3.5 h-3.5" /> New
            </Button>
          </div>
        }
      />

      <div className="mx-auto max-w-lg p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {(['all', 'live', 'upcoming', 'completed', 'abandoned'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold capitalize whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-emeraldDeep-800 text-white'
                    : 'bg-white dark:bg-surface-darkCard border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            className="p-2 rounded-xl bg-white dark:bg-surface-darkCard border border-slate-200 dark:border-slate-800 shrink-0"
            aria-label="Filter matches"
          >
            <Filter className="w-4 h-4" />
          </button>
        </div>

        {filtersOpen && (
          <Card className="p-3.5 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <Select label="Team" value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}>
                <option value="">All Teams</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
              <Select label="Format" value={formatFilter} onChange={(e) => setFormatFilter(e.target.value)}>
                <option value="">All Formats</option>
                {['T10', 'T20', 'T25', 'T30', 'ODI', 'TEST', 'CUSTOM'].map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </Select>
              <Input
                label="Date"
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
              />
              <Select label="Result Type" value={resultFilter} onChange={(e) => setResultFilter(e.target.value)}>
                <option value="">All Results</option>
                <option value="won_by_runs">Won by runs</option>
                <option value="won_by_wickets">Won by wickets</option>
                <option value="tied">Tied</option>
                <option value="drawn">Drawn</option>
                <option value="abandoned">Abandoned</option>
              </Select>
            </div>
            <Input
              label="Tournament"
              placeholder="Filter by tournament name..."
              value={tournamentFilter}
              onChange={(e) => setTournamentFilter(e.target.value)}
            />
          </Card>
        )}

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Trophy className="w-7 h-7" />}
            title="No Matches Match Filter"
            description="Create a new match or import a match package from another device."
            action={
              <Button onClick={() => navigate({ name: 'match_wizard' })}>
                <Plus className="w-4 h-4" /> Create Match
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {filtered.map((m) => {
              const tA = m.teams.find((t) => t.side === 'A');
              const tB = m.teams.find((t) => t.side === 'B');
              const states = computeAllInningsStates(m);

              return (
                <Card
                  key={m.match.id}
                  onClick={() =>
                    navigate(
                      m.match.status === 'upcoming'
                        ? { name: 'toss', matchId: m.match.id }
                        : m.match.status === 'live'
                        ? { name: 'live_scoring', matchId: m.match.id }
                        : { name: 'match_summary', matchId: m.match.id }
                    )
                  }
                  className="p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5">
                      <Badge
                        tone={
                          m.match.status === 'live'
                            ? 'rose'
                            : m.match.status === 'completed'
                            ? 'emerald'
                            : m.match.status === 'abandoned'
                            ? 'neutral'
                            : 'amber'
                        }
                      >
                        {m.match.status.toUpperCase()}
                      </Badge>
                      <Badge tone="navy">{m.match.format}</Badge>
                    </div>
                    <span className="text-slate-400">{formatShortDate(m.match.matchDate)}</span>
                  </div>

                  <div>
                    <h3 className="font-extrabold text-sm">{m.match.title}</h3>
                    {m.match.tournamentName && (
                      <p className="text-[11px] text-slate-500">{m.match.tournamentName}</p>
                    )}
                  </div>

                  {states.length > 0 ? (
                    <div className="space-y-1">
                      {[tA, tB].map((team) => {
                        if (!team) return null;
                        const teamInns = states.filter((s) => s.battingTeamId === team.teamId && s.inningsType === 'regular');
                        return (
                          <div key={team.teamId} className="flex items-center justify-between text-xs">
                            <span className="font-bold">{team.teamNameSnapshot}</span>
                            <span className="font-mono font-bold tabular-nums">
                              {teamInns.length > 0
                                ? teamInns.map((s) => `${s.totalRuns}/${s.wickets} (${s.oversDisplay})`).join(' & ')
                                : 'Yet to bat'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">{m.match.venue} • Ready for Toss</p>
                  )}

                  {m.result && (
                    <p className="text-xs font-bold text-emeraldDeep-700 dark:text-limeAccent-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                      {m.result.summaryText}
                    </p>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <BottomSheet open={importOpen} onClose={() => setImportOpen(false)} title="Import Match Package">
        <div className="space-y-3">
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) f.text().then(setImportJson);
            }}
            className="block w-full text-xs text-slate-500"
          />
          <textarea
            rows={5}
            value={importJson}
            onChange={(e) => setImportJson(e.target.value)}
            placeholder="Paste exported match JSON package..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-navyDark-900 p-3 text-xs font-mono"
          />
          <Button className="w-full" disabled={!importJson.trim()} onClick={handleImportMatch}>
            Validate & Import Match
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
}

