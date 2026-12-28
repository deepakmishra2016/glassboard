import { Router } from 'express';
import { prisma } from '../../services/prisma';
import { AuthenticatedRequest, requireAuth } from '../../middleware/auth';
import { AppError } from '../../middleware/error';

export const gamesRouter = Router();

gamesRouter.get('/history', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20)));
    const history = await prisma.gameHistory.findMany({
      where: { userId: req.user!.id },
      orderBy: { playedAt: 'desc' },
      take: limit,
      include: {
        game: {
          select: {
            id: true,
            roomId: true,
            gameType: true,
            mode: true,
            durationSeconds: true,
            endedAt: true,
          },
        },
      },
    });
    res.json({ history });
  } catch (err) {
    next(err);
  }
});

gamesRouter.get('/:id', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const game = await prisma.games.findUnique({
      where: { id: String(req.params.id) },
      include: {
        room: { include: { players: { orderBy: { seatIndex: 'asc' } } } },
        moves: { orderBy: { seq: 'asc' } },
      },
    });
    if (!game) throw new AppError(404, 'Game not found.');

    const isParticipant = game.room.players.some((p) => p.userId === req.user!.id);
    if (!isParticipant && game.status === 'IN_PROGRESS') {
      throw new AppError(403, 'Not authorized to view this active game.');
    }

    res.json({ game });
  } catch (err) {
    next(err);
  }
});
