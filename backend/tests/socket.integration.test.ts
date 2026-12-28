import http from 'http';
import { AddressInfo } from 'net';
import { io as ioc, Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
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

describe('Authoritative Socket.IO Multiplayer Integration', () => {
  let server: http.Server;
  let port: number;
  let p1: Socket;
  let p2: Socket;
  let forcedRollQueue: number[] = [6, 3, 2, 4];

  const noopPersistence = {
    async persistGameStart() {
      return 'test-game-id';
    },
    async persistMove() {},
    async persistGameFinish() {},
  };

  beforeAll(async () => {
    const app = createApp();
    server = http.createServer(app);
    createSocketServer(server, {
      persistence: noopPersistence,
      skipProfileLookup: true,
      turnTimeoutSeconds: 30,
      disconnectGraceSeconds: 30,
      diceRng: () => forcedRollQueue.shift() ?? 4,
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    p1?.disconnect();
    p2?.disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('rejects unauthenticated socket connections', async () => {
    const unauth = ioc(`http://127.0.0.1:${port}`, { transports: ['websocket'] });
    const err = await waitForEvent<Error>(unauth, 'connect_error');
    expect(err.message).toBe('AUTH_REQUIRED');
    unauth.disconnect();
  });

  it('runs a synchronized 2-player Ludo match with anti-cheat, idempotency, and reconnect sync', async () => {
    const tok1 = signAccessToken({ sub: 'u1', username: 'alice', playerId: 'GB-100001', isGuest: false });
    const tok2 = signAccessToken({ sub: 'u2', username: 'bob', playerId: 'GB-100002', isGuest: false });

    p1 = ioc(`http://127.0.0.1:${port}`, { transports: ['websocket'], auth: { token: tok1 } });
    p2 = ioc(`http://127.0.0.1:${port}`, { transports: ['websocket'], auth: { token: tok2 } });
    await Promise.all([waitForEvent(p1, 'connect'), waitForEvent(p2, 'connect')]);

    // Both join room GLASS1
    const j1 = await emitAck<{ ok: boolean; seatIndex: number }>(p1, 'room:join', {
      roomCode: 'GLASS1',
      gameType: 'LUDO',
      maxPlayers: 2,
    });
    expect(j1.ok).toBe(true);
    expect(j1.seatIndex).toBe(0);

    const j2 = await emitAck<{ ok: boolean; seatIndex: number }>(p2, 'room:join', { roomCode: 'GLASS1' });
    expect(j2.ok).toBe(true);
    expect(j2.seatIndex).toBe(1);

    // Ready + Start
    await emitAck(p2, 'room:ready', { roomCode: 'GLASS1', isReady: true });
    const startPromise = waitForEvent<{ state: { phase: string } }>(p2, 'game:started');
    const started = await emitAck<{ ok: boolean }>(p1, 'room:start', { roomCode: 'GLASS1' });
    expect(started.ok).toBe(true);
    const startEvt = await startPromise;
    expect(startEvt.state.phase).toBe('ROLL');

    // Out-of-turn cheat attempt by P2 must be rejected!
    const cheatRoll = await emitAck<{ ok: boolean; error?: string }>(p2, 'game:roll', {
      roomCode: 'GLASS1',
      actionId: 'cheat_roll_1',
    });
    expect(cheatRoll.ok).toBe(false);
    expect(cheatRoll.error).toMatch(/turn/i);

    // P1 rolls (server forces 6) and P2 receives broadcast
    const diceEvtPromise = waitForEvent<{ diceValue: number; seq: number }>(p2, 'game:dice_rolled');
    const rollAck = await emitAck<{ ok: boolean }>(p1, 'game:roll', {
      roomCode: 'GLASS1',
      actionId: 'p1_roll_001',
    });
    expect(rollAck.ok).toBe(true);
    const diceEvt = await diceEvtPromise;
    expect(diceEvt.diceValue).toBe(6);

    // Duplicate actionId is safely idempotent (does not roll again or increment seq!)
    await new Promise((r) => setTimeout(r, 120));
    const dupAck = await emitAck<{ ok: boolean; duplicate?: boolean }>(p1, 'game:roll', {
      roomCode: 'GLASS1',
      actionId: 'p1_roll_001',
    });
    expect(dupAck.ok).toBe(true);
    expect(dupAck.duplicate).toBe(true);

    // P1 moves token 0 out of base
    await new Promise((r) => setTimeout(r, 100));
    const moveAck = await emitAck<{ ok: boolean }>(p1, 'game:move', {
      roomCode: 'GLASS1',
      tokenIndex: 0,
      actionId: 'p1_move_001',
    });
    expect(moveAck.ok).toBe(true);

    // Unrestricted quick chat text is rejected; valid preset succeeds
    await new Promise((r) => setTimeout(r, 420));
    const badChat = await emitAck<{ ok: boolean }>(p1, 'game:quick_chat', {
      roomCode: 'GLASS1',
      presetId: 'custom_unmoderated_text',
    });
    expect(badChat.ok).toBe(false);

    await new Promise((r) => setTimeout(r, 420));
    const goodChatPromise = waitForEvent<{ text: string }>(p2, 'game:quick_chat');
    const goodChat = await emitAck<{ ok: boolean }>(p1, 'game:quick_chat', {
      roomCode: 'GLASS1',
      presetId: 'gg',
    });
    expect(goodChat.ok).toBe(true);
    expect((await goodChatPromise).text).toBe('Good game!');

    // P2 disconnects & reconnects -> gets synchronized game state!
    p2.disconnect();
    await new Promise((r) => setTimeout(r, 80));
    p2.connect();
    await waitForEvent(p2, 'connect');
    const syncPromise = waitForEvent<{ state: { seq: number; players: Array<{ tokens: Array<{ progress: number }> }> } }>(
      p2,
      'game:state_sync',
    );
    const rejoined = await emitAck<{ ok: boolean; reconnected: boolean }>(p2, 'room:join', {
      roomCode: 'GLASS1',
    });
    expect(rejoined.ok).toBe(true);
    expect(rejoined.reconnected).toBe(true);
    const synced = await syncPromise;
    expect(synced.state.players[0].tokens[0].progress).toBe(0);
  });
});
