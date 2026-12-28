import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { prisma } from '../services/prisma';
import { verifyAccessToken } from '../utils/crypto';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    username: string;
    playerId: string;
    isGuest: boolean;
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const payload = verifyAccessToken(token);

    if (env.NODE_ENV !== 'test') {
      const account = await prisma.users.findUnique({
        where: { id: payload.sub },
        select: { isBanned: true },
      });
      if (!account || account.isBanned) {
        res.status(403).json({ error: 'Account unavailable or suspended.' });
        return;
      }
    }

    req.user = {
      id: payload.sub,
      username: payload.username,
      playerId: payload.playerId,
      isGuest: payload.isGuest,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token.' });
  }
}

export function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      const payload = verifyAccessToken(header.slice(7).trim());
      req.user = {
        id: payload.sub,
        username: payload.username,
        playerId: payload.playerId,
        isGuest: payload.isGuest,
      };
    } catch {
      // Ignore invalid token for optional auth routes
    }
  }
  next();
}
