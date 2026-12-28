# Testing & Security Verification Guide

## Automated Test Suites

### 1. Game Engine Unit Tests (`packages/game-engine`)
```bash
npm run test:engine
```
Verifies:
- Standard 2–4 player Ludo (exit base on 6, extra turn on 6, capture + bonus turn, safe square immunity, triple-6 forfeit, exact roll into home triangle, rankings).
- Extended 5–6 player Ludo hexagonal ring variant (72 tiles, evenly spaced start indices, wrap-around math, resignation).
- Snakes & Ladders 10×10 boustrophedon coordinate mapping, ladder climbs, snake slides, `EXACT_BOUNCE` / `EXACT_STAY` / `OVERSHOOT_WINS`, 1-player solo & 6-player games.
- AI engine (`EASY`, `MEDIUM`, `HARD`): capture priority in Hard mode & 100% legal move invariant across randomized multi-turn simulations.
- XP / level progression curve.

### 2. Live Authoritative Socket.IO Integration Test (`backend`)
```bash
npm run test:backend
```
Spawns a real HTTP + Socket.IO server and connects multiple live `socket.io-client` instances to verify:
- Unauthenticated WebSocket rejection (`AUTH_REQUIRED`).
- Room join, ready toggle, host start, synchronized broadcast across clients.
- Out-of-turn cheat rejection.
- Duplicate `actionId` idempotency (prevents double-rolling/double-moving).
- Quick chat moderation (rejects non-preset custom text, delivers valid preset).
- Mid-game disconnect & reconnect state synchronization (`game:state_sync`).

## Manual QA Checklist
- Light & Dark Liquid Glass theme toggle across all 23 screens.
- Local pass-and-play & vs AI for 1–6 players in both games.
- Private room creation, WhatsApp share link, join by room code, kick, add AI, start.
- Rate limiting (`429`), Helmet security headers, and invalid token handling (`401`).
