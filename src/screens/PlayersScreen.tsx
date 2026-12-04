import { useMemo, useState } from 'react';
import { Plus, Search, Users } from 'lucide-react';
import { TopBar } from '../components/layout/TopBar';
import { Avatar, Badge, Button, Card, EmptyState, Input } from '../components/ui/Primitives';
import { usePlayerStore } from '../store/usePlayerStore';
import { useAppStore } from '../store/useAppStore';
import { BATTING_STYLE_LABELS, PLAYING_ROLE_LABELS } from '../engine/constants';
import type { PlayingRole } from '../engine/types';

export function PlayersScreen() {
  const players = usePlayerStore((s) => s.players);
  const navigate = useAppStore((s) => s.navigate);

  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | PlayingRole>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return players.filter((p) => {
      if (roleFilter !== 'all' && p.playingRole !== roleFilter) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.teams.some((t) => t.teamName.toLowerCase().includes(q) || t.shortName.toLowerCase().includes(q)) ||
        String(p.jerseyNumber ?? '').includes(q)
      );
    });
  }, [players, query, roleFilter]);

  return (
    <div className="pb-24">
      <TopBar
        title="Players Directory"
        subtitle={`${players.length} reusable profiles`}
        rightAction={
          <Button size="sm" onClick={() => navigate({ name: 'player_create' })}>
            <Plus className="w-3.5 h-3.5" /> Add
          </Button>
        }
      />

      <div className="mx-auto max-w-lg p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <Input
            placeholder="Search player name, jersey #, or club..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(['all', 'batsman', 'bowler', 'all_rounder', 'wicketkeeper'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                roleFilter === r
                  ? 'bg-emeraldDeep-800 text-white'
                  : 'bg-white dark:bg-surface-darkCard text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
              }`}
            >
              {r === 'all' ? 'All Roles' : PLAYING_ROLE_LABELS[r]}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Users className="w-7 h-7" />}
            title="No Players Found"
            description="Add players with their batting, bowling, and jersey info. Players can be reused across any match."
            action={
              <Button onClick={() => navigate({ name: 'player_create' })}>
                <Plus className="w-4 h-4" /> Add Player
              </Button>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {filtered.map((p) => (
              <Card
                key={p.id}
                onClick={() => navigate({ name: 'player_profile', playerId: p.id })}
                className="p-3.5 flex items-center gap-3"
              >
                <Avatar
                  name={p.fullName}
                  image={p.profileImage}
                  color={p.teams[0]?.color ?? '#0f2557'}
                  size="md"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">{p.fullName}</h3>
                    {p.jerseyNumber !== null && (
                      <span className="text-xs font-mono text-slate-400">#{p.jerseyNumber}</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {PLAYING_ROLE_LABELS[p.playingRole]} • {BATTING_STYLE_LABELS[p.battingStyle]}
                  </p>
                  {p.teams.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {p.teams.map((t) => (
                        <Badge key={t.teamId} tone="neutral">
                          {t.shortName}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
