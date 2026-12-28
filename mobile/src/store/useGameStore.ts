import { create } from 'zustand';
import {
  AIDifficulty,
  AI_PROFILES,
  AnyGameState,
  DEFAULT_LUDO_RULES,
  DEFAULT_SNAKES_RULES,
  GameMode,
  GameResultSummary,
  GameType,
  LudoRulesConfig,
  PLAYER_COLOR_ORDER,
  PlayerSlotConfig,
  QUICK_CHAT_PRESETS,
  SnakesRulesConfig,
  chooseLudoAIMove,
  createLudoGame,
  createSnakesGame,
  generateActionId,
  getAIThinkDelayMs,
  getLudoResultSummary,
  getSnakesResultSummary,
  moveLudoToken,
  resignLudoPlayer,
  resignSnakesPlayer,
  rollLudoDice,
  rollSnakesDice,
} from '@glassboard/game-engine';
import { connectSocket, emitWithAck, getSocket } from '../services/socket';

export interface LobbyRoom {
  roomCode: string;
  hostUserId: string;
  gameType: GameType;
  mode: 'PRIVATE_ROOM' | 'FRIENDS' | 'QUICK_MATCH';
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  maxPlayers: number;
  rules: LudoRulesConfig | SnakesRulesConfig;
  slots: Array<{
    seatIndex: number;
    userId?: string;
    username?: string;
    displayName: string;
    avatarId: string;
    color: string;
    type: 'HUMAN' | 'AI';
    aiDifficulty?: AIDifficulty;
    isReady: boolean;
    isConnected: boolean;
  }>;
}

export interface ChatBanner {
  id: string;
  displayName: string;
  text: string;
  emoji: string;
  timestamp: number;
}

export interface FloatingReaction {
  id: string;
  emoji: string;
  xOffset: number;
}

interface GameStoreState {
  selectedGame: GameType;
  selectedMode: GameMode;
  selectedPlayerCount: number;
  playerSlots: PlayerSlotConfig[];
  ludoRules: LudoRulesConfig;
  snakesRules: SnakesRulesConfig;

  isOnline: boolean;
  activeRoom: LobbyRoom | null;
  mySeatIndex: number | null;
  gameState: AnyGameState | null;
  resultSummary: GameResultSummary | null;
  isRolling: boolean;
  connectionError: string | null;
  chatBanners: ChatBanner[];
  reactions: FloatingReaction[];

  setSelectedGame: (game: GameType) => void;
  setSelectedMode: (mode: GameMode) => void;
  setPlayerCount: (count: number) => void;
  updatePlayerSlot: (seatIndex: number, patch: Partial<PlayerSlotConfig>) => void;
  setLudoRules: (patch: Partial<LudoRulesConfig>) => void;
  setSnakesRules: (patch: Partial<SnakesRulesConfig>) => void;

  startLocalMatch: () => void;
  joinOnlineRoom: (roomCode: string, options?: { gameType?: GameType; maxPlayers?: number }) => Promise<void>;
  setOnlineReady: (isReady: boolean) => Promise<void>;
  addOnlineAI: (difficulty: AIDifficulty) => Promise<void>;
  kickOnlinePlayer: (seatIndex: number) => Promise<void>;
  startOnlineMatch: () => Promise<void>;

  rollDice: () => Promise<void>;
  moveToken: (tokenIndex: number) => Promise<void>;
  resignMatch: () => Promise<void>;
  sendQuickChat: (presetId: string) => Promise<void>;
  sendReaction: (emoji: string) => Promise<void>;
  runNextAITurnIfNeeded: () => void;
  resetMatch: () => void;
}

function buildDefaultSlots(count: number, mode: GameMode): PlayerSlotConfig[] {
  const aiFrom = mode === 'AI' ? 1 : count === 1 ? 1 : count;
  const totalSlots = count === 1 ? 2 : count; // 1 player in Ludo plays against 1 AI; Snakes can also be solo!
  return Array.from({ length: totalSlots }, (_, idx) => {
    const isAI = idx >= aiFrom;
    const aiProfile = AI_PROFILES[idx % AI_PROFILES.length];
    return {
      seatIndex: idx,
      id: isAI ? `ai_${idx}` : `local_${idx}`,
      name: isAI ? aiProfile.name : `Player ${idx + 1}`,
      avatarId: isAI ? aiProfile.avatarId : ['aurora', 'nova', 'zephyr', 'lumi', 'orbit', 'coral'][idx % 6],
      color: PLAYER_COLOR_ORDER[idx % PLAYER_COLOR_ORDER.length],
      type: isAI ? 'AI' : 'HUMAN',
      aiDifficulty: isAI ? aiProfile.difficulty : undefined,
      aiPersonality: isAI ? aiProfile.personality : undefined,
      isReady: true,
      isConnected: true,
    };
  });
}

