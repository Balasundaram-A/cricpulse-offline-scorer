# CricPulse Offline Device-to-Device Sync Protocol

## 1. Architecture Overview

CricPulse synchronizes matches directly between nearby devices without any central server, cloud database, or internet connection.

### Single-Writer Conflict Safety
- Every match carries an authoritative `ownerDeviceId` and monotonically increasing `syncVersion`.
- Only the device where `ownerDeviceId === localDeviceId` may record, edit, undo, or end innings.
- Connected viewer devices operate in **read-only live mode** and receive ordered `SyncEnvelope` updates.
- Scoring control can be handed off explicitly via **Ownership Transfer** (`TRANSFER_OWNERSHIP`), preventing concurrent conflicting ball writes.

### Transport Layers by Platform

1. **Android Native (`LocalSyncPlugin.kt` via Capacitor)**:
   - **Local Wi-Fi / Hotspot**: Starts an embedded TCP/WebSocket server (`ServerSocket` + RFC 6455 framing on device port `8765`) and advertises `_cricpulse._tcp.` via Android `NsdManager`. Works over any shared Wi-Fi router or a mobile hotspot created by one of the phones (offline!).
   - **Wi-Fi Direct (`WifiP2pManager`)**: Creates a direct P2P Group Owner (`192.168.49.1`) when neither Wi-Fi router nor hotspot is available. Requires `ACCESS_FINE_LOCATION` / Android 13+ `NEARBY_WIFI_DEVICES` runtime permission.
2. **iOS / Web / Desktop Browser Limitations**:
   - Standard WebViews cannot open raw listening TCP sockets, Wi-Fi Direct groups, or classic Bluetooth RFCOMM sockets directly from JavaScript.
   - Browser/WebView viewers can connect as WebSocket clients to an Android Host (`ws://<host-ip>:8765`), or sync across local browser contexts via `BroadcastChannel`, or use **Mode B: JSON Match Transfer** (file share / QR payload) universally across all platforms including iOS and desktop browsers.

### Reconnection & Deduplication
- Every sync update carries a unique `eventId` (UUIDv4) and `syncVersion`.
- Incoming events are recorded in SQLite `sync_events (event_id UNIQUE)`. Re-delivered events are idempotently ignored.
- On reconnection, a viewer sends `SYNC_RESUME { matchId, lastVersion }` and the scorer responds with a catch-up `MATCH_SNAPSHOT`.

