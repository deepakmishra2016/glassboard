import { Server } from 'socket.io';
import { GameMode, GameType, NotificationType, RoomStatus } from '@prisma/client';
import {
  AIDifficulty,
  AnyGameState,
  DEFAULT_LUDO_RULES,
  DEFAULT_SNAKES_RULES,
  GameResultSummary,
  LudoRulesConfig,
  PLAYER_COLOR_ORDER,
  PlayerSlotConfig,
  SnakesRulesConfig,
  calculateLevelFromXp,
  chooseLudoAIMove,
  createLudoGame,
  createSnakesGame,
  getAIThinkDelayMs,
  getLudoResultSummary,
  getSnakesResultSummary,
  moveLudoToken,
  resignLudoPlayer,
  resignSnakesPlayer,
  rollLudoDice,
  rollSnakesDice,
} from '@glassboard/game-engine';
import { prisma } from '../services/prisma';
import { env } from '../config/env';
import { generateRoomCode, getIsoWeekPeriod, secureDiceRoll } from '../utils/crypto';
import { sendNotification } from '../services/notifications';

export interface ActiveRoomSlot {
  seatIndex: number;
  userId?: string;
  username?: string;
  displayName: string;
  avatarId: string;
  color: (typeof PLAYER_COLOR_ORDER)[number];
  type: 'HUMAN' | 'AI';
  aiDifficulty?: AIDifficulty;
  isReady: boolean;
  isConnected: boolean;
  socketId?: string;
}

export interface ActiveRoom {
  roomCode: string;
  roomId?: string;
  gameId?: string;
  hostUserId: string;
  gameType: 'LUDO' | 'SNAKES_LADDERS';
  mode: 'PRIVATE_ROOM' | 'FRIENDS' | 'QUICK_MATCH';
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  maxPlayers: number;
  rules: LudoRulesConfig | SnakesRulesConfig;
  slots: ActiveRoomSlot[];
  gameState: AnyGameState | null;
  processedActionIds: Set<string>;
  turnTimer?: NodeJS.Timeout;
  aiTimer?: NodeJS.Timeout;
  disconnectTimers: Map<string, NodeJS.Timeout>;
  createdAt: number;
  updatedAt: number;
}

interface QueueTicket {
  userId: string;
  username: string;
  displayName: string;
  avatarId: string;
  socketId: string;
  skillRating: number;
  gameType: 'LUDO' | 'SNAKES_LADDERS';
  desiredPlayers: number;
  enqueuedAt: number;
}

export interface GameRoomPersistence {
  persistGameStart(room: ActiveRoom, state: AnyGameState): Promise<string | undefined>;
  persistMove(
    gameId: string | undefined,
    state: AnyGameState,
    actionId: string,
    seatIndex: number,
    userId: string | undefined,
    moveType: string,
    payload: Record<string, unknown>,
  ): Promise<void>;
  persistGameFinish(room: ActiveRoom, summary: GameResultSummary): Promise<void>;
}

