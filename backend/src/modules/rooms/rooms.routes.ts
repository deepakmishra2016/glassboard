import { Router } from 'express';
import { AIDifficulty, GameMode, GameType, NotificationType, PlayerSlotType, RoomStatus } from '@prisma/client';
import {
  DEFAULT_LUDO_RULES,
  DEFAULT_SNAKES_RULES,
  PLAYER_COLOR_ORDER,
} from '@glassboard/game-engine';
import { z } from 'zod';
import { prisma } from '../../services/prisma';
import { env } from '../../config/env';
import { sendNotification } from '../../services/notifications';
import { generateInviteToken, generateRoomCode } from '../../utils/crypto';
import { AuthenticatedRequest, requireAuth } from '../../middleware/auth';
import { AppError, validateBody } from '../../middleware/error';

export const roomsRouter = Router();

const createRoomSchema = z.object({
  gameType: z.enum(['LUDO', 'SNAKES_LADDERS']),
  mode: z.enum(['PRIVATE_ROOM', 'FRIENDS', 'QUICK_MATCH']).default('PRIVATE_ROOM'),
  maxPlayers: z.number().int().min(2).max(6).default(4),
  isPrivate: z.boolean().default(true),
  rules: z.record(z.string(), z.unknown()).optional(),
  fillWithAI: z.boolean().default(false),
  aiDifficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
});

const joinRoomSchema = z.object({
  roomCode: z.string().trim().min(4).max(12).optional(),
  inviteToken: z.string().trim().min(8).max(64).optional(),
});

const inviteFriendSchema = z.object({
  friendUserId: z.string().min(1),
});

async function createUniqueRoomCode(): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const code = generateRoomCode(env.ROOM_CODE_LENGTH);
    const exists = await prisma.gameRooms.findUnique({ where: { roomCode: code }, select: { id: true } });
    if (!exists) return code;
  }
  return generateRoomCode(8);
}

roomsRouter.post('/', requireAuth, validateBody(createRoomSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof createRoomSchema>;
    const user = await prisma.users.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user) throw new AppError(404, 'User not found.');

    const roomCode = await createUniqueRoomCode();
    const inviteToken = generateInviteToken();
    const baseRules =
      body.gameType === 'LUDO'
        ? {
            ...DEFAULT_LUDO_RULES,
            ...(body.rules ?? {}),
            variant: body.maxPlayers > 4 ? 'EXTENDED_6' : 'STANDARD_4',
          }
        : {
            ...DEFAULT_SNAKES_RULES,
            ...(body.rules ?? {}),
          };

    const room = await prisma.gameRooms.create({
      data: {
        roomCode,
        inviteToken,
        hostId: userId,
        gameType: body.gameType as GameType,
        mode: body.mode as GameMode,
        status: RoomStatus.WAITING,
        maxPlayers: body.maxPlayers,
        isPrivate: body.isPrivate,
        rules: baseRules as object,
        players: {
          create: {
            userId,
            seatIndex: 0,
            displayName: user.profile?.displayName ?? user.username,
            avatarId: user.profile?.avatarId ?? 'aurora',
            color: PLAYER_COLOR_ORDER[0],
            slotType: PlayerSlotType.HUMAN,
            isReady: true,
            isConnected: true,
          },
        },
      },
      include: { players: { orderBy: { seatIndex: 'asc' } } },
    });

    if (body.fillWithAI) {
      for (let seat = 1; seat < body.maxPlayers; seat++) {
        await prisma.gamePlayers.create({
          data: {
            roomId: room.id,
            seatIndex: seat,
            displayName: `Bot ${seat}`,
            avatarId: ['pebble', 'lumi', 'ember', 'orbit', 'breeze'][seat % 5],
            color: PLAYER_COLOR_ORDER[seat % PLAYER_COLOR_ORDER.length],
            slotType: PlayerSlotType.AI,
            aiDifficulty: body.aiDifficulty as AIDifficulty,
            isReady: true,
            isConnected: true,
          },
        });
      }
    }

    const hydrated = await prisma.gameRooms.findUnique({
      where: { id: room.id },
      include: { players: { orderBy: { seatIndex: 'asc' } } },
    });

    res.status(201).json({
      room: hydrated,
      inviteUrl: `${env.INVITE_BASE_URL}/${inviteToken}`,
      whatsappShareUrl: `https://wa.me/?text=${encodeURIComponent(
        `Join my GlassBoard ${body.gameType === 'LUDO' ? 'Ludo' : 'Snakes & Ladders'} room! Code: ${roomCode} — ${env.INVITE_BASE_URL}/${inviteToken}`,
      )}`,
    });
  } catch (err) {
    next(err);
  }
});