let aiLoopTimer: ReturnType<typeof setTimeout> | null = null;

export const useGameStore = create<GameStoreState>((set, get) => ({
  selectedGame: 'LUDO',
  selectedMode: 'LOCAL',
  selectedPlayerCount: 4,
  playerSlots: buildDefaultSlots(4, 'LOCAL'),
  ludoRules: { ...DEFAULT_LUDO_RULES },
  snakesRules: { ...DEFAULT_SNAKES_RULES },

  isOnline: false,
  activeRoom: null,
  mySeatIndex: null,
  gameState: null,
  resultSummary: null,
  isRolling: false,
  connectionError: null,
  chatBanners: [],
  reactions: [],

  setSelectedGame: (selectedGame) => set({ selectedGame }),
  setSelectedMode: (selectedMode) => {
    const count = get().selectedPlayerCount;
    set({ selectedMode, playerSlots: buildDefaultSlots(count, selectedMode) });
  },
  setPlayerCount: (count) => {
    const mode = get().selectedMode;
    const clamped = Math.min(6, Math.max(1, count));
    const slots =
      get().selectedGame === 'SNAKES_LADDERS' && clamped === 1 && mode === 'LOCAL'
        ? buildDefaultSlots(1, 'LOCAL').slice(0, 1)
        : buildDefaultSlots(clamped, mode);
    set((s) => ({
      selectedPlayerCount: clamped,
      playerSlots: slots,
      ludoRules: {
        ...s.ludoRules,
        variant: clamped > 4 ? 'EXTENDED_6' : 'STANDARD_4',
      },
    }));
  },
  updatePlayerSlot: (seatIndex, patch) =>
    set((s) => ({
      playerSlots: s.playerSlots.map((slot) =>
        slot.seatIndex === seatIndex ? { ...slot, ...patch } : slot,
      ),
    })),
  setLudoRules: (patch) => set((s) => ({ ludoRules: { ...s.ludoRules, ...patch } })),
  setSnakesRules: (patch) => set((s) => ({ snakesRules: { ...s.snakesRules, ...patch } })),

  startLocalMatch: () => {
    if (aiLoopTimer) clearTimeout(aiLoopTimer);
    const { selectedGame, playerSlots, ludoRules, snakesRules } = get();
    const state =
      selectedGame === 'LUDO'
        ? createLudoGame(playerSlots, ludoRules)
        : createSnakesGame(playerSlots, snakesRules);

    set({
      isOnline: false,
      activeRoom: null,
      mySeatIndex: null,
      gameState: state,
      resultSummary: null,
      connectionError: null,
      chatBanners: [],
    });
    get().runNextAITurnIfNeeded();
  },

  joinOnlineRoom: async (roomCode, options) => {
    set({ connectionError: null });
    const socket = await connectSocket();

    socket.off('room:updated');
    socket.off('game:started');
    socket.off('game:dice_rolled');
    socket.off('game:token_moved');
    socket.off('game:state_sync');
    socket.off('game:finished');
    socket.off('game:quick_chat');
    socket.off('game:reaction');

    socket.on('room:updated', ({ room }: { room: LobbyRoom }) => set({ activeRoom: room }));
    socket.on('game:started', ({ room, state }: { room: LobbyRoom; state: AnyGameState }) =>
      set({ activeRoom: room, gameState: state, resultSummary: null, isOnline: true }),
    );
    socket.on('game:dice_rolled', ({ state }: { state: AnyGameState }) =>
      set({ gameState: state, isRolling: false }),
    );
    socket.on('game:token_moved', ({ state }: { state: AnyGameState }) => set({ gameState: state }));
    socket.on('game:state_sync', ({ room, state }: { room?: LobbyRoom; state: AnyGameState }) =>
      set((s) => ({ activeRoom: room ?? s.activeRoom, gameState: state })),
    );
    socket.on('game:finished', ({ summary, state }: { summary: GameResultSummary; state: AnyGameState }) =>
      set({ resultSummary: summary, gameState: state }),
    );
    socket.on('game:quick_chat', (msg: { displayName: string; text: string; emoji: string; timestamp: number }) => {
      const id = `${msg.timestamp}_${Math.random()}`;
      set((s) => ({
        chatBanners: [...s.chatBanners.slice(-2), { id, displayName: msg.displayName, text: msg.text, emoji: msg.emoji, timestamp: msg.timestamp }],
      }));
      setTimeout(() => {
        set((s) => ({ chatBanners: s.chatBanners.filter((b) => b.id !== id) }));
      }, 3200);
    });
    socket.on('game:reaction', (r: { emoji: string }) => {
      const id = `${Date.now()}_${Math.random()}`;
      set((s) => ({
        reactions: [...s.reactions.slice(-6), { id, emoji: r.emoji, xOffset: (Math.random() - 0.5) * 160 }],
      }));
      setTimeout(() => {
        set((s) => ({ reactions: s.reactions.filter((item) => item.id !== id) }));
      }, 1800);
    });

    const ack = await emitWithAck<{ ok: boolean; error?: string; room?: LobbyRoom; seatIndex?: number }>(
      socket,
      'room:join',
      {
        roomCode: roomCode.toUpperCase(),
        gameType: options?.gameType,
        maxPlayers: options?.maxPlayers,
      },
    );

    if (!ack.ok || !ack.room) {
      set({ connectionError: ack.error ?? 'Failed to join room.' });
      throw new Error(ack.error ?? 'Failed to join room.');
    }

    set({
      isOnline: true,
      activeRoom: ack.room,
      mySeatIndex: ack.seatIndex ?? null,
      selectedGame: ack.room.gameType,
    });
  },

  setOnlineReady: async (isReady) => {
    const socket = getSocket();
    const room = get().activeRoom;
    if (!socket || !room) return;
    await emitWithAck(socket, 'room:ready', { roomCode: room.roomCode, isReady });
  },

  addOnlineAI: async (difficulty) => {
    const socket = getSocket();
    const room = get().activeRoom;
    if (!socket || !room) return;
    await emitWithAck(socket, 'room:add_ai', { roomCode: room.roomCode, difficulty });
  },

  kickOnlinePlayer: async (seatIndex) => {
    const socket = getSocket();
    const room = get().activeRoom;
    if (!socket || !room) return;
    await emitWithAck(socket, 'room:kick', { roomCode: room.roomCode, seatIndex });
  },

  startOnlineMatch: async () => {
    const socket = getSocket();
    const room = get().activeRoom;
    if (!socket || !room) return;
    const res = await emitWithAck<{ ok: boolean; error?: string }>(socket, 'room:start', {
      roomCode: room.roomCode,
    });
    if (!res.ok) throw new Error(res.error ?? 'Could not start match.');
  },

  rollDice: async () => {
    const { gameState, isOnline, activeRoom, isRolling } = get();
    if (!gameState || gameState.phase !== 'ROLL' || isRolling) return;

    if (isOnline && activeRoom) {
      const socket = getSocket();
      if (!socket) return;
      set({ isRolling: true });
      const res = await emitWithAck<{ ok: boolean; error?: string }>(socket, 'game:roll', {
        roomCode: activeRoom.roomCode,
        actionId: generateActionId('roll'),
      });
      if (!res.ok) {
        set({ isRolling: false, connectionError: res.error ?? 'Roll failed.' });
      }
      return;
    }

    // Local / AI roll
    set({ isRolling: true });
    setTimeout(() => {
      const current = get().gameState;
      if (!current || current.phase !== 'ROLL') {
        set({ isRolling: false });
        return;
      }
      const next =
        current.gameType === 'LUDO'
          ? rollLudoDice(current, current.currentSeatIndex)
          : rollSnakesDice(current, current.currentSeatIndex);

      if (!next.ok) {
        set({ isRolling: false });
        return;
      }

      const summary =
        next.state.phase === 'FINISHED'
          ? next.state.gameType === 'LUDO'
            ? getLudoResultSummary(next.state)
            : getSnakesResultSummary(next.state)
          : null;

      set({ gameState: next.state, isRolling: false, resultSummary: summary });
      get().runNextAITurnIfNeeded();
    }, 340);
  },

  moveToken: async (tokenIndex) => {
    const { gameState, isOnline, activeRoom } = get();
    if (!gameState || gameState.gameType !== 'LUDO' || gameState.phase !== 'MOVE') return;

    if (isOnline && activeRoom) {
      const socket = getSocket();
      if (!socket) return;
      await emitWithAck(socket, 'game:move', {
        roomCode: activeRoom.roomCode,
        tokenIndex,
        actionId: generateActionId('move'),
      });
      return;
    }

    const res = moveLudoToken(gameState, gameState.currentSeatIndex, tokenIndex);
    if (!res.ok) return;
    const summary = res.state.phase === 'FINISHED' ? getLudoResultSummary(res.state) : null;
    set({ gameState: res.state, resultSummary: summary });
    get().runNextAITurnIfNeeded();
  },

  resignMatch: async () => {
    const { gameState, isOnline, activeRoom, mySeatIndex } = get();
    if (!gameState) return;
    if (isOnline && activeRoom) {
      const socket = getSocket();
      if (socket) {
        await emitWithAck(socket, 'game:resign', {
          roomCode: activeRoom.roomCode,
          actionId: generateActionId('resign'),
        });
      }
      return;
    }
    const seat = mySeatIndex ?? gameState.currentSeatIndex;
    const res =
      gameState.gameType === 'LUDO'
        ? resignLudoPlayer(gameState, seat)
        : resignSnakesPlayer(gameState, seat);
    if (res.ok) {
      const summary =
        res.state.gameType === 'LUDO'
          ? getLudoResultSummary(res.state)
          : getSnakesResultSummary(res.state);
      set({ gameState: res.state, resultSummary: summary });
    }
  },

  sendQuickChat: async (presetId) => {
    const preset = QUICK_CHAT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const { isOnline, activeRoom } = get();
    if (isOnline && activeRoom) {
      const socket = getSocket();
      if (socket) {
        await emitWithAck(socket, 'game:quick_chat', { roomCode: activeRoom.roomCode, presetId });
      }
      return;
    }
    const id = `local_${Date.now()}`;
    set((s) => ({
      chatBanners: [...s.chatBanners.slice(-2), { id, displayName: 'You', text: preset.text, emoji: preset.emoji, timestamp: Date.now() }],
    }));
    setTimeout(() => set((s) => ({ chatBanners: s.chatBanners.filter((b) => b.id !== id) })), 2600);
  },

  sendReaction: async (emoji) => {
    const { isOnline, activeRoom } = get();
    if (isOnline && activeRoom) {
      const socket = getSocket();
      if (socket) {
        await emitWithAck(socket, 'game:reaction', { roomCode: activeRoom.roomCode, emoji });
      }
      return;
    }
    const id = `r_${Date.now()}_${Math.random()}`;
    set((s) => ({
      reactions: [...s.reactions.slice(-6), { id, emoji, xOffset: (Math.random() - 0.5) * 160 }],
    }));
    setTimeout(() => set((s) => ({ reactions: s.reactions.filter((r) => r.id !== id) })), 1800);
  },

  runNextAITurnIfNeeded: () => {
    if (aiLoopTimer) clearTimeout(aiLoopTimer);
    const { gameState, isOnline } = get();
    if (isOnline || !gameState || gameState.phase === 'FINISHED') return;

    const currentPlayer = gameState.players[gameState.currentSeatIndex];
    if (!currentPlayer || currentPlayer.type !== 'AI') return;

    const delay = getAIThinkDelayMs(currentPlayer.aiDifficulty ?? 'MEDIUM');
    aiLoopTimer = setTimeout(() => {
      const state = get().gameState;
      if (!state || state.phase === 'FINISHED') return;
      const p = state.players[state.currentSeatIndex];
      if (!p || p.type !== 'AI') return;

      if (state.phase === 'ROLL') {
        get().rollDice();
      } else if (state.phase === 'MOVE' && state.gameType === 'LUDO') {
        const chosen = chooseLudoAIMove(state, state.currentSeatIndex, p.aiDifficulty ?? 'MEDIUM');
        get().moveToken(chosen);
      }
    }, delay);
  },

  resetMatch: () => {
    if (aiLoopTimer) clearTimeout(aiLoopTimer);
    set({ gameState: null, resultSummary: null, isRolling: false, activeRoom: null, mySeatIndex: null });
  },
}));