const defaultPrismaPersistence: GameRoomPersistence = {
  async persistGameStart(room, state) {
    try {
      if (!room.roomId) return undefined;
      await prisma.gameRooms.update({
        where: { id: room.roomId },
        data: { status: RoomStatus.PLAYING },
      });
      const game = await prisma.games.create({
        data: {
          roomId: room.roomId,
          gameType: room.gameType as GameType,
          mode: room.mode as GameMode,
          stateJson: state as object,
          seq: state.seq,
        },
      });
      return game.id;
    } catch (err) {
      console.warn('[Persist] Game start error:', (err as Error).message);
      return undefined;
    }
  },

  async persistMove(gameId, state, actionId, seatIndex, userId, moveType, payload) {
    if (!gameId) return;
    try {
      await prisma.$transaction([
        prisma.gameMoves.create({
          data: {
            gameId,
            seq: state.seq,
            actionId,
            seatIndex,
            userId: userId ?? null,
            moveType,
            payload: payload as object,
          },
        }),
        prisma.games.update({
          where: { id: gameId },
          data: { stateJson: state as object, seq: state.seq },
        }),
      ]);
    } catch (err) {
      console.warn('[Persist] Move error:', (err as Error).message);
    }
  },

  async persistGameFinish(room, summary) {
    try {
      const winnerSlot = room.slots[summary.winnerSeatIndex];
      if (room.roomId) {
        await prisma.gameRooms.update({
          where: { id: room.roomId },
          data: { status: RoomStatus.FINISHED, closedAt: new Date() },
        });
      }
      if (room.gameId) {
        await prisma.games.update({
          where: { id: room.gameId },
          data: {
            status: 'FINISHED',
            winnerUserId: winnerSlot?.userId ?? null,
            winnerSeatIndex: summary.winnerSeatIndex,
            durationSeconds: summary.durationSeconds,
            endedAt: new Date(),
            stateJson: room.gameState as object,
          },
        });
      }

      const weekPeriod = getIsoWeekPeriod();
      for (const r of summary.rankings) {
        if (!r.userId || r.type !== 'HUMAN') continue;
        const isWinner = r.rank === 1;
        const xpEarned = isWinner ? 140 : Math.max(40, 100 - (r.rank - 1) * 20);
        const coinsEarned = isWinner ? 90 : 25;
        const ratingDelta = isWinner ? 24 : r.rank === 2 ? 6 : -12;

        if (room.gameId) {
          await prisma.gameHistory.upsert({
            where: { gameId_userId: { gameId: room.gameId, userId: r.userId } },
            update: {},
            create: {
              gameId: room.gameId,
              userId: r.userId,
              gameType: room.gameType as GameType,
              mode: room.mode as GameMode,
              rank: r.rank,
              playerCount: summary.rankings.length,
              isWinner,
              xpEarned,
              coinsEarned,
              ratingDelta,
              statsJson: r.stats as object,
              durationSeconds: summary.durationSeconds,
            },
          });
        }

        const profile = await prisma.userProfiles.findUnique({ where: { userId: r.userId } });
        if (profile) {
          const nextXp = profile.xp + xpEarned;
          const nextLevel = calculateLevelFromXp(nextXp).level;
          const nextStreak = isWinner ? profile.currentStreak + 1 : 0;
          const ludoPlayed = profile.ludoPlayed + (room.gameType === 'LUDO' ? 1 : 0);
          const snakesPlayed = profile.snakesPlayed + (room.gameType === 'SNAKES_LADDERS' ? 1 : 0);
          await prisma.userProfiles.update({
            where: { userId: r.userId },
            data: {
              xp: nextXp,
              level: nextLevel,
              coins: { increment: coinsEarned },
              skillRating: Math.max(100, profile.skillRating + ratingDelta),
              gamesPlayed: { increment: 1 },
              gamesWon: { increment: isWinner ? 1 : 0 },
              ludoPlayed,
              ludoWon: { increment: isWinner && room.gameType === 'LUDO' ? 1 : 0 },
              snakesPlayed,
              snakesWon: { increment: isWinner && room.gameType === 'SNAKES_LADDERS' ? 1 : 0 },
              currentStreak: nextStreak,
              bestStreak: Math.max(profile.bestStreak, nextStreak),
              favouriteGame: ludoPlayed >= snakesPlayed ? GameType.LUDO : GameType.SNAKES_LADDERS,
            },
          });
        }

        // Update ALL_TIME & WEEKLY leaderboards for GLOBAL + game scope
        const scopes = ['GLOBAL', room.gameType];
        const periods = ['ALL_TIME', weekPeriod];
        for (const scope of scopes) {
          for (const period of periods) {
            await prisma.leaderboards.upsert({
              where: { userId_scope_period: { userId: r.userId, scope, period } },
              update: {
                score: { increment: isWinner ? 100 : 25 },
                wins: { increment: isWinner ? 1 : 0 },
                gamesPlayed: { increment: 1 },
              },
              create: {
                userId: r.userId,
                scope,
                period,
                score: isWinner ? 100 : 25,
                wins: isWinner ? 1 : 0,
                gamesPlayed: 1,
              },
            });
          }
        }

        await sendNotification({
          userId: r.userId,
          type: NotificationType.GAME_RESULT,
          title: isWinner ? 'Victory! 🏆' : 'Match Complete',
          body: isWinner
            ? `You won ${room.gameType === 'LUDO' ? 'Ludo' : 'Snakes & Ladders'}! +${xpEarned} XP, +${coinsEarned} coins.`
            : `You finished #${r.rank}. +${xpEarned} XP earned.`,
          data: { roomCode: room.roomCode, gameId: room.gameId, rank: r.rank },
        });
      }
    } catch (err) {
      console.warn('[Persist] Game finish error:', (err as Error).message);
    }
  },
};