roomsRouter.post('/join', requireAuth, validateBody(joinRoomSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const { roomCode, inviteToken } = req.body as z.infer<typeof joinRoomSchema>;
    if (!roomCode && !inviteToken) {
      throw new AppError(400, 'Provide either a roomCode or inviteToken.');
    }

    const room = await prisma.gameRooms.findFirst({
      where: inviteToken ? { inviteToken } : { roomCode: roomCode!.toUpperCase() },
      include: { players: { orderBy: { seatIndex: 'asc' } } },
    });
    if (!room) throw new AppError(404, 'Room not found.');

    const existingSeat = room.players.find((p) => p.userId === userId);
    if (existingSeat) {
      await prisma.gamePlayers.update({
        where: { id: existingSeat.id },
        data: { isConnected: true, leftAt: null },
      });
      const updated = await prisma.gameRooms.findUnique({
        where: { id: room.id },
        include: { players: { orderBy: { seatIndex: 'asc' } } },
      });
      res.json({ room: updated, reconnected: true });
      return;
    }

    if (room.status !== RoomStatus.WAITING) {
      throw new AppError(409, 'Game already in progress or finished.');
    }

    const usedSeats = new Set(room.players.map((p) => p.seatIndex));
    let nextSeat = -1;
    for (let i = 0; i < room.maxPlayers; i++) {
      if (!usedSeats.has(i)) {
        nextSeat = i;
        break;
      }
    }
    if (nextSeat === -1) {
      throw new AppError(409, 'Room is full.');
    }

    const user = await prisma.users.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user) throw new AppError(404, 'User not found.');

    const usedColors = new Set(room.players.map((p) => p.color));
    const color =
      PLAYER_COLOR_ORDER.find((c) => !usedColors.has(c)) ??
      PLAYER_COLOR_ORDER[nextSeat % PLAYER_COLOR_ORDER.length];

    await prisma.gamePlayers.create({
      data: {
        roomId: room.id,
        userId,
        seatIndex: nextSeat,
        displayName: user.profile?.displayName ?? user.username,
        avatarId: user.profile?.avatarId ?? 'nova',
        color,
        slotType: PlayerSlotType.HUMAN,
        isReady: false,
        isConnected: true,
      },
    });

    const updated = await prisma.gameRooms.findUnique({
      where: { id: room.id },
      include: { players: { orderBy: { seatIndex: 'asc' } } },
    });
    res.json({ room: updated, reconnected: false });
  } catch (err) {
    next(err);
  }
});

roomsRouter.get('/active/mine', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const seats = await prisma.gamePlayers.findMany({
      where: {
        userId: req.user!.id,
        leftAt: null,
        room: { status: { in: [RoomStatus.WAITING, RoomStatus.PLAYING] } },
      },
      include: {
        room: { include: { players: { orderBy: { seatIndex: 'asc' } } } },
      },
      orderBy: { joinedAt: 'desc' },
      take: 5,
    });
    res.json({ rooms: seats.map((s) => s.room) });
  } catch (err) {
    next(err);
  }
});

roomsRouter.get('/:roomCode', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const room = await prisma.gameRooms.findUnique({
      where: { roomCode: String(req.params.roomCode).toUpperCase() },
      include: { players: { orderBy: { seatIndex: 'asc' } } },
    });
    if (!room) throw new AppError(404, 'Room not found.');

    const isMember =
      room.hostId === req.user!.id || room.players.some((p) => p.userId === req.user!.id);
    if (room.isPrivate && room.status === RoomStatus.PLAYING && !isMember) {
      throw new AppError(403, 'Not authorized to view this private active room.');
    }

    const safeRoom = isMember ? room : { ...room, inviteToken: undefined };
    res.json({ room: safeRoom });
  } catch (err) {
    next(err);
  }
});

roomsRouter.post('/:roomCode/invite', requireAuth, validateBody(inviteFriendSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const room = await prisma.gameRooms.findUnique({
      where: { roomCode: String(req.params.roomCode).toUpperCase() },
      include: { players: { select: { userId: true, leftAt: true } } },
    });
    if (!room) throw new AppError(404, 'Room not found.');

    const isAuthorized =
      room.hostId === req.user!.id ||
      room.players.some((p) => p.userId === req.user!.id && p.leftAt === null);
    if (!isAuthorized) {
      throw new AppError(403, 'Only room members can invite friends to this room.');
    }

    const { friendUserId } = req.body as z.infer<typeof inviteFriendSchema>;
    const blocked = await prisma.blockedUsers.findFirst({
      where: {
        OR: [
          { blockerId: req.user!.id, blockedId: friendUserId },
          { blockerId: friendUserId, blockedId: req.user!.id },
        ],
      },
    });
    if (blocked) throw new AppError(403, 'Cannot invite this player.');

    await sendNotification({
      userId: friendUserId,
      type: NotificationType.ROOM_INVITE,
      title: 'Game Room Invitation',
      body: `${req.user!.username} invited you to play ${room.gameType === 'LUDO' ? 'Ludo' : 'Snakes & Ladders'}!`,
      data: {
        roomCode: room.roomCode,
        inviteToken: room.inviteToken,
        gameType: room.gameType,
      },
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
