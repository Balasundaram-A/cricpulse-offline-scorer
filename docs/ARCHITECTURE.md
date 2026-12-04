# CricPulse Offline-First Cricket Scorer — Architecture

## 1. Local-First Layered Architecture

CricPulse separates pure cricket domain rules, transactional SQLite persistence, peer-to-peer synchronization, and mobile-first UI into strict layers:

1. **Cricket Scoring Engine (`src/engine/`)**
   - Pure, framework-agnostic TypeScript modules (`scoringEngine`, `inningsManager`, `battingCalculator`, `bowlingCalculator`, `extrasCalculator`, `wicketManager`, `strikeRotation`, `overManager`, `powerplayManager`, `freeHitManager`, `dlsCalculator`, `superOverManager`, `testMatchManager`, `matchResultCalculator`, `statisticsCalculator`).
   - Event-sourced replay: every ball and mid-innings state event (`retired_hurt`, `retired_out`, `penalty`, `declaration`, `forfeiture`, `interruption`, `bowler_change`, `strike_swap`) is stored as an ordered timeline event. Scorecards, partnerships, maidens, fall of wickets, strike rates, and match results are deterministically computed from the timeline.
   - Zero UI dependencies; UI components never compute cricket scores directly.

2. **Offline SQLite Persistence (`src/db/`)**
   - Dual adapter architecture behind a single `DatabaseAdapter` interface:
     - **Android / iOS Native**: `@capacitor-community/sqlite` (`CapacitorSqliteAdapter`).
     - **Web / PWA / Desktop / Vitest**: `sql.js` WebAssembly SQLite (`WebSqliteAdapter`) loaded locally from `./sql-wasm.wasm` (zero CDN dependency) and persisted to IndexedDB on every write/commit.
   - Versioned SQLite migrations (`schema_migrations`), foreign key enforcement (`PRAGMA foreign_keys = ON`), nested-safe transactions (`BEGIN`/`COMMIT`/`ROLLBACK`), and atomic updates across event logs and derived materialized tables (`innings`, `overs`, `wickets`, `partnerships`, `match_results`).

3. **Peer-to-Peer Sync & Transfer (`src/sync/`)**
   - Single-writer ownership model (`owner_device_id` on match) prevents concurrent split-brain edits on an innings; supports explicit ownership handoff.
   - **Mode A (Live Sync)**: QR code pairing + local network WebSocket/HTTP server (`LocalSyncPlugin.kt` on Android using `ServerSocket` + `NsdManager` + `WifiP2pManager` Wi-Fi Direct group owner option; `BroadcastChannel` fallback for local web/tab testing). Sequence-based catchup (`lastSeq`) handles reconnection and deduplicates events by `event_id`.
   - **Mode B (Match Transfer)**: Self-contained Zod-validated JSON package with SHA-256 integrity checksum.

4. **Reactive State & UI (`src/store/`, `src/screens/`, `src/components/`)**
   - Zustand stores coordinate async SQLite repository calls and maintain active UI state.
   - Mobile-first one-handed scoring UI in Tailwind CSS + Framer Motion with deep emerald green (`#06472d`), dark navy (`#0b1220`), and bright lime (`#a3e635`) sports-tech visual language.