export class GameRoomManager {
  private rooms = new Map<string, ActiveRoom>();
  private matchmakingQueue: QueueTicket[] = [];
  private io: Server;
  private persistence: GameRoomPersistence;
  private turnTimeoutSeconds: number;
  private disconnectGraceSeconds: number;
  private diceRng: () => number;

  constructor(
    io: Server,
    options?: {
      persistence?: GameRoomPersistence;
      turnTimeoutSeconds?: number;
      disconnectGraceSeconds?: number;
      diceRng?: () => number;
    },
  ) {
    this.io = io;
    this.persistence = options?.persistence ?? defaultPrismaPersistence;
    this.turnTimeoutSeconds = options?.turnTimeoutSeconds ?? env.TURN_TIMEOUT_SECONDS;
    this.disconnectGraceSeconds = options?.disconnectGraceSeconds ?? env.DISCONNECT_GRACE_SECONDS;
    this.diceRng = options?.diceRng ?? secureDiceRoll;
  }

  public getRoom(roomCode: string): ActiveRoom | undefined {
    return this.rooms.get(roomCode.toUpperCase());
  }

  public serializeRoom(room: ActiveRoom) {
    return {
      roomCode: room.roomCode,
      roomId: room.roomId,
      gameId: room.gameId,
      hostUserId: room.hostUserId,
      gameType: room.gameType,
      mode: room.mode,
      status: room.status,
      maxPlayers: room.maxPlayers,
      rules: room.rules,
      slots: room.slots.map(({ socketId: _sid, ...publicSlot }) => publicSlot),
      hasActiveGame: room.gameState !== null,
      seq: room.gameState?.seq ?? 0,
    };
  }

