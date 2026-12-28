FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json ./
COPY packages/game-engine/package.json ./packages/game-engine/
COPY backend/package.json ./backend/
RUN npm install --workspaces --include-workspace-root

COPY packages/game-engine ./packages/game-engine
COPY backend ./backend

RUN npm run build:engine
RUN npm --workspace=@glassboard/backend run prisma:generate
RUN npm run build:backend

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/game-engine/package.json ./packages/game-engine/
COPY --from=builder /app/packages/game-engine/dist ./packages/game-engine/dist
COPY --from=builder /app/backend/package.json ./backend/
COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /app/backend/prisma ./backend/prisma

EXPOSE 4000
CMD ["sh", "-c", "npx prisma migrate deploy --schema=backend/prisma/schema.prisma && node backend/dist/server.js"]
