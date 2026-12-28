import http from 'http';
import { AddressInfo } from 'net';
import { io as ioc, Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { env, validateProductionConfig } from '../src/config/env';
import { createSocketServer } from '../src/socket';
import { signAccessToken } from '../src/utils/crypto';

function waitForEvent<T>(socket: Socket, event: string): Promise<T> {
  return new Promise((resolve) => {
    socket.once(event, (data: T) => resolve(data));
  });
}

function emitAck<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve) => {
    socket.emit(event, payload, (res: T) => resolve(res));
  });
}

describe('Production Security Controls', () => {
  let server: http.Server;
  let baseUrl: string;
  let hostSocket: Socket;
  let strangerSocket: Socket;

  beforeAll(async () => {
    const app = createApp({
      rateLimitMax: 50,
      authRateLimitMax: 3,
      allowedOrigins: ['https://play.glassboard.app'],
    });
    server = http.createServer(app);
    createSocketServer(server, {
      skipProfileLookup: true,
      persistence: {
        async persistGameStart() { return 'sec-game'; },
        async persistMove() {},
        async persistGameFinish() {},
      },
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    hostSocket?.disconnect();
    strangerSocket?.disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('refuses insecure dev secrets, wildcard CORS, and default DB password in production', () => {
    const bad = validateProductionConfig({
      ...env,
      NODE_ENV: 'production',
      CLIENT_ORIGINS: '*',
      JWT_ACCESS_SECRET: 'dev-only-glassboard-access-secret-please-change-32',
      JWT_REFRESH_SECRET: 'dev-only-glassboard-access-secret-please-change-32',
      DATABASE_URL: 'postgresql://glassboard:glassboard_dev_password@db:5432/glassboard',
    });
    expect(bad.length).toBeGreaterThanOrEqual(4);

    const good = validateProductionConfig({
      ...env,
      NODE_ENV: 'production',
      CLIENT_ORIGINS: 'https://play.glassboard.app',
      JWT_ACCESS_SECRET: 'a'.repeat(40),
      JWT_REFRESH_SECRET: 'b'.repeat(40),
      DATABASE_URL: 'postgresql://produser:Str0ngRandomPass!@db:5432/glassboard?sslmode=require',
    });
    expect(good).toEqual([]);
  });

  it('sets Helmet security headers, hides x-powered-by, and enforces strict CORS', async () => {
    const allowed = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://play.glassboard.app' },
    });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get('x-powered-by')).toBeNull();
    expect(allowed.headers.get('x-content-type-options')).toBe('nosniff');
    expect(allowed.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(allowed.headers.get('access-control-allow-origin')).toBe('https://play.glassboard.app');

    const blocked = await fetch(`${baseUrl}/health`, {
      headers: { Origin: 'https://evil-attacker.example' },
    });
    expect(blocked.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('rejects unauthenticated requests and alg:none forged JWT tokens', async () => {
    const unauth = await fetch(`${baseUrl}/api/v1/users/me`);
    expect(unauth.status).toBe(401);

    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const body = Buffer.from(
      JSON.stringify({ sub: 'admin', username: 'hacker', playerId: 'GB-000001', isGuest: false, type: 'access' }),
    ).toString('base64url');
    const forged = `${header}.${body}.`;

    const res = await fetch(`${baseUrl}/api/v1/users/me`, {
      headers: { Authorization: `Bearer ${forged}` },
    });
    expect(res.status).toBe(401);
  });

  it('enforces HTTP 429 rate limiting on auth endpoints', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'not-an-email', password: '' }),
      });
      statuses.push(r.status);
    }
    expect(statuses[3]).toBe(429);
  });

  it('blocks non-member sockets from sending quick_chat or reactions into another room', async () => {
    const tHost = signAccessToken({ sub: 'host_u', username: 'host', playerId: 'GB-111111', isGuest: false });
    const tStranger = signAccessToken({ sub: 'str_u', username: 'stranger', playerId: 'GB-999999', isGuest: false });

    hostSocket = ioc(baseUrl, { transports: ['websocket'], auth: { token: tHost } });
    strangerSocket = ioc(baseUrl, { transports: ['websocket'], auth: { token: tStranger } });
    await Promise.all([waitForEvent(hostSocket, 'connect'), waitForEvent(strangerSocket, 'connect')]);

    const joined = await emitAck<{ ok: boolean }>(hostSocket, 'room:join', {
      roomCode: 'SEC001',
      gameType: 'LUDO',
    });
    expect(joined.ok).toBe(true);

    const chatAttack = await emitAck<{ ok: boolean; error?: string }>(strangerSocket, 'game:quick_chat', {
      roomCode: 'SEC001',
      presetId: 'gg',
    });
    expect(chatAttack.ok).toBe(false);
    expect(chatAttack.error).toMatch(/authorized/i);

    await new Promise((r) => setTimeout(r, 300));
    const reactionAttack = await emitAck<{ ok: boolean; error?: string }>(strangerSocket, 'game:reaction', {
      roomCode: 'SEC001',
      emoji: '🔥',
    });
    expect(reactionAttack.ok).toBe(false);
    expect(reactionAttack.error).toMatch(/authorized/i);
  });
});
