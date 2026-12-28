import { Router } from 'express';
import { FriendRequestStatus, NotificationType } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../services/prisma';
import { coordination } from '../../services/redis';
import { sendNotification } from '../../services/notifications';
import { AuthenticatedRequest, requireAuth } from '../../middleware/auth';
import { AppError, validateBody } from '../../middleware/error';

export const friendsRouter = Router();

const sendRequestSchema = z.object({
  targetUserId: z.string().min(1),
});

const blockSchema = z.object({
  targetUserId: z.string().min(1),
  reason: z.string().max(200).optional(),
});

const reportSchema = z.object({
  targetUserId: z.string().min(1),
  reason: z.string().min(3).max(200),
  details: z.string().max(500).optional(),
});

function sortPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

friendsRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const links = await prisma.friends.findMany({
      where: { OR: [{ userAId: userId }, { userBId: userId }] },
      include: {
        userA: {
          select: {
            id: true,
            playerId: true,
            username: true,
            lastSeenAt: true,
            profile: { select: { displayName: true, avatarId: true, level: true, skillRating: true } },
          },
        },
        userB: {
          select: {
            id: true,
            playerId: true,
            username: true,
            lastSeenAt: true,
            profile: { select: { displayName: true, avatarId: true, level: true, skillRating: true } },
          },
        },
      },
    });

    const friendUsers = links.map((l) => (l.userAId === userId ? l.userB : l.userA));
    const presence = await coordination.getBulkPresence(friendUsers.map((u) => u.id));

    res.json({
      friends: friendUsers.map((u) => ({
        ...u,
        onlineStatus: presence[u.id]?.status ?? 'OFFLINE',
        roomCode: presence[u.id]?.roomCode ?? null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

friendsRouter.get('/requests', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const [incoming, outgoing] = await Promise.all([
      prisma.friendRequests.findMany({
        where: { receiverId: userId, status: FriendRequestStatus.PENDING },
        orderBy: { createdAt: 'desc' },
        include: {
          sender: {
            select: {
              id: true,
              playerId: true,
              username: true,
              profile: { select: { displayName: true, avatarId: true, level: true } },
            },
          },
        },
      }),
      prisma.friendRequests.findMany({
        where: { senderId: userId, status: FriendRequestStatus.PENDING },
        orderBy: { createdAt: 'desc' },
        include: {
          receiver: {
            select: {
              id: true,
              playerId: true,
              username: true,
              profile: { select: { displayName: true, avatarId: true, level: true } },
            },
          },
        },
      }),
    ]);

    res.json({ incoming, outgoing });
  } catch (err) {
    next(err);
  }
});

friendsRouter.post('/requests', requireAuth, validateBody(sendRequestSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const { targetUserId } = req.body as z.infer<typeof sendRequestSchema>;
    if (targetUserId === userId) throw new AppError(400, 'Cannot add yourself as a friend.');

    const block = await prisma.blockedUsers.findFirst({
      where: {
        OR: [
          { blockerId: userId, blockedId: targetUserId },
          { blockerId: targetUserId, blockedId: userId },
        ],
      },
    });
    if (block) throw new AppError(403, 'Cannot send friend request to this player.');

    const [a, b] = sortPair(userId, targetUserId);
    const alreadyFriends = await prisma.friends.findUnique({ where: { userAId_userBId: { userAId: a, userBId: b } } });
    if (alreadyFriends) throw new AppError(409, 'Already friends.');

    const request = await prisma.friendRequests.upsert({
      where: { senderId_receiverId: { senderId: userId, receiverId: targetUserId } },
      update: { status: FriendRequestStatus.PENDING },
      create: { senderId: userId, receiverId: targetUserId, status: FriendRequestStatus.PENDING },
    });

    await sendNotification({
      userId: targetUserId,
      type: NotificationType.FRIEND_REQUEST,
      title: 'New Friend Request',
      body: `${req.user!.username} sent you a friend request.`,
      data: { requestId: request.id, senderId: userId },
    });

    res.status(201).json({ request });
  } catch (err) {
    next(err);
  }
});

friendsRouter.post('/requests/:id/accept', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const reqId = String(req.params.id);
    const fr = await prisma.friendRequests.findUnique({ where: { id: reqId } });
    if (!fr || fr.receiverId !== userId || fr.status !== FriendRequestStatus.PENDING) {
      throw new AppError(404, 'Friend request not found.');
    }

    const [a, b] = sortPair(fr.senderId, fr.receiverId);
    await prisma.$transaction([
      prisma.friendRequests.update({ where: { id: fr.id }, data: { status: FriendRequestStatus.ACCEPTED } }),
      prisma.friends.upsert({
        where: { userAId_userBId: { userAId: a, userBId: b } },
        update: {},
        create: { userAId: a, userBId: b },
      }),
    ]);

    await sendNotification({
      userId: fr.senderId,
      type: NotificationType.FRIEND_ACCEPTED,
      title: 'Friend Request Accepted',
      body: `${req.user!.username} accepted your friend request!`,
      data: { friendId: userId },
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

friendsRouter.post('/requests/:id/reject', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const fr = await prisma.friendRequests.findUnique({ where: { id: String(req.params.id) } });
    if (!fr || fr.receiverId !== userId) throw new AppError(404, 'Friend request not found.');
    await prisma.friendRequests.update({ where: { id: fr.id }, data: { status: FriendRequestStatus.REJECTED } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

friendsRouter.delete('/:friendId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const [a, b] = sortPair(req.user!.id, String(req.params.friendId));
    await prisma.friends.deleteMany({ where: { userAId: a, userBId: b } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

friendsRouter.get('/recent-players', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const recentGames = await prisma.gameHistory.findMany({
      where: { userId },
      orderBy: { playedAt: 'desc' },
      take: 10,
      select: { gameId: true },
    });
    const gameIds = recentGames.map((g) => g.gameId);
    if (gameIds.length === 0) {
      res.json({ players: [] });
      return;
    }

    const others = await prisma.gameHistory.findMany({
      where: { gameId: { in: gameIds }, userId: { not: userId } },
      distinct: ['userId'],
      take: 15,
      include: {
        user: {
          select: {
            id: true,
            playerId: true,
            username: true,
            profile: { select: { displayName: true, avatarId: true, level: true } },
          },
        },
      },
    });
    res.json({ players: others.map((o) => o.user) });
  } catch (err) {
    next(err);
  }
});

friendsRouter.get('/blocked', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const list = await prisma.blockedUsers.findMany({
      where: { blockerId: req.user!.id },
      include: {
        blocked: {
          select: {
            id: true,
            playerId: true,
            username: true,
            profile: { select: { displayName: true, avatarId: true } },
          },
        },
      },
    });
    res.json({ blocked: list });
  } catch (err) {
    next(err);
  }
});

friendsRouter.post('/block', requireAuth, validateBody(blockSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const { targetUserId, reason } = req.body as z.infer<typeof blockSchema>;
    if (targetUserId === userId) throw new AppError(400, 'Cannot block yourself.');
    const [a, b] = sortPair(userId, targetUserId);
    await prisma.$transaction([
      prisma.blockedUsers.upsert({
        where: { blockerId_blockedId: { blockerId: userId, blockedId: targetUserId } },
        update: { reason },
        create: { blockerId: userId, blockedId: targetUserId, reason },
      }),
      prisma.friends.deleteMany({ where: { userAId: a, userBId: b } }),
    ]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

friendsRouter.delete('/block/:targetUserId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    await prisma.blockedUsers.deleteMany({
      where: { blockerId: req.user!.id, blockedId: String(req.params.targetUserId) },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

friendsRouter.post('/report', requireAuth, validateBody(reportSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { targetUserId, reason, details } = req.body as z.infer<typeof reportSchema>;
    const report = await prisma.report.create({
      data: {
        reporterId: req.user!.id,
        reportedId: targetUserId,
        reason,
        details,
      },
    });
    res.status(201).json({ reportId: report.id, status: report.status });
  } catch (err) {
    next(err);
  }
});
