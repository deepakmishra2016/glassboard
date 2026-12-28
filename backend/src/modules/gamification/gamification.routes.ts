import { Router } from 'express';
import { RewardType } from '@prisma/client';
import { calculateLevelFromXp } from '@glassboard/game-engine';
import { prisma } from '../../services/prisma';
import { getIsoWeekPeriod } from '../../utils/crypto';
import { AuthenticatedRequest, requireAuth } from '../../middleware/auth';
import { AppError } from '../../middleware/error';

export const gamificationRouter = Router();

const DAILY_REWARDS = [
  { day: 1, coins: 75, xp: 40 },
  { day: 2, coins: 100, xp: 50 },
  { day: 3, coins: 125, xp: 75 },
  { day: 4, coins: 150, xp: 90 },
  { day: 5, coins: 200, xp: 110 },
  { day: 6, coins: 250, xp: 140 },
  { day: 7, coins: 400, xp: 220 },
];

gamificationRouter.get('/leaderboards', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const scope = String(req.query.scope ?? 'GLOBAL').toUpperCase();
    const periodParam = String(req.query.period ?? 'ALL_TIME').toUpperCase();
    const period = periodParam === 'WEEKLY' ? getIsoWeekPeriod() : 'ALL_TIME';

    const rows = await prisma.leaderboards.findMany({
      where: { scope, period },
      orderBy: [{ score: 'desc' }, { wins: 'desc' }],
      take: 50,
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

    res.json({
      scope,
      period,
      entries: rows.map((r, idx) => ({
        rank: idx + 1,
        userId: r.userId,
        playerId: r.user.playerId,
        username: r.user.username,
        displayName: r.user.profile?.displayName ?? r.user.username,
        avatarId: r.user.profile?.avatarId ?? 'aurora',
        level: r.user.profile?.level ?? 1,
        score: r.score,
        wins: r.wins,
        gamesPlayed: r.gamesPlayed,
        winRate: r.gamesPlayed > 0 ? Math.round((r.wins / r.gamesPlayed) * 100) : 0,
      })),
    });
  } catch (err) {
    next(err);
  }
});

gamificationRouter.get('/achievements', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const [catalog, unlocks] = await Promise.all([
      prisma.achievements.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.userAchievements.findMany({ where: { userId } }),
    ]);

    const unlockMap = new Map(unlocks.map((u) => [u.achievementId, u]));
    res.json({
      achievements: catalog.map((a) => {
        const u = unlockMap.get(a.id);
        return {
          ...a,
          progress: u?.progress ?? 0,
          unlockedAt: u?.unlockedAt ?? null,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

gamificationRouter.post('/daily-reward/claim', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const profile = await prisma.userProfiles.findUnique({ where: { userId } });
    if (!profile) throw new AppError(404, 'Profile not found.');

    const now = new Date();
    const last = profile.lastDailyClaimAt;
    if (last) {
      const sameDay =
        last.getUTCFullYear() === now.getUTCFullYear() &&
        last.getUTCMonth() === now.getUTCMonth() &&
        last.getUTCDate() === now.getUTCDate();
      if (sameDay) {
        throw new AppError(409, 'Daily reward already claimed today.', 'ALREADY_CLAIMED');
      }
    }

    const yesterday = new Date(now);
    yesterday.setUTCDate(now.getUTCDate() - 1);
    const continuedStreak =
      last &&
      last.getUTCFullYear() === yesterday.getUTCFullYear() &&
      last.getUTCMonth() === yesterday.getUTCMonth() &&
      last.getUTCDate() === yesterday.getUTCDate();

    const nextStreak = continuedStreak ? (profile.loginStreak % 7) + 1 : 1;
    const tier = DAILY_REWARDS[nextStreak - 1] ?? DAILY_REWARDS[0];
    const newXp = profile.xp + tier.xp;
    const lvlInfo = calculateLevelFromXp(newXp);

    const [updatedProfile, reward] = await prisma.$transaction([
      prisma.userProfiles.update({
        where: { userId },
        data: {
          loginStreak: nextStreak,
          lastDailyClaimAt: now,
          coins: { increment: tier.coins },
          xp: newXp,
          level: lvlInfo.level,
        },
      }),
      prisma.playerRewards.create({
        data: {
          userId,
          rewardType: RewardType.DAILY_LOGIN,
          code: `DAILY_DAY_${nextStreak}`,
          label: `Day ${nextStreak} Login Bonus`,
          coinsDelta: tier.coins,
          xpDelta: tier.xp,
        },
      }),
    ]);

    res.json({
      streakDay: nextStreak,
      reward: { coins: tier.coins, xp: tier.xp, id: reward.id },
      profile: updatedProfile,
    });
  } catch (err) {
    next(err);
  }
});

gamificationRouter.get('/rewards', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const rewards = await prisma.playerRewards.findMany({
      where: { userId: req.user!.id },
      orderBy: { claimedAt: 'desc' },
      take: 30,
    });
    res.json({ rewards });
  } catch (err) {
    next(err);
  }
});
