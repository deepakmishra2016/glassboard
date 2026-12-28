# GlassBoard Architecture & Design System

## High-Level System Architecture

```mermaid
flowchart LR
    Mobile["React Native (Expo)\nLiquid Glass UI + Zustand"]
    Engine["@glassboard/game-engine\nPure TS Rules & AI"]
    API["Express REST API\nJWT + Zod + Rate Limits"]
    WS["Socket.IO Server\nAuthoritative Engine + Timers"]
    PG[("PostgreSQL 16\nPrisma ORM (18 models)")]
    Redis[("Redis 7\nPresence + Pub/Sub Adapter")]
    ExpoPush["Expo Push Service"]

    Mobile -->|HTTPS REST| API
    Mobile -->|WSS JWT Auth| WS
    Mobile -.->|Local / AI Play| Engine
    WS --> Engine
    API --> PG
    WS --> PG
    WS <--> Redis
    API --> Redis
    API --> ExpoPush
    WS --> ExpoPush
```

## Authoritative Game Flow

1. Client connects via Socket.IO with JWT in `handshake.auth.token`.
2. Client emits intent ONLY (`game:roll`, `game:move` with `tokenIndex`, and unique `actionId`).
3. Server validates:
   - Room membership & active game phase.
   - Current turn ownership (`seatIndex === state.currentSeatIndex`).
   - Idempotency (`processedActionIds` Set + unique DB constraint `game_moves.action_id`).
   - Dice outcome is generated exclusively on the server via `crypto.randomInt(1, 7)`.
4. Server persists move + updated state snapshot to PostgreSQL, broadcasts synchronized state to all clients in the room, and schedules either the next AI move or human turn timeout timer.
5. Disconnecting players receive a grace period (`DISCONNECT_GRACE_SECONDS`) to reconnect via `room:join` and receive `game:state_sync`.

## Liquid Glass Design System

Defined in `mobile/src/theme/tokens.ts` and `mobile/src/components/glass/GlassPrimitives.tsx`:
- **Themes**: Light & Dark adaptive frosted palettes with ambient blurred gradient orbs.
- **Radii**: `sm: 12px`, `md: 18px`, `lg: 22px`, `xl: 26px`, `pill: 999`.
- **Surfaces**: `BlurView` (native iOS/Android) + specular top gradient sheen + crisp translucent borders.
- **Board Readability Rule**: Game boards (`LudoBoard`, `SnakesLaddersBoard`) render on crisp, high-contrast solid surfaces while surrounding chrome, navigation, modals, and docks use Liquid Glass.
- **Typography**: Inter scale (`hero` 30/800, `h1` 24/700, `h2` 19/700, `h3` 16/600, `body` 14/400, `caption` 12/500, `micro` 10/700).

## Database Models (Prisma)

1. `Users` — account identity, unique `playerId` (`GB-XXXXXX`), auth provider, ban flag.
2. `UserProfiles` — avatar, display name, level/XP, coins, ELO rating, streaks, preferences.
3. `Friends` — normalized friend pair edges.
4. `FriendRequests` — pending/accepted/rejected/cancelled requests.
5. `GameRooms` — room code, invite token, host, mode, rules JSON, max players.
6. `GamePlayers` — seats, colors, human/AI slot type, ready/connection state.
7. `Games` — authoritative state snapshot JSON, sequence counter, winner, duration.
8. `GameMoves` — append-only move log with unique `actionId` and `(gameId, seq)`.
9. `GameHistory` — per-player match results, XP/coins/rating deltas, stats JSON.
10. `Achievements` — achievement catalog definitions.
11. `UserAchievements` — player progress & unlock timestamps.
12. `Leaderboards` — scoped (`GLOBAL`, `LUDO`, `SNAKES_LADDERS`) × period (`ALL_TIME`, ISO week).
13. `Notifications` — persistent in-app notification inbox.
14. `PlayerRewards` — audit log of daily login, match, achievement, and cosmetic rewards.
15. `BlockedUsers` — bilateral blocklist enforced on search, requests, and invites.
16. Plus supporting security/infra tables: `RefreshToken`, `PushToken`, `Report`.