  public createOrGetRoom(input: {
    roomCode: string;
    roomId?: string;
    hostUserId: string;
    gameType: 'LUDO' | 'SNAKES_LADDERS';
    mode?: 'PRIVATE_ROOM' | 'FRIENDS' | 'QUICK_MATCH';
    maxPlayers?: number;
    rules?: Partial<LudoRulesConfig | SnakesRulesConfig>;
  }): ActiveRoom {
    const code = input.roomCode.toUpperCase();
    const existing = this.rooms.get(code);
    if (existing) return existing;

    const maxPlayers = Math.min(6, Math.max(2, input.maxPlayers ?? 4));
    const rules: LudoRulesConfig | SnakesRulesConfig =
      input.gameType === 'LUDO'
        ? {
            ...DEFAULT_LUDO_RULES,
            ...(input.rules as Partial<LudoRulesConfig>),
            variant: maxPlayers > 4 ? ('EXTENDED_6' as const) : ('STANDARD_4' as const),
          }
        : {
            ...DEFAULT_SNAKES_RULES,
            ...(input.rules as Partial<SnakesRulesConfig>),
          };

    const room: ActiveRoom = {
      roomCode: code,
      roomId: input.roomId,
      hostUserId: input.hostUserId,
      gameType: input.gameType,
      mode: input.mode ?? 'PRIVATE_ROOM',
      status: 'WAITING',
      maxPlayers,
      rules,
      slots: [],
      gameState: null,
      processedActionIds: new Set<string>(),
      disconnectTimers: new Map(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    this.rooms.set(code, room);
    return room;
  }

  public joinRoom(
    room: ActiveRoom,
    player: {
      userId: string;
      username: string;
      displayName: string;
      avatarId: string;
      socketId: string;
    },
  ): { ok: boolean; error?: string; slot?: ActiveRoomSlot; reconnected?: boolean } {
    const existing = room.slots.find((s) => s.userId === player.userId);
    if (existing) {
      existing.isConnected = true;
      existing.socketId = player.socketId;
      const pendingTimer = room.disconnectTimers.get(player.userId);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        room.disconnectTimers.delete(player.userId);
      }
      if (room.gameState) {
        const gp = room.gameState.players[existing.seatIndex];
        if (gp) gp.isConnected = true;
      }
      room.updatedAt = Date.now();
      return { ok: true, slot: existing, reconnected: true };
    }

    if (room.status !== 'WAITING') {
      return { ok: false, error: 'Cannot join a match already in progress.' };
    }
    if (room.slots.length >= room.maxPlayers) {
      return { ok: false, error: 'Room is full.' };
    }

    const usedSeats = new Set(room.slots.map((s) => s.seatIndex));
    let seatIndex = 0;
    while (usedSeats.has(seatIndex)) seatIndex++;

    const usedColors = new Set(room.slots.map((s) => s.color));
    const color =
      PLAYER_COLOR_ORDER.find((c) => !usedColors.has(c)) ??
      PLAYER_COLOR_ORDER[seatIndex % PLAYER_COLOR_ORDER.length];

    const slot: ActiveRoomSlot = {
      seatIndex,
      userId: player.userId,
      username: player.username,
      displayName: player.displayName,
      avatarId: player.avatarId,
      color,
      type: 'HUMAN',
      isReady: player.userId === room.hostUserId,
      isConnected: true,
      socketId: player.socketId,
    };
    room.slots.push(slot);
    room.slots.sort((a, b) => a.seatIndex - b.seatIndex);
    room.updatedAt = Date.now();
    return { ok: true, slot, reconnected: false };
  }

  public addAISlot(room: ActiveRoom, difficulty: AIDifficulty = 'MEDIUM'): { ok: boolean; error?: string } {
    if (room.status !== 'WAITING') return { ok: false, error: 'Game already started.' };
    if (room.slots.length >= room.maxPlayers) return { ok: false, error: 'Room is full.' };

    const usedSeats = new Set(room.slots.map((s) => s.seatIndex));
    let seatIndex = 0;
    while (usedSeats.has(seatIndex)) seatIndex++;

    const usedColors = new Set(room.slots.map((s) => s.color));
    const color =
      PLAYER_COLOR_ORDER.find((c) => !usedColors.has(c)) ??
      PLAYER_COLOR_ORDER[seatIndex % PLAYER_COLOR_ORDER.length];

    room.slots.push({
      seatIndex,
      displayName: `AI Bot ${seatIndex + 1}`,
      avatarId: ['pebble', 'lumi', 'ember', 'orbit', 'breeze'][seatIndex % 5],
      color,
      type: 'AI',
      aiDifficulty: difficulty,
      isReady: true,
      isConnected: true,
    });
    room.slots.sort((a, b) => a.seatIndex - b.seatIndex);
    return { ok: true };
  }

  public async startGame(room: ActiveRoom, requesterUserId: string): Promise<{ ok: boolean; error?: string }> {
    if (room.hostUserId !== requesterUserId) {
      return { ok: false, error: 'Only the host can start the game.' };
    }
    if (room.status !== 'WAITING') {
      return { ok: false, error: 'Game already started.' };
    }
    if (room.slots.length < 2) {
      return { ok: false, error: 'Need at least 2 players to start.' };
    }
    const allReady = room.slots.every((s) => s.type === 'AI' || s.userId === room.hostUserId || s.isReady);
    if (!allReady) {
      return { ok: false, error: 'All players must be ready first.' };
    }

    const configs: PlayerSlotConfig[] = room.slots.map((slot, idx) => ({
      seatIndex: idx,
      id: slot.userId ?? `ai_${idx}`,
      userId: slot.userId,
      name: slot.displayName,
      avatarId: slot.avatarId,
      color: slot.color,
      type: slot.type,
      aiDifficulty: slot.aiDifficulty,
      isConnected: slot.isConnected,
      isReady: true,
    }));

    room.slots.forEach((s, idx) => (s.seatIndex = idx));
    room.gameState =
      room.gameType === 'LUDO'
        ? createLudoGame(configs, room.rules as Partial<LudoRulesConfig>)
        : createSnakesGame(configs, room.rules as Partial<SnakesRulesConfig>);

    room.status = 'PLAYING';
    room.updatedAt = Date.now();
    room.gameId = await this.persistence.persistGameStart(room, room.gameState);

    this.io.to(room.roomCode).emit('game:started', {
      room: this.serializeRoom(room),
      state: room.gameState,
    });

    this.scheduleTurnGovernance(room);
    return { ok: true };
  }

  public async handleRoll(
    room: ActiveRoom,
    userId: string,
    actionId: string,
  ): Promise<{ ok: boolean; error?: string; duplicate?: boolean }> {
    if (!room.gameState || room.status !== 'PLAYING') {
      return { ok: false, error: 'No active game in this room.' };
    }
    if (room.processedActionIds.has(actionId)) {
      return { ok: true, duplicate: true };
    }
    const slot = room.slots.find((s) => s.userId === userId);
    if (!slot) {
      return { ok: false, error: 'You are not a player in this room.' };
    }

    return this.executeAuthoritativeRoll(room, slot.seatIndex, userId, actionId);
  }

  private async executeAuthoritativeRoll(
    room: ActiveRoom,
    seatIndex: number,
    userId: string | undefined,
    actionId: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const state = room.gameState;
    if (!state) return { ok: false, error: 'No active game.' };

    const result =
      state.gameType === 'LUDO'
        ? rollLudoDice(state, seatIndex, { rng: this.diceRng, actionId })
        : rollSnakesDice(state, seatIndex, { rng: this.diceRng, actionId });

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    room.processedActionIds.add(actionId);
    room.gameState = result.state;
    room.updatedAt = Date.now();

    const diceValue = result.state.currentDice ?? result.state.lastMove?.diceValue;
    await this.persistence.persistMove(
      room.gameId,
      result.state,
      actionId,
      seatIndex,
      userId,
      result.state.lastMove?.type ?? 'ROLL',
      { diceValue, move: result.state.lastMove },
    );

    this.io.to(room.roomCode).emit('game:dice_rolled', {
      seatIndex,
      diceValue,
      seq: result.state.seq,
      actionId,
      lastMove: result.state.lastMove,
      state: result.state,
    });

    await this.afterStateChange(room);
    return { ok: true };
  }

  public async handleMove(
    room: ActiveRoom,
    userId: string,
    tokenIndex: number,
    actionId: string,
  ): Promise<{ ok: boolean; error?: string; duplicate?: boolean }> {
    if (!room.gameState || room.status !== 'PLAYING' || room.gameState.gameType !== 'LUDO') {
      return { ok: false, error: 'No active Ludo game in this room.' };
    }
    if (room.processedActionIds.has(actionId)) {
      return { ok: true, duplicate: true };
    }
    const slot = room.slots.find((s) => s.userId === userId);
    if (!slot) {
      return { ok: false, error: 'You are not a player in this room.' };
    }

    return this.executeAuthoritativeMove(room, slot.seatIndex, userId, tokenIndex, actionId);
  }

  private async executeAuthoritativeMove(
    room: ActiveRoom,
    seatIndex: number,
    userId: string | undefined,
    tokenIndex: number,
    actionId: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const state = room.gameState;
    if (!state || state.gameType !== 'LUDO') return { ok: false, error: 'Not a Ludo game.' };

    const result = moveLudoToken(state, seatIndex, tokenIndex, { actionId });
    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    room.processedActionIds.add(actionId);
    room.gameState = result.state;
    room.updatedAt = Date.now();

    await this.persistence.persistMove(
      room.gameId,
      result.state,
      actionId,
      seatIndex,
      userId,
      'MOVE',
      { tokenIndex, move: result.state.lastMove },
    );

    this.io.to(room.roomCode).emit('game:token_moved', {
      seatIndex,
      tokenIndex,
      seq: result.state.seq,
      actionId,
      lastMove: result.state.lastMove,
      state: result.state,
    });

    await this.afterStateChange(room);
    return { ok: true };
  }

  public async handleResign(room: ActiveRoom, userId: string, actionId: string): Promise<{ ok: boolean; error?: string }> {
    if (!room.gameState || room.status !== 'PLAYING') return { ok: false, error: 'No active game.' };
    const slot = room.slots.find((s) => s.userId === userId);
    if (!slot) return { ok: false, error: 'Not in room.' };

    const result =
      room.gameState.gameType === 'LUDO'
        ? resignLudoPlayer(room.gameState, slot.seatIndex, { actionId })
        : resignSnakesPlayer(room.gameState, slot.seatIndex, { actionId });

    if (!result.ok) return { ok: false, error: result.error };
    room.gameState = result.state;
    room.processedActionIds.add(actionId);
    this.io.to(room.roomCode).emit('game:state_sync', { state: room.gameState, reason: 'PLAYER_RESIGNED' });
    await this.afterStateChange(room);
    return { ok: true };
  }

  public handleDisconnect(roomCode: string, userId: string, socketId: string): void {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) return;
    const slot = room.slots.find((s) => s.userId === userId && s.socketId === socketId);
    if (!slot) return;

    slot.isConnected = false;
    slot.socketId = undefined;
    if (room.gameState) {
      const gp = room.gameState.players[slot.seatIndex];
      if (gp) gp.isConnected = false;
    }
    this.io.to(room.roomCode).emit('room:updated', { room: this.serializeRoom(room) });

    if (room.status === 'PLAYING') {
      const timer = setTimeout(async () => {
        if (!slot.isConnected && room.status === 'PLAYING') {
          await this.handleResign(room, userId, `dc_timeout_${Date.now()}_${slot.seatIndex}`);
        }
      }, this.disconnectGraceSeconds * 1000);
      room.disconnectTimers.set(userId, timer);
    }
  }

