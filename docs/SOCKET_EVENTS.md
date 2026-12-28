# GlassBoard Socket.IO Events Reference

Transport: `websocket` (with `polling` fallback)  
Authentication: Pass JWT access token in `io(url, { auth: { token } })`. Unauthenticated sockets are rejected with `connect_error: AUTH_REQUIRED`.

## Client → Server Events (with Ack Callback)

| Event | Payload | Purpose |
| --- | --- | --- |
| `room:join` | `{ roomCode, gameType?, maxPlayers?, rules? }` | Join or reconnect to a room lobby / active match. |
| `room:ready` | `{ roomCode, isReady }` | Toggle ready indicator in lobby. |
| `room:add_ai` | `{ roomCode, difficulty }` | Host adds an AI bot (`EASY` / `MEDIUM` / `HARD`). |
| `room:kick` | `{ roomCode, seatIndex }` | Host removes a player before game starts. |
| `room:start` | `{ roomCode }` | Host starts authoritative match (requires ≥2 players ready). |
| `game:roll` | `{ roomCode, actionId }` | Request authoritative dice roll (server RNG only). |
| `game:move` | `{ roomCode, tokenIndex (0..3), actionId }` | Move a Ludo token validated by server rules. |
| `game:sync` | `{ roomCode }` | Request full current game state snapshot. |
| `game:resign` | `{ roomCode, actionId? }` | Leave/forfeit active match. |
| `game:quick_chat` | `{ roomCode, presetId }` | Broadcast a validated preset chat message only. |
| `game:reaction` | `{ roomCode, emoji }` | Broadcast a validated emoji reaction. |
| `matchmaking:join` | `{ gameType, desiredPlayers, skillRating }` | Enter skill-banded quick matchmaking queue. |
| `matchmaking:leave` | `{}` | Exit matchmaking queue. |

## Server → Client Broadcast Events

| Event | Payload | Trigger |
| --- | --- | --- |
| `room:updated` | `{ room }` | Player join/leave/ready/AI/kick/disconnect. |
| `game:started` | `{ room, state }` | Match begins. |
| `game:dice_rolled` | `{ seatIndex, diceValue, seq, actionId, lastMove, state }` | Authoritative dice result (and Snakes & Ladders jump). |
| `game:token_moved` | `{ seatIndex, tokenIndex, seq, actionId, lastMove, state }` | Authoritative Ludo move (and captures/bonus turn). |
| `game:state_sync` | `{ room?, state, reason }` | Reconnect (`RECONNECTED`), manual sync, or resignation. |
| `game:finished` | `{ summary, state }` | Match completed; XP, coins, history & leaderboards updated. |
| `game:quick_chat` | `{ userId, displayName, presetId, text, emoji, timestamp }` | Validated quick chat preset. |
| `game:reaction` | `{ userId, displayName, emoji, timestamp }` | Validated emoji burst. |
| `matchmaking:matched` | `{ room }` | Enough players matched; game starts automatically. |

## Security & Idempotency Guarantees
- Every roll/move requires a unique client `actionId`. Re-transmitting the same `actionId` returns `{ ok: true, duplicate: true }` without mutating game state.
- Per-socket rate limits block spam rolling/chatting.
- Client-supplied dice values or target coordinates are strictly ignored.
