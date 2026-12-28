import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { z } from 'zod';
import { QUICK_CHAT_PRESETS, REACTION_EMOJIS } from '@glassboard/game-engine';
import { corsOrigins, env } from '../config/env';
import { coordination } from '../services/redis';
import { verifyAccessToken } from '../utils/crypto';
import { prisma } from '../services/prisma';
import { GameRoomManager, GameRoomPersistence } from './gameRoomManager';

interface AuthedSocket extends Socket {
  data: {
    userId: string;
    username: string;
    playerId: string;
    displayName: string;
    avatarId: string;
    activeRoomCode?: string;
    lastActionAt?: number;
  };
}

const roomJoinSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  gameType: z.enum(['LUDO', 'SNAKES_LADDERS']).optional(),
  maxPlayers: z.number().int().min(2).max(6).optional(),
  rules: z.record(z.string(), z.unknown()).optional(),
});

const rollSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  actionId: z.string().trim().min(4).max(80),
});

const moveSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  tokenIndex: z.number().int().min(0).max(3),
  actionId: z.string().trim().min(4).max(80),
});

const quickChatSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  presetId: z.string().trim().min(1).max(30),
});

const reactionSchema = z.object({
  roomCode: z.string().trim().min(4).max(12),
  emoji: z.string().trim().min(1).max(8),
});

const matchmakingSchema = z.object({
  gameType: z.enum(['LUDO', 'SNAKES_LADDERS']),
  desiredPlayers: z.number().int().min(2).max(6).default(2),
  skillRating: z.number().int().min(100).max(4000).default(1000),
});

const VALID_PRESET_IDS = new Set(QUICK_CHAT_PRESETS.map((p) => p.id));
const VALID_EMOJIS = new Set(REACTION_EMOJIS);