  private async afterStateChange(room: ActiveRoom): Promise<void> {
    this.clearTimers(room);
    const state = room.gameState;
    if (!state) return;

    if (state.phase === 'FINISHED') {
      room.status = 'FINISHED';
      const summary =
        state.gameType === 'LUDO'
          ? getLudoResultSummary(state)
          : getSnakesResultSummary(state);

      if (summary) {
        await this.persistence.persistGameFinish(room, summary);
        this.io.to(room.roomCode).emit('game:finished', { summary, state });
      }
      return;
    }

    this.scheduleTurnGovernance(room);
  }

  private clearTimers(room: ActiveRoom): void {
    if (room.turnTimer) {
      clearTimeout(room.turnTimer);
      room.turnTimer = undefined;
    }
    if (room.aiTimer) {
      clearTimeout(room.aiTimer);
      room.aiTimer = undefined;
    }
  }

  private scheduleTurnGovernance(room: ActiveRoom): void {
    this.clearTimers(room);
    const state = room.gameState;
    if (!state || state.phase === 'FINISHED') return;

    const currentSeat = state.currentSeatIndex;
    const slot = room.slots[currentSeat];
    if (!slot) return;

    if (slot.type === 'AI') {
      const delay = getAIThinkDelayMs(slot.aiDifficulty ?? 'MEDIUM');
      room.aiTimer = setTimeout(async () => {
        if (!room.gameState || room.gameState.phase === 'FINISHED') return;
        const actionId = `ai_${room.gameState.seq + 1}_${Date.now()}`;
        if (room.gameState.phase === 'ROLL') {
          await this.executeAuthoritativeRoll(room, currentSeat, undefined, actionId);
        } else if (room.gameState.phase === 'MOVE' && room.gameState.gameType === 'LUDO') {
          const chosen = chooseLudoAIMove(
            room.gameState,
            currentSeat,
            slot.aiDifficulty ?? 'MEDIUM',
          );
          await this.executeAuthoritativeMove(room, currentSeat, undefined, chosen, actionId);
        }
      }, delay);
      return;
    }

    // Turn timeout for human players so no game ever stalls
    const timeoutSec = state.rules.turnTimeoutSeconds || this.turnTimeoutSeconds;
    room.turnTimer = setTimeout(async () => {
      if (!room.gameState || room.gameState.phase === 'FINISHED') return;
      const actionId = `timeout_${room.gameState.seq + 1}_${Date.now()}`;
      if (room.gameState.phase === 'ROLL') {
        await this.executeAuthoritativeRoll(room, currentSeat, slot.userId, actionId);
      } else if (room.gameState.phase === 'MOVE' && room.gameState.gameType === 'LUDO') {
        const autoToken = room.gameState.validTokenIndices[0];
        if (autoToken !== undefined) {
          await this.executeAuthoritativeMove(room, currentSeat, slot.userId, autoToken, actionId);
        }
      }
    }, timeoutSec * 1000);
  }

