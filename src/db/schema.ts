export interface Migration {
  version: number;
  name: string;
  statements: string[];
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_cricket_schema',
    statements: [
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );`,

      `CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        short_name TEXT NOT NULL,
        color TEXT NOT NULL,
        logo_data TEXT,
        home_ground TEXT,
        description TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,

      `CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        profile_image TEXT,
        jersey_number INTEGER,
        batting_style TEXT NOT NULL,
        bowling_style TEXT NOT NULL,
        playing_role TEXT NOT NULL,
        date_of_birth TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,

      `CREATE TABLE IF NOT EXISTS team_players (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL,
        player_id TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        is_playing_xi_default INTEGER NOT NULL DEFAULT 1,
        role_tag TEXT,
        joined_at TEXT NOT NULL,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
        UNIQUE(team_id, player_id)
      );`,

      `CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        tournament_name TEXT,
        match_date TEXT NOT NULL,
        venue TEXT NOT NULL,
        format TEXT NOT NULL,
        overs_per_innings INTEGER,
        ball_type TEXT NOT NULL,
        match_type TEXT NOT NULL,
        status TEXT NOT NULL,
        rules_json TEXT NOT NULL,
        toss_winner_team_id TEXT,
        toss_decision TEXT,
        current_innings_number INTEGER NOT NULL DEFAULT 1,
        owner_device_id TEXT NOT NULL,
        sync_version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,

      `CREATE TABLE IF NOT EXISTS match_teams (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL,
        team_id TEXT NOT NULL,
        side TEXT NOT NULL,
        team_name_snapshot TEXT NOT NULL,
        short_name_snapshot TEXT NOT NULL,
        color_snapshot TEXT NOT NULL,
        captain_player_id TEXT,
        wicketkeeper_player_id TEXT,
        squad_size INTEGER NOT NULL,
        playing_count INTEGER NOT NULL,
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
        UNIQUE(match_id, side)
      );`,

      `CREATE TABLE IF NOT EXISTS match_players (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL,
        match_team_id TEXT NOT NULL,
        player_id TEXT NOT NULL,
        side TEXT NOT NULL,
        full_name_snapshot TEXT NOT NULL,
        jersey_number_snapshot INTEGER,
        batting_style_snapshot TEXT NOT NULL,
        bowling_style_snapshot TEXT NOT NULL,
        playing_role_snapshot TEXT NOT NULL,
        is_playing INTEGER NOT NULL DEFAULT 1,
        is_substitute INTEGER NOT NULL DEFAULT 0,
        batting_order_hint INTEGER,
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
        FOREIGN KEY (match_team_id) REFERENCES match_teams(id) ON DELETE CASCADE,
        UNIQUE(match_id, player_id)
      );`,

      `CREATE TABLE IF NOT EXISTS innings (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL,
        innings_number INTEGER NOT NULL,
        batting_side TEXT NOT NULL,
        bowling_side TEXT NOT NULL,
        batting_team_id TEXT NOT NULL,
        bowling_team_id TEXT NOT NULL,
        innings_type TEXT NOT NULL DEFAULT 'regular',
        super_over_number INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        target_runs INTEGER,
        revised_target_runs INTEGER,
        revised_overs INTEGER,
        is_follow_on INTEGER NOT NULL DEFAULT 0,
        total_runs INTEGER NOT NULL DEFAULT 0,
        total_wickets INTEGER NOT NULL DEFAULT 0,
        legal_balls INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
        UNIQUE(match_id, innings_number)
      );`,

      `CREATE TABLE IF NOT EXISTS overs (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL,
        innings_id TEXT NOT NULL,
        over_number INTEGER NOT NULL,
        bowler_id TEXT NOT NULL,
        is_completed INTEGER NOT NULL DEFAULT 0,
        is_maiden INTEGER NOT NULL DEFAULT 0,
        runs_conceded INTEGER NOT NULL DEFAULT 0,
        wickets_taken INTEGER NOT NULL DEFAULT 0,
        legal_balls INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
        FOREIGN KEY (innings_id) REFERENCES innings(id) ON DELETE CASCADE,
        UNIQUE(innings_id, over_number)
      );`,

      `CREATE TABLE IF NOT EXISTS deliveries (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL,
        innings_id TEXT NOT NULL,
        sequence_no INTEGER NOT NULL,
        event_kind TEXT NOT NULL,
        over_number INTEGER NOT NULL,
        ball_in_over INTEGER NOT NULL,
        striker_id TEXT NOT NULL,
        non_striker_id TEXT NOT NULL,
        bowler_id TEXT NOT NULL,
        bat_runs INTEGER NOT NULL DEFAULT 0,
        extra_type TEXT NOT NULL DEFAULT 'none',
        extra_runs INTEGER NOT NULL DEFAULT 0,
        penalty_runs INTEGER NOT NULL DEFAULT 0,
        penalty_awarded_to TEXT,
        total_runs INTEGER NOT NULL DEFAULT 0,
        is_legal_delivery INTEGER NOT NULL DEFAULT 1,
        is_free_hit INTEGER NOT NULL DEFAULT 0,
        is_boundary INTEGER NOT NULL DEFAULT 0,
        strike_rotated INTEGER NOT NULL DEFAULT 0,
        is_ball_replaced INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        payload_json TEXT,
        is_voided INTEGER NOT NULL DEFAULT 0,
        timestamp TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
        FOREIGN KEY (innings_id) REFERENCES innings(id) ON DELETE CASCADE
      );`,

      `CREATE TABLE IF NOT EXISTS wickets (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL,
        innings_id TEXT NOT NULL,
        delivery_id TEXT NOT NULL,
        sequence_no INTEGER NOT NULL,
        dismissed_player_id TEXT NOT NULL,
        dismissal_type TEXT NOT NULL,
        bowler_id TEXT,
        fielder_id TEXT,
        is_bowler_wicket INTEGER NOT NULL DEFAULT 0,
        new_batter_id TEXT,
        runs_completed INTEGER NOT NULL DEFAULT 0,
        batters_crossed INTEGER NOT NULL DEFAULT 0,
        team_score_at_fall INTEGER NOT NULL DEFAULT 0,
        wicket_number INTEGER NOT NULL DEFAULT 1,
        over_ball_label TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
        FOREIGN KEY (innings_id) REFERENCES innings(id) ON DELETE CASCADE,
        FOREIGN KEY (delivery_id) REFERENCES deliveries(id) ON DELETE CASCADE
      );`,

      `CREATE TABLE IF NOT EXISTS partnerships (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL,
        innings_id TEXT NOT NULL,
        partnership_number INTEGER NOT NULL,
        batter1_id TEXT NOT NULL,
        batter2_id TEXT NOT NULL,
        runs INTEGER NOT NULL DEFAULT 0,
        balls INTEGER NOT NULL DEFAULT 0,
        batter1_runs INTEGER NOT NULL DEFAULT 0,
        batter1_balls INTEGER NOT NULL DEFAULT 0,
        batter2_runs INTEGER NOT NULL DEFAULT 0,
        batter2_balls INTEGER NOT NULL DEFAULT 0,
        extras INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        ended_reason TEXT NOT NULL DEFAULT 'active',
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
        FOREIGN KEY (innings_id) REFERENCES innings(id) ON DELETE CASCADE
      );`,

      `CREATE TABLE IF NOT EXISTS interruptions (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL,
        innings_id TEXT NOT NULL,
        sequence_no INTEGER NOT NULL,
        reason TEXT NOT NULL,
        overs_lost REAL NOT NULL,
        original_overs INTEGER NOT NULL,
        revised_overs INTEGER NOT NULL,
        resources_before REAL NOT NULL,
        resources_after REAL NOT NULL,
        calculated_target INTEGER,
        external_official_target INTEGER,
        is_external_override INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        timestamp TEXT NOT NULL,
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
        FOREIGN KEY (innings_id) REFERENCES innings(id) ON DELETE CASCADE
      );`,

      `CREATE TABLE IF NOT EXISTS match_results (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL UNIQUE,
        winner_team_id TEXT,
        winner_side TEXT,
        result_type TEXT NOT NULL,
        margin_runs INTEGER,
        margin_wickets INTEGER,
        summary_text TEXT NOT NULL,
        is_manual_override INTEGER NOT NULL DEFAULT 0,
        override_reason TEXT,
        man_of_the_match_player_id TEXT,
        decided_at TEXT NOT NULL,
        FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
      );`,

      `CREATE TABLE IF NOT EXISTS sync_devices (
        id TEXT PRIMARY KEY,
        device_id TEXT NOT NULL UNIQUE,
        device_name TEXT NOT NULL,
        role TEXT NOT NULL,
        last_host TEXT,
        last_port INTEGER,
        connection_status TEXT NOT NULL,
        last_synced_at TEXT,
        created_at TEXT NOT NULL
      );`,

      `CREATE TABLE IF NOT EXISTS sync_events (
        id TEXT PRIMARY KEY,
        event_id TEXT NOT NULL UNIQUE,
        match_id TEXT NOT NULL,
        sequence_no INTEGER NOT NULL,
        source_device_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );`,

      `CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,

      `CREATE INDEX IF NOT EXISTS idx_team_players_team ON team_players(team_id);`,
      `CREATE INDEX IF NOT EXISTS idx_team_players_player ON team_players(player_id);`,
      `CREATE INDEX IF NOT EXISTS idx_matches_status_date ON matches(status, match_date);`,
      `CREATE INDEX IF NOT EXISTS idx_deliveries_innings_seq ON deliveries(innings_id, sequence_no);`,
      `CREATE INDEX IF NOT EXISTS idx_wickets_innings ON wickets(innings_id, wicket_number);`,
      `CREATE INDEX IF NOT EXISTS idx_sync_events_match_seq ON sync_events(match_id, sequence_no);`,
    ],
  },
];

