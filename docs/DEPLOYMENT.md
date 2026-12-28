# Deployment, Scaling & Operations Guide

## Production Stack
- **Backend API & Socket.IO**: Node.js 22 Alpine container (`backend/Dockerfile`) behind a TLS load balancer supporting WebSocket upgrade (`Upgrade`, `Connection: Upgrade`).
- **PostgreSQL 16**: Managed RDS / Cloud SQL / Neon / Supabase with daily automated backups and point-in-time recovery.
- **Redis 7**: Managed Redis / Upstash / ElastiCache enabling horizontal scaling via `@socket.io/redis-adapter`, shared presence, and matchmaking coordination.

## Docker Compose Quick Deploy
```bash
cp .env.example .env
# Replace JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, and DATABASE_URL with strong secrets
docker compose up --build -d
```

## Required Production Environment Variables
- `NODE_ENV=production`
- `DATABASE_URL` (PostgreSQL SSL connection string)
- `REDIS_URL` (Redis TLS URL)
- `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (≥32 random bytes each)
- `CLIENT_ORIGINS` (comma-separated allowed origins)
- `GOOGLE_CLIENT_ID` (optional, for Google Sign-In)
- `EXPO_ACCESS_TOKEN` (optional, for authenticated Expo Push delivery)

## Database Migrations & Seed
```bash
npx prisma migrate deploy --schema=backend/prisma/schema.prisma
npm run prisma:seed
```

## Backups & Monitoring
- Schedule `pg_dump` snapshots or managed PITR backups every 24h; test restoration quarterly.
- Monitor `/health` endpoint for HTTP 200 and `redis: "connected"`.
- Forward structured stdout logs to Datadog / Grafana Loki / Cloud Logging; alert on 5xx spikes, DB connection errors, and elevated socket disconnect rates.