export function createSocketServer(
  httpServer: HttpServer,
  options?: {
    persistence?: GameRoomPersistence;
    turnTimeoutSeconds?: number;
    disconnectGraceSeconds?: number;
    diceRng?: () => number;
    skipProfileLookup?: boolean;
  },
): { io: Server; manager: GameRoomManager } {
  const io = new Server(httpServer, {
    cors: { origin: corsOrigins, credentials: true },
    transports: ['websocket', 'polling'],
    pingInterval: 15000,
    pingTimeout: 20000,
  });

  const adapterClients = coordination.getAdapterClients();
  if (adapterClients) {
    io.adapter(createAdapter(adapterClients.pubClient, adapterClients.subClient));
  }

  const manager = new GameRoomManager(io, options);

  // Authenticate every WebSocket connection with JWT
  io.use(async (socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ??
        socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

      if (!token) {
        return next(new Error('AUTH_REQUIRED'));
      }
      const payload = verifyAccessToken(token);
      let displayName = payload.username;
      let avatarId = 'aurora';

      if (!options?.skipProfileLookup) {
        const account = await prisma.users
          .findUnique({
            where: { id: payload.sub },
            select: { isBanned: true, profile: { select: { displayName: true, avatarId: true } } },
          })
          .catch(() => null);
        if (!account || account.isBanned) {
          return next(new Error('ACCOUNT_UNAVAILABLE'));
        }
        if (account.profile) {
          displayName = account.profile.displayName;
          avatarId = account.profile.avatarId;
        }
      }

      socket.data.userId = payload.sub;
      socket.data.username = payload.username;
      socket.data.playerId = payload.playerId;
      socket.data.displayName = displayName;
      socket.data.avatarId = avatarId;
      next();
    } catch {
      next(new Error('AUTH_INVALID'));
    }
  });

  function checkRateLimit(socket: AuthedSocket, minIntervalMs = 80): boolean {
    const now = Date.now();
    if (socket.data.lastActionAt && now - socket.data.lastActionAt < minIntervalMs) {
      return false;
    }
    socket.data.lastActionAt = now;
    return true;
  }

  io.on('connection', async (rawSocket) => {
    const socket = rawSocket as AuthedSocket;
    const { userId, username, displayName, avatarId } = socket.data;

    await coordination.setPresence({
      userId,
      socketId: socket.id,
      status: 'ONLINE',
      updatedAt: Date.now(),
    });

    socket.on('room:join', async (rawPayload, ack) => {
      const parsed = roomJoinSchema.safeParse(rawPayload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid room join payload.' });
        return;
      }

      const code = parsed.data.roomCode.toUpperCase();
      let room = manager.getRoom(code);

      if (!room) {
        // Hydrate from DB if room was created via REST
        const dbRoom = options?.skipProfileLookup
          ? null
          : await prisma.gameRooms.findUnique({ where: { roomCode: code } }).catch(() => null);

        if (dbRoom) {
          room = manager.createOrGetRoom({
            roomCode: code,
            roomId: dbRoom.id,
            hostUserId: dbRoom.hostId,
            gameType: dbRoom.gameType,
            mode: dbRoom.mode === 'LOCAL' || dbRoom.mode === 'AI' ? 'PRIVATE_ROOM' : dbRoom.mode,
            maxPlayers: dbRoom.maxPlayers,
            rules: dbRoom.rules as Record<string, unknown>,
          });
        } else if (env.NODE_ENV === 'production') {
          ack?.({ ok: false, error: 'Room not found.' });
          return;
        } else {
          room = manager.createOrGetRoom({
            roomCode: code,
            hostUserId: userId,
            gameType: parsed.data.gameType ?? 'LUDO',
            maxPlayers: parsed.data.maxPlayers ?? 4,
            rules: parsed.data.rules,
          });
        }
      }

      const joined = manager.joinRoom(room, {
        userId,
        username,
        displayName,
        avatarId,
        socketId: socket.id,
      });
      if (!joined.ok) {
        ack?.({ ok: false, error: joined.error });
        return;
      }

      socket.join(code);
      socket.data.activeRoomCode = code;
      await coordination.setPresence({
        userId,
        socketId: socket.id,
        status: room.status === 'PLAYING' ? 'IN_GAME' : 'IN_LOBBY',
        roomCode: code,
        updatedAt: Date.now(),
      });

      io.to(code).emit('room:updated', { room: manager.serializeRoom(room) });
      if (room.gameState) {
        socket.emit('game:state_sync', {
          room: manager.serializeRoom(room),
          state: room.gameState,
          reason: joined.reconnected ? 'RECONNECTED' : 'SYNC',
        });
      }

      ack?.({ ok: true, room: manager.serializeRoom(room), seatIndex: joined.slot?.seatIndex, reconnected: joined.reconnected });
    });

    socket.on('room:ready', (rawPayload, ack) => {
      const code = String(rawPayload?.roomCode ?? '').toUpperCase();
      const room = manager.getRoom(code);
      if (!room) return ack?.({ ok: false, error: 'Room not found.' });
      const slot = room.slots.find((s) => s.userId === userId);
      if (!slot) return ack?.({ ok: false, error: 'Not in room.' });
      slot.isReady = Boolean(rawPayload?.isReady);
      io.to(code).emit('room:updated', { room: manager.serializeRoom(room) });
      ack?.({ ok: true });
    });

    socket.on('room:add_ai', (rawPayload, ack) => {
      const code = String(rawPayload?.roomCode ?? '').toUpperCase();
      const room = manager.getRoom(code);
      if (!room || room.hostUserId !== userId) {
        return ack?.({ ok: false, error: 'Only host can add AI players.' });
      }
      const difficulty = (['EASY', 'MEDIUM', 'HARD'].includes(rawPayload?.difficulty)
        ? rawPayload.difficulty
        : 'MEDIUM') as 'EASY' | 'MEDIUM' | 'HARD';
      const added = manager.addAISlot(room, difficulty);
      if (!added.ok) return ack?.(added);
      io.to(code).emit('room:updated', { room: manager.serializeRoom(room) });
      ack?.({ ok: true, room: manager.serializeRoom(room) });
    });

    socket.on('room:kick', (rawPayload, ack) => {
      const code = String(rawPayload?.roomCode ?? '').toUpperCase();
      const targetSeat = Number(rawPayload?.seatIndex);
      const room = manager.getRoom(code);
      if (!room || room.hostUserId !== userId || room.status !== 'WAITING') {
        return ack?.({ ok: false, error: 'Cannot kick player.' });
      }
      room.slots = room.slots.filter((s) => s.seatIndex !== targetSeat || s.userId === userId);
      io.to(code).emit('room:updated', { room: manager.serializeRoom(room) });
      ack?.({ ok: true });
    });

    socket.on('room:start', async (rawPayload, ack) => {
      const code = String(rawPayload?.roomCode ?? '').toUpperCase();
      const room = manager.getRoom(code);
      if (!room) return ack?.({ ok: false, error: 'Room not found.' });
      const res = await manager.startGame(room, userId);
      ack?.(res);
    });

    socket.on('game:roll', async (rawPayload, ack) => {
      if (!checkRateLimit(socket, 100)) return ack?.({ ok: false, error: 'Action too fast.' });
      const parsed = rollSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid roll payload.' });
      const room = manager.getRoom(parsed.data.roomCode);
      if (!room) return ack?.({ ok: false, error: 'Room not found.' });
      const res = await manager.handleRoll(room, userId, parsed.data.actionId);
      ack?.(res);
    });

    socket.on('game:move', async (rawPayload, ack) => {
      if (!checkRateLimit(socket, 80)) return ack?.({ ok: false, error: 'Action too fast.' });
      const parsed = moveSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid move payload.' });
      const room = manager.getRoom(parsed.data.roomCode);
      if (!room) return ack?.({ ok: false, error: 'Room not found.' });
      const res = await manager.handleMove(room, userId, parsed.data.tokenIndex, parsed.data.actionId);
      ack?.(res);
    });

    socket.on('game:sync', (rawPayload, ack) => {
      const code = String(rawPayload?.roomCode ?? '').toUpperCase();
      const room = manager.getRoom(code);
      if (!room || !room.slots.some((s) => s.userId === userId)) {
        return ack?.({ ok: false, error: 'Not authorized for this room.' });
      }
      socket.emit('game:state_sync', {
        room: manager.serializeRoom(room),
        state: room.gameState,
        reason: 'MANUAL_SYNC',
      });
      ack?.({ ok: true, state: room.gameState });
    });

    socket.on('game:resign', async (rawPayload, ack) => {
      const code = String(rawPayload?.roomCode ?? '').toUpperCase();
      const room = manager.getRoom(code);
      if (!room) return ack?.({ ok: false, error: 'Room not found.' });
      const res = await manager.handleResign(room, userId, String(rawPayload?.actionId ?? `resign_${Date.now()}`));
      ack?.(res);
    });

    // Preset-only quick chat (moderation-safe; unrestricted text disabled by default)
    socket.on('game:quick_chat', (rawPayload, ack) => {
      if (!checkRateLimit(socket, 400)) return ack?.({ ok: false, error: 'Slow down.' });
      const parsed = quickChatSchema.safeParse(rawPayload);
      if (!parsed.success || !VALID_PRESET_IDS.has(parsed.data.presetId)) {
        return ack?.({ ok: false, error: 'Invalid quick chat message.' });
      }
      const code = parsed.data.roomCode.toUpperCase();
      const room = manager.getRoom(code);
      if (!room || !room.slots.some((s) => s.userId === userId)) {
        return ack?.({ ok: false, error: 'Not authorized for this room.' });
      }
      const preset = QUICK_CHAT_PRESETS.find((p) => p.id === parsed.data.presetId)!;
      io.to(code).emit('game:quick_chat', {
        userId,
        displayName,
        presetId: preset.id,
        text: preset.text,
        emoji: preset.emoji,
        timestamp: Date.now(),
      });
      ack?.({ ok: true });
    });

    socket.on('game:reaction', (rawPayload, ack) => {
      if (!checkRateLimit(socket, 250)) return ack?.({ ok: false, error: 'Slow down.' });
      const parsed = reactionSchema.safeParse(rawPayload);
      if (!parsed.success || !VALID_EMOJIS.has(parsed.data.emoji)) {
        return ack?.({ ok: false, error: 'Invalid reaction emoji.' });
      }
      const code = parsed.data.roomCode.toUpperCase();
      const room = manager.getRoom(code);
      if (!room || !room.slots.some((s) => s.userId === userId)) {
        return ack?.({ ok: false, error: 'Not authorized for this room.' });
      }
      io.to(code).emit('game:reaction', {
        userId,
        displayName,
        emoji: parsed.data.emoji,
        timestamp: Date.now(),
      });
      ack?.({ ok: true });
    });

    socket.on('matchmaking:join', async (rawPayload, ack) => {
      const parsed = matchmakingSchema.safeParse(rawPayload);
      if (!parsed.success) return ack?.({ ok: false, error: 'Invalid matchmaking request.' });

      const result = manager.enqueueMatchmaking({
        userId,
        username,
        displayName,
        avatarId,
        socketId: socket.id,
        skillRating: parsed.data.skillRating,
        gameType: parsed.data.gameType,
        desiredPlayers: parsed.data.desiredPlayers,
        enqueuedAt: Date.now(),
      });

      if (result.matchedRoom) {
        const room = result.matchedRoom;
        for (const slot of room.slots) {
          if (slot.socketId) {
            const target = io.sockets.sockets.get(slot.socketId);
            target?.join(room.roomCode);
            target?.emit('matchmaking:matched', { room: manager.serializeRoom(room) });
          }
        }
        await manager.startGame(room, room.hostUserId);
      }

      ack?.({ ok: true, matched: Boolean(result.matchedRoom), queuePosition: result.position });
    });

    socket.on('matchmaking:leave', (_raw, ack) => {
      manager.leaveMatchmaking(userId);
      ack?.({ ok: true });
    });

    socket.on('disconnect', async () => {
      manager.leaveMatchmaking(userId);
      if (socket.data.activeRoomCode) {
        manager.handleDisconnect(socket.data.activeRoomCode, userId, socket.id);
      }
      await coordination.removePresence(userId, socket.id);
    });
  });

  return { io, manager };
}
