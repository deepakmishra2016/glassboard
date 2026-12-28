# GlassBoard — Multiplayer Ludo & Snakes and Ladders

A production-ready **Android & iOS** multiplayer board gaming platform built with an **Apple Liquid Glass / Glassmorphism** design system, a shared **authoritative TypeScript game engine**, **React Native (Expo)** frontend, and **Node.js + Express + Prisma + PostgreSQL + Socket.IO + Redis** backend.

## Highlights

- **Two Classic Games**:
  - **Ludo**: Standard 4-player cross board (52 tiles) for 2–4 players, plus an explicitly labeled **Extended 5–6 Player Hexagonal Ring Variant** (72 tiles).
  - **Snakes & Ladders**: Classic 10×10 board (`CLASSIC` and `ROYAL_GARDEN` layouts) supporting 1–6 players with configurable win rules (`EXACT_BOUNCE`, `EXACT_STAY`, `OVERSHOOT_WINS`).
- **1–6 Player Adaptive Selection**: Local pass-and-play, Play vs Computer (Easy / Medium / Hard AI), Friends, Private Rooms with WhatsApp/deep-link codes, and Quick Online Matchmaking.
- **Authoritative Real-Time Multiplayer**: Server owns cryptographically secure dice rolls (`crypto.randomInt`), turn timers, move validation, idempotency (`actionId`), reconnect state sync, and Redis presence/pub-sub scaling.
- **All 23 Screens**: Splash, Onboarding, Auth (Email/OAuth), Guest Login, Home Dashboard, Game Selection, Player Count (1–6), Player Config, Ludo Board, Snakes & Ladders Board, Create Room, Join Room, Multiplayer Lobby, Friends List, Friend Search, Friend Requests, Player Profile, Leaderboard, Game History, Achievements, Settings, Notifications, and Game Results.
- **Moderation & Fair Play**: Preset-only quick chat + emoji reactions, blocking/reporting, rate limiting, Helmet/CORS, JWT access + rotating refresh tokens, and purely cosmetic coins/rewards (zero pay-to-win).

## Repository Layout

```
glassboard/
├── packages/game-engine/   # Shared pure TS engines (Ludo, Snakes & Ladders, 3-tier AI, types)
├── backend/                # Express + Prisma + PostgreSQL + Socket.IO + Redis server
├── mobile/                 # React Native (Expo) TypeScript app with Liquid Glass UI
├── docs/                   # Architecture, API, Socket.IO, Deployment, Mobile Builds & Testing
├── docker-compose.yml      # Local PostgreSQL 16, Redis 7, and backend container stack
└── .env.example            # Root environment configuration template
```

## Quick Start

### 1. Install & Build Shared Engine + Backend
```bash
npm install
npm run build:engine
npm run prisma:generate
npm run build:backend
```

### 2. Run Automated Tests
```bash
npm test
```

### 3. Start Backend with PostgreSQL & Redis (Docker)
```bash
cp .env.example backend/.env
docker compose up -d postgres redis
npm run prisma:migrate
npm run prisma:seed
npm run dev:backend
```

### 4. Start Expo Mobile App
```bash
cd mobile
cp .env.example .env
npm install
npx expo start
```

## Documentation

- [Architecture & Design System](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [Socket.IO Events Reference](docs/SOCKET_EVENTS.md)
- [Deployment & Operations](docs/DEPLOYMENT.md)
- [Android APK/AAB & iOS Builds](docs/MOBILE_BUILDS.md)
- [Testing & Security Verification](docs/TESTING.md)
