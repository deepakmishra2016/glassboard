import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../services/prisma';
import { coordination } from '../../services/redis';
import { AuthenticatedRequest, requireAuth } from '../../middleware/auth';
import { AppError, validateBody } from '../../middleware/error';

export const usersRouter = Router();

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(24).optional(),
  avatarId: z.string().trim().min(1).max(32).optional(),
  bio: z.string().trim().max(160).optional(),
  equippedDiceSkin: z.string().trim().min(1).max(40).optional(),
  equippedFrame: z.string().trim().min(1).max(40).optional(),
  notifyPreferences: z
    .object({
      friendRequests: z.boolean().optional(),
      gameInvites: z.boolean().optional(),
      yourTurn: z.boolean().optional(),
      friendOnline: z.boolean().optional(),
      gameResults: z.boolean().optional(),
      dailyRewards: z.boolean().optional(),
    })
    .optional(),
  privacySettings: z
    .object({
      allowFriendRequests: z.boolean().optional(),
      showOnlineStatus: z.boolean().optional(),
      allowInvitesFrom: z.enum(['EVERYONE', 'FRIENDS', 'NOBODY']).optional(),
    })
    .optional(),
});

usersRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const [user, friendsCount, unlockedAchievements] = await Promise.all([
      prisma.users.findUnique({
        where: { id: userId },
        select: {
          id: true,
          playerId: true,
          username: true,
          email: true,
          isGuest: true,
          createdAt: true,
          profile: true,
        },
      }),
      prisma.friends.count({
        where: { OR: [{ userAId: userId }, { userBId: userId }] },
      }),
      prisma.userAchievements.count({
        where: { userId, unlockedAt: { not: null } },
      }),
    ]);

    if (!user) throw new AppError(404, 'User not found.');
    const winRate =
      user.profile && user.profile.gamesPlayed > 0
        ? Math.round((user.profile.gamesWon / user.profile.gamesPlayed) * 100)
        : 0;

    res.json({
      ...user,
      stats: {
        friendsCount,
        unlockedAchievements,
        winRate,
      },
    });
  } catch (err) {
    next(err);
  }
});

usersRouter.patch('/me', requireAuth, validateBody(updateProfileSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const body = req.body as z.infer<typeof updateProfileSchema>;
    const existing = await prisma.userProfiles.findUnique({ where: { userId } });
    if (!existing) throw new AppError(404, 'Profile not found.');

    const updated = await prisma.userProfiles.update({
      where: { userId },
      data: {
        ...(body.displayName !== undefined ? { displayName: body.displayName } : {}),
        ...(body.avatarId !== undefined ? { avatarId: body.avatarId } : {}),
        ...(body.bio !== undefined ? { bio: body.bio } : {}),
        ...(body.equippedDiceSkin !== undefined ? { equippedDiceSkin: body.equippedDiceSkin } : {}),
        ...(body.equippedFrame !== undefined ? { equippedFrame: body.equippedFrame } : {}),
        ...(body.notifyPreferences
          ? {
              notifyPreferences: {
                ...(existing.notifyPreferences as Record<string, unknown>),
                ...body.notifyPreferences,
              },
            }
          : {}),
        ...(body.privacySettings
          ? {
              privacySettings: {
                ...(existing.privacySettings as Record<string, unknown>),
                ...body.privacySettings,
              },
            }
          : {}),
      },
    });

    res.json({ profile: updated });
  } catch (err) {
    next(err);
  }
});

usersRouter.get('/search', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) {
      res.json({ users: [] });
      return;
    }

    const userId = req.user!.id;
    const blocked = await prisma.blockedUsers.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    const excludedIds = new Set<string>([userId]);
    for (const b of blocked) {
      excludedIds.add(b.blockerId);
      excludedIds.add(b.blockedId);
    }

    const results = await prisma.users.findMany({
      where: {
        id: { notIn: [...excludedIds] },
        isBanned: false,
        OR: [
          { username: { contains: q.toLowerCase(), mode: 'insensitive' } },
          { playerId: { equals: q.toUpperCase() } },
          { profile: { displayName: { contains: q, mode: 'insensitive' } } },
        ],
      },
      take: 20,
      select: {
        id: true,
        playerId: true,
        username: true,
        profile: {
          select: {
            displayName: true,
            avatarId: true,
            level: true,
            gamesWon: true,
            gamesPlayed: true,
            skillRating: true,
          },
        },
      },
    });

    const presenceMap = await coordination.getBulkPresence(results.map((u) => u.id));
    res.json({
      users: results.map((u) => ({
        ...u,
        onlineStatus: presenceMap[u.id]?.status ?? 'OFFLINE',
      })),
    });
  } catch (err) {
    next(err);
  }
});

usersRouter.get('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const targetId = String(req.params.id);
    const user = await prisma.users.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        playerId: true,
        username: true,
        createdAt: true,
        profile: {
          select: {
            displayName: true,
            avatarId: true,
            bio: true,
            level: true,
            xp: true,
            skillRating: true,
            gamesPlayed: true,
            gamesWon: true,
            currentStreak: true,
            bestStreak: true,
            favouriteGame: true,
          },
        },
      },
    });
    if (!user) throw new AppError(404, 'Player not found.');
    const presence = await coordination.getPresence(user.id);
    res.json({
      ...user,
      onlineStatus: presence?.status ?? 'OFFLINE',
    });
  } catch (err) {
    next(err);
  }
});
