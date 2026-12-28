import { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../utils/crypto';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    username: string;
    playerId: string;
    isGuest: boolean;
  };
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const payload = verifyAccessToken(token);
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
