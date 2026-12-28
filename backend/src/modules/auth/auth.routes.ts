import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { AuthProvider } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../services/prisma';
import { env } from '../../config/env';
import {
  generatePlayerId,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../utils/crypto';
import { AppError, validateBody } from '../../middleware/error';
import { AuthenticatedRequest, requireAuth } from '../../middleware/auth';

export const authRouter = Router();

const signupSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(20)
    .regex(/^[a-zA-Z0-9_]+$/, 'Username may only contain letters, numbers, and underscores.'),
  email: z.string().trim().email(),
  password: z.string().min(8).max(72),
  displayName: z.string().trim().min(2).max(24).optional(),
  avatarId: z.string().trim().min(1).max(30).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const guestSchema = z.object({
  displayName: z.string().trim().min(2).max(24).optional(),
  avatarId: z.string().trim().min(1).max(30).optional(),
});

const oauthSchema = z.object({
  idToken: z.string().min(10),
  displayName: z.string().trim().min(2).max(24).optional(),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

async function issueAuthSession(user: {
  id: string;
  username: string;
  playerId: string;
  isGuest: boolean;
  email: string | null;
}) {
  const accessToken = signAccessToken({
    sub: user.id,
    username: user.username,
    playerId: user.playerId,
    isGuest: user.isGuest,
  });
  const refresh = signRefreshToken(user.id);
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: refresh.tokenHash,
      expiresAt: refresh.expiresAt,
    },
  });
  const profile = await prisma.userProfiles.findUnique({ where: { userId: user.id } });
  return {
    accessToken,
    refreshToken: refresh.token,
    user: {
      id: user.id,
      playerId: user.playerId,
      username: user.username,
      email: user.email,
      isGuest: user.isGuest,
      profile,
    },
  };
}

async function createUniquePlayerId(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const candidate = generatePlayerId();
    const exists = await prisma.users.findUnique({ where: { playerId: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }
  return `GB-${Date.now().toString().slice(-6)}`;
}

authRouter.post('/signup', validateBody(signupSchema), async (req, res, next) => {
  try {
    const { username, email, password, displayName, avatarId } = req.body as z.infer<typeof signupSchema>;
    const normalizedEmail = email.toLowerCase();
    const normalizedUsername = username.toLowerCase();

    const existing = await prisma.users.findFirst({
      where: { OR: [{ email: normalizedEmail }, { username: normalizedUsername }] },
    });
    if (existing) {
      throw new AppError(409, 'Email or username is already registered.', 'ACCOUNT_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const playerId = await createUniquePlayerId();

    const user = await prisma.users.create({
      data: {
        playerId,
        username: normalizedUsername,
        email: normalizedEmail,
        passwordHash,
        provider: AuthProvider.EMAIL,
        isGuest: false,
        profile: {
          create: {
            displayName: displayName ?? username,
            avatarId: avatarId ?? 'aurora',
          },
        },
      },
    });

    const session = await issueAuthSession(user);
    res.status(201).json(session);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const user = await prisma.users.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !user.passwordHash) {
      throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }
    if (user.isBanned) {
      throw new AppError(403, 'Account has been suspended.', 'ACCOUNT_BANNED');
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    await prisma.users.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } });
    const session = await issueAuthSession(user);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/guest', validateBody(guestSchema), async (req, res, next) => {
  try {
    const { displayName, avatarId } = req.body as z.infer<typeof guestSchema>;
    const playerId = await createUniquePlayerId();
    const short = playerId.replace('GB-', '');
    const username = `guest_${short}`;

    const user = await prisma.users.create({
      data: {
        playerId,
        username,
        provider: AuthProvider.GUEST,
        isGuest: true,
        profile: {
          create: {
            displayName: displayName ?? `Player ${short.slice(-4)}`,
            avatarId: avatarId ?? 'nova',
          },
        },
      },
    });

    const session = await issueAuthSession(user);
    res.status(201).json(session);
  } catch (err) {
    next(err);
  }
});

/**
 * Verifies Google ID tokens via Google's tokeninfo endpoint when GOOGLE_CLIENT_ID is configured.
 */
authRouter.post('/google', validateBody(oauthSchema), async (req, res, next) => {
  try {
    if (!env.GOOGLE_CLIENT_ID) {
      throw new AppError(503, 'Google Sign-In is not configured on this server.', 'OAUTH_NOT_CONFIGURED');
    }
    const { idToken, displayName } = req.body as z.infer<typeof oauthSchema>;
    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
    );
    if (!verifyRes.ok) {
      throw new AppError(401, 'Invalid Google identity token.');
    }
    const info = (await verifyRes.json()) as {
      sub: string;
      email?: string;
      name?: string;
      aud: string;
    };
    if (info.aud !== env.GOOGLE_CLIENT_ID) {
      throw new AppError(401, 'Google token audience mismatch.');
    }

    let user = await prisma.users.findUnique({
      where: { provider_providerSub: { provider: AuthProvider.GOOGLE, providerSub: info.sub } },
    });

    if (!user) {
      const playerId = await createUniquePlayerId();
      const base = (info.name ?? info.email?.split('@')[0] ?? 'player')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 12);
      const username = `${base || 'player'}_${playerId.slice(-4)}`;
      user = await prisma.users.create({
        data: {
          playerId,
          username,
          email: info.email?.toLowerCase() ?? null,
          provider: AuthProvider.GOOGLE,
          providerSub: info.sub,
          isGuest: false,
          profile: {
            create: {
              displayName: displayName ?? info.name ?? username,
              avatarId: 'aurora',
            },
          },
        },
      });
    }

    const session = await issueAuthSession(user);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

/**
 * Apple Sign-In verification endpoint. Requires Apple JWKS verification when enabled.
 */
authRouter.post('/apple', validateBody(oauthSchema), async (_req, res, next) => {
  try {
    next(
      new AppError(
        503,
        `Apple Sign-In (${env.APPLE_BUNDLE_ID}) requires production Apple JWKS verification configuration.`,
        'OAUTH_NOT_CONFIGURED',
      ),
    );
  } catch (err) {
    next(err);
  }
});

authRouter.post('/refresh', validateBody(refreshSchema), async (req, res, next) => {
  try {
    const { refreshToken } = req.body as z.infer<typeof refreshSchema>;
    const payload = verifyRefreshToken(refreshToken);
    const tokenHash = hashToken(refreshToken);

    const record = await prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!record || record.revokedAt || record.expiresAt < new Date()) {
      throw new AppError(401, 'Refresh token expired or revoked.', 'REFRESH_INVALID');
    }

    await prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date() },
    });

    const user = await prisma.users.findUnique({ where: { id: payload.sub } });
    if (!user || user.isBanned) {
      throw new AppError(401, 'Account unavailable.');
    }

    const session = await issueAuthSession(user);
    res.json(session);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    await prisma.refreshToken.updateMany({
      where: { userId: req.user!.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
