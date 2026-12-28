import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../services/prisma';
import { AuthenticatedRequest, requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/error';

export const notificationsRouter = Router();

const registerTokenSchema = z.object({
  expoToken: z.string().min(10).max(200),
  platform: z.enum(['ios', 'android', 'web', 'unknown']).default('unknown'),
});

notificationsRouter.get('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const items = await prisma.notifications.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
    const unreadCount = items.filter((n) => !n.isRead).length;
    res.json({ notifications: items, unreadCount });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/:id/read', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    await prisma.notifications.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: { isRead: true },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/read-all', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    await prisma.notifications.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

notificationsRouter.post('/push-token', requireAuth, validateBody(registerTokenSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const { expoToken, platform } = req.body as z.infer<typeof registerTokenSchema>;
    await prisma.pushToken.upsert({
      where: { expoToken },
      update: { userId: req.user!.id, platform },
      create: { userId: req.user!.id, expoToken, platform },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