  public enqueueMatchmaking(ticket: QueueTicket): { matchedRoom?: ActiveRoom; position: number } {
    // Remove duplicate ticket for same user
    this.matchmakingQueue = this.matchmakingQueue.filter((t) => t.userId !== ticket.userId);
    this.matchmakingQueue.push(ticket);

    // Find compatible players (same gameType & desiredPlayers, expanding ELO band over wait time)
    const now = Date.now();
    const candidates = this.matchmakingQueue.filter((t) => {
      if (t.gameType !== ticket.gameType || t.desiredPlayers !== ticket.desiredPlayers) return false;
      const waitSeconds = (now - t.enqueuedAt) / 1000;
      const allowedDiff = 250 + waitSeconds * 25;
      return Math.abs(t.skillRating - ticket.skillRating) <= allowedDiff;
    });

    if (candidates.length >= ticket.desiredPlayers) {
      const selected = candidates.slice(0, ticket.desiredPlayers);
      const selectedIds = new Set(selected.map((s) => s.userId));
      this.matchmakingQueue = this.matchmakingQueue.filter((t) => !selectedIds.has(t.userId));

      const roomCode = generateRoomCode(6);
      const room = this.createOrGetRoom({
        roomCode,
        hostUserId: selected[0].userId,
        gameType: ticket.gameType,
        mode: 'QUICK_MATCH',
        maxPlayers: ticket.desiredPlayers,
      });

      for (const s of selected) {
        this.joinRoom(room, {
          userId: s.userId,
          username: s.username,
          displayName: s.displayName,
          avatarId: s.avatarId,
          socketId: s.socketId,
        });
        const slot = room.slots.find((sl) => sl.userId === s.userId);
        if (slot) slot.isReady = true;
      }

      return { matchedRoom: room, position: 0 };
    }

    return { position: candidates.length };
  }

  public leaveMatchmaking(userId: string): void {
    this.matchmakingQueue = this.matchmakingQueue.filter((t) => t.userId !== userId);
  }
}
