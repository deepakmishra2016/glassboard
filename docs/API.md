# GlassBoard REST API Documentation

Base URL: `/api/v1`  
Auth Header: `Authorization: Bearer <accessToken>` (unless marked Public)

## Health
- `GET /health` *(Public)* — Server health and Redis adapter mode.

## Authentication (`/api/v1/auth`)
- `POST /signup` *(Public)* — `{ username, email, password, displayName?, avatarId? }` → `{ accessToken, refreshToken, user }`.
- `POST /login` *(Public)* — `{ email, password }` → `{ accessToken, refreshToken, user }`.
- `POST /guest` *(Public)* — `{ displayName?, avatarId? }` → `{ accessToken, refreshToken, user }`.
- `POST /google` *(Public)* — `{ idToken, displayName? }` (requires `GOOGLE_CLIENT_ID`).
- `POST /apple` *(Public)* — `{ idToken, displayName? }` (requires production Apple JWKS verification).
- `POST /refresh` *(Public)* — `{ refreshToken }` → rotates and issues new token pair.
- `POST /logout` — Revokes active refresh tokens.

## Users (`/api/v1/users`)
- `GET /me` — Full authenticated user + profile + computed stats (`friendsCount`, `unlockedAchievements`, `winRate`).
- `PATCH /me` — Update `displayName`, `avatarId`, `bio`, cosmetics, `notifyPreferences`, `privacySettings`.
- `GET /search?q=<term>` — Search players by username, display name, or exact `GB-XXXXXX` player ID (excludes blocked users).
- `GET /:id` — Public profile & online presence status.

## Friends & Moderation (`/api/v1/friends`)
- `GET /` — Friends list with live presence status.
- `GET /requests` — Incoming & outgoing pending requests.
- `POST /requests` — `{ targetUserId }` — Send request (checks blocklist + sends notification).
- `POST /requests/:id/accept` — Accept incoming request.
- `POST /requests/:id/reject` — Reject incoming request.
- `DELETE /:friendId` — Remove friend.
- `GET /recent-players` — Up to 15 recent opponents.
- `GET /blocked` — List blocked users.
- `POST /block` — `{ targetUserId, reason? }` — Block user and remove friendship.
- `DELETE /block/:targetUserId` — Unblock user.
- `POST /report` — `{ targetUserId, reason, details? }` — File moderation report.

## Rooms (`/api/v1/rooms`)
- `POST /` — `{ gameType, mode?, maxPlayers (2..6), isPrivate?, rules?, fillWithAI?, aiDifficulty? }` → `{ room, inviteUrl, whatsappShareUrl }`.
- `POST /join` — `{ roomCode? | inviteToken? }` → `{ room, reconnected }`.
- `GET /active/mine` — Active WAITING/PLAYING rooms for reconnect.
- `GET /:roomCode` — Fetch room details.
- `POST /:roomCode/invite` — `{ friendUserId }` — Sends push + in-app invite notification.

## Games (`/api/v1/games`)
- `GET /history?limit=20` — Past match summaries for current user.
- `GET /:id` — Full match record, state snapshot, and move replay list.

## Gamification (`/api/v1/gamification`)
- `GET /leaderboards?scope=GLOBAL|LUDO|SNAKES_LADDERS&period=ALL_TIME|WEEKLY`
- `GET /achievements` — Achievement catalog merged with current user progress.
- `POST /daily-reward/claim` — Claim daily login streak bonus (1× per UTC day).
- `GET /rewards` — Reward ledger history.

## Notifications (`/api/v1/notifications`)
- `GET /` — Recent notifications + `unreadCount`.
- `POST /:id/read` — Mark single notification read.
- `POST /read-all` — Mark all notifications read.
- `POST /push-token` — `{ expoToken, platform }` — Register Expo push notification token.
