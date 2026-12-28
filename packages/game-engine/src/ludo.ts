import {
  DEFAULT_LUDO_RULES,
  LUDO_EXTENDED_6_CONFIG,
  LUDO_STANDARD_CONFIG,
  defaultRng,
  generateActionId,
} from './constants';
import {
  EngineActionResult,
  GameResultSummary,
  LudoGameState,
  LudoMoveRecord,
  LudoPlayerState,
  LudoRulesConfig,
  PlayerSlotConfig,
  RngFn,
} from './types';

function cloneState(state: LudoGameState): LudoGameState {
  return {
    ...state,
    rules: { ...state.rules },
    safeTrackIndices: [...state.safeTrackIndices],
    players: state.players.map((p) => ({
      ...p,
      tokens: p.tokens.map((t) => ({ ...t })),
    })),
    validTokenIndices: [...state.validTokenIndices],
    rankings: [...state.rankings],
    turnMovesBackup: state.turnMovesBackup.map((m) => ({
      ...m,
      captured: m.captured.map((c) => ({ ...c })),
    })),
    history: [...state.history],
  };
}

export function createLudoGame(
  playerSlots: PlayerSlotConfig[],
  customRules?: Partial<LudoRulesConfig>,
  now: number = Date.now(),
): LudoGameState {
  if (playerSlots.length < 2 || playerSlots.length > 6) {
    throw new Error('Ludo requires between 2 and 6 players.');
  }

  const autoVariant = playerSlots.length > 4 ? 'EXTENDED_6' : 'STANDARD_4';
  const rules: LudoRulesConfig = {
    ...DEFAULT_LUDO_RULES,
    ...customRules,
    variant:
      playerSlots.length > 4
        ? 'EXTENDED_6'
        : customRules?.variant ?? autoVariant,
  };

  const trackConfig =
    rules.variant === 'EXTENDED_6'
      ? LUDO_EXTENDED_6_CONFIG
      : LUDO_STANDARD_CONFIG;

  const seatsForStandard2 = [0, 2]; // Opposite corners for balanced 2-player Ludo
  const players: LudoPlayerState[] = playerSlots.map((slot, idx) => {
    let trackSlot = idx;
    if (rules.variant === 'STANDARD_4' && playerSlots.length === 2) {
      trackSlot = seatsForStandard2[idx];
    }
    const startTrackIndex = trackConfig.startIndices[trackSlot];
    const tokens = Array.from({ length: rules.tokensPerPlayer }, (_, tIdx) => ({
      id: `${idx}-${tIdx}`,
      tokenIndex: tIdx,
      progress: -1,
      isFinished: false,
    }));

    return {
      seatIndex: idx,
      id: slot.id,
      userId: slot.userId,
      name: slot.name,
      avatarId: slot.avatarId,
      color: slot.color,
      type: slot.type,
      aiDifficulty: slot.aiDifficulty,
      aiPersonality: slot.aiPersonality,
      startTrackIndex,
      tokens,
      finishedCount: 0,
      rank: null,
      captures: 0,
      sixesRolled: 0,
      isConnected: slot.isConnected ?? true,
      isResigned: false,
    };
  });

  return {
    gameType: 'LUDO',
    phase: 'ROLL',
    rules,
    mainTrackLength: trackConfig.mainTrackLength,
    mainTrackSteps: trackConfig.mainTrackSteps,
    homeStretchLength: trackConfig.homeStretchLength,
    finishProgress: trackConfig.finishProgress,
    safeTrackIndices: rules.safeSquaresEnabled ? [...trackConfig.safeIndices] : [],
    players,
    currentSeatIndex: 0,
    currentDice: null,
    consecutiveSixes: 0,
    validTokenIndices: [],
    rankings: [],
    winnerSeatIndex: null,
    turnStartedAt: now,
    gameStartedAt: now,
    endedAt: null,
    seq: 0,
    lastMove: null,
    turnMovesBackup: [],
    history: [],
  };
}

export function getAbsoluteTrackIndex(
  state: Pick<LudoGameState, 'mainTrackLength' | 'mainTrackSteps'>,
  player: Pick<LudoPlayerState, 'startTrackIndex'>,
  progress: number,
): number | null {
  if (progress < 0 || progress >= state.mainTrackSteps) {
    return null;
  }
  return (player.startTrackIndex + progress) % state.mainTrackLength;
}

export function getValidLudoMoves(
  state: LudoGameState,
  seatIndex: number,
  diceValue: number,
): number[] {
  const player = state.players[seatIndex];
  if (!player || player.isResigned || player.rank !== null) return [];

  const valid: number[] = [];
  for (const token of player.tokens) {
    if (token.isFinished) continue;
    if (token.progress === -1) {
      if (diceValue === 6) {
        valid.push(token.tokenIndex);
      }
    } else {
      const next = token.progress + diceValue;
      if (next <= state.finishProgress) {
        valid.push(token.tokenIndex);
      }
    }
  }
  return valid;
}

function advanceTurn(state: LudoGameState, now: number): void {
  const total = state.players.length;
  let next = state.currentSeatIndex;
  for (let i = 1; i <= total; i++) {
    const candidate = (state.currentSeatIndex + i) % total;
    const p = state.players[candidate];
    if (!p.isResigned && p.rank === null) {
      next = candidate;
      break;
    }
  }
  state.currentSeatIndex = next;
  state.currentDice = null;
  state.consecutiveSixes = 0;
  state.validTokenIndices = [];
  state.turnMovesBackup = [];
  state.phase = 'ROLL';
  state.turnStartedAt = now;
}

function maybeFinishGame(state: LudoGameState, now: number): boolean {
  const active = state.players.filter((p) => !p.isResigned && p.rank === null);

  if (!state.rules.continueAfterFirstWinner && state.rankings.length >= 1) {
    state.winnerSeatIndex = state.rankings[0];
    // Assign remaining ranks by progress heuristic
    const remaining = [...active].sort((a, b) => {
      const scoreA = a.tokens.reduce((sum, t) => sum + (t.progress < 0 ? 0 : t.progress + 1), 0);
      const scoreB = b.tokens.reduce((sum, t) => sum + (t.progress < 0 ? 0 : t.progress + 1), 0);
      return scoreB - scoreA;
    });
    for (const p of remaining) {
      p.rank = state.rankings.length + 1;
      state.rankings.push(p.seatIndex);
    }
    state.phase = 'FINISHED';
    state.endedAt = now;
    state.validTokenIndices = [];
    return true;
  }

  if (active.length <= 1) {
    if (active.length === 1) {
      active[0].rank = state.rankings.length + 1;
      state.rankings.push(active[0].seatIndex);
    }
    if (state.rankings.length > 0) {
      state.winnerSeatIndex = state.rankings[0];
    }
    state.phase = 'FINISHED';
    state.endedAt = now;
    state.validTokenIndices = [];
    return true;
  }

  return false;
}

export function rollLudoDice(
  currentState: LudoGameState,
  seatIndex: number,
  options?: { rng?: RngFn; forcedDice?: number; actionId?: string; now?: number },
): EngineActionResult<LudoGameState> {
  const now = options?.now ?? Date.now();
  const actionId = options?.actionId ?? generateActionId('ludo_roll');

  if (currentState.phase !== 'ROLL') {
    return { ok: false, state: currentState, error: 'Cannot roll dice in current phase.' };
  }
  if (currentState.currentSeatIndex !== seatIndex) {
    return { ok: false, state: currentState, error: 'Not your turn.' };
  }

  const diceValue = options?.forcedDice ?? (options?.rng ?? defaultRng)();
  if (!Number.isInteger(diceValue) || diceValue < 1 || diceValue > 6) {
    return { ok: false, state: currentState, error: 'Invalid dice value.' };
  }

  const state = cloneState(currentState);
  const player = state.players[seatIndex];
  state.seq += 1;

  if (diceValue === 6) {
    player.sixesRolled += 1;
    state.consecutiveSixes += 1;
  } else {
    state.consecutiveSixes = 0;
  }

  // Three consecutive sixes handling
  if (diceValue === 6 && state.consecutiveSixes >= 3 && state.rules.tripleSixRule !== 'DISABLED') {
    if (state.rules.tripleSixRule === 'REVERT_TURN_MOVES' && state.turnMovesBackup.length > 0) {
      for (const backup of [...state.turnMovesBackup].reverse()) {
        const mover = state.players[backup.seatIndex];
        const token = mover.tokens[backup.tokenIndex];
        if (token.isFinished) {
          token.isFinished = false;
          mover.finishedCount = Math.max(0, mover.finishedCount - 1);
        }
        token.progress = backup.fromProgress;
        for (const cap of backup.captured) {
          const opp = state.players[cap.seatIndex];
          opp.tokens[cap.tokenIndex].progress = cap.fromProgress;
          mover.captures = Math.max(0, mover.captures - 1);
        }
      }
    }

    const record: LudoMoveRecord = {
      seq: state.seq,
      actionId,
      type: 'FORFEIT_TRIPLE_SIX',
      seatIndex,
      diceValue,
      timestamp: now,
    };
    state.lastMove = record;
    state.history.push(record);
    advanceTurn(state, now);
    return { ok: true, state };
  }

  const validMoves = getValidLudoMoves(state, seatIndex, diceValue);
  state.currentDice = diceValue;
  state.validTokenIndices = validMoves;

  const rollRecord: LudoMoveRecord = {
    seq: state.seq,
    actionId,
    type: validMoves.length === 0 ? 'SKIP' : 'ROLL',
    seatIndex,
    diceValue,
    timestamp: now,
  };
  state.lastMove = rollRecord;
  state.history.push(rollRecord);

  if (validMoves.length === 0) {
    // No legal move: if rolled a 6 and extra turn on six is allowed, still keep turn!
    if (diceValue === 6 && state.rules.extraTurnOnSix) {
      state.currentDice = null;
      state.phase = 'ROLL';
      state.turnStartedAt = now;
    } else {
      advanceTurn(state, now);
    }
    return { ok: true, state };
  }

  state.phase = 'MOVE';
  return { ok: true, state };
}

export function moveLudoToken(
  currentState: LudoGameState,
  seatIndex: number,
  tokenIndex: number,
  options?: { actionId?: string; now?: number },
): EngineActionResult<LudoGameState> {
  const now = options?.now ?? Date.now();
  const actionId = options?.actionId ?? generateActionId('ludo_move');

  if (currentState.phase !== 'MOVE' || currentState.currentDice === null) {
    return { ok: false, state: currentState, error: 'Must roll dice before moving.' };
  }
  if (currentState.currentSeatIndex !== seatIndex) {
    return { ok: false, state: currentState, error: 'Not your turn.' };
  }
  if (!currentState.validTokenIndices.includes(tokenIndex)) {
    return { ok: false, state: currentState, error: 'Invalid token move.' };
  }

  const state = cloneState(currentState);
  const player = state.players[seatIndex];
  const token = player.tokens[tokenIndex];
  const diceValue = state.currentDice!;
  const fromProgress = token.progress;
  const toProgress = fromProgress === -1 ? 0 : fromProgress + diceValue;

  token.progress = toProgress;
  let reachedHome = false;
  if (toProgress === state.finishProgress) {
    token.isFinished = true;
    player.finishedCount += 1;
    reachedHome = true;
  }

  // Capture detection on shared main ring (never inside home stretch or on safe squares)
  const captured: Array<{ seatIndex: number; tokenIndex: number; fromProgress: number }> = [];
  const absTrack = getAbsoluteTrackIndex(state, player, toProgress);
  if (absTrack !== null && !state.safeTrackIndices.includes(absTrack)) {
    for (const opponent of state.players) {
      if (opponent.seatIndex === seatIndex || opponent.isResigned) continue;
      for (const oppToken of opponent.tokens) {
        if (oppToken.isFinished || oppToken.progress < 0) continue;
        const oppAbs = getAbsoluteTrackIndex(state, opponent, oppToken.progress);
        if (oppAbs === absTrack) {
          captured.push({
            seatIndex: opponent.seatIndex,
            tokenIndex: oppToken.tokenIndex,
            fromProgress: oppToken.progress,
          });
          oppToken.progress = -1;
          player.captures += 1;
        }
      }
    }
  }

  // Backup move in case triple-6 revert is enabled
  state.turnMovesBackup.push({
    seatIndex,
    tokenIndex,
    fromProgress,
    captured: captured.map((c) => ({ ...c })),
  });

  // Check player completion
  if (player.finishedCount >= state.rules.tokensPerPlayer && player.rank === null) {
    player.rank = state.rankings.length + 1;
    state.rankings.push(player.seatIndex);
  }

  // Extra turn priority
  let extraTurnReason: 'SIX' | 'CAPTURE' | 'HOME' | null = null;
  if (captured.length > 0 && state.rules.captureBonusTurn && player.rank === null) {
    extraTurnReason = 'CAPTURE';
  } else if (reachedHome && state.rules.homeBonusTurn && player.rank === null) {
    extraTurnReason = 'HOME';
  } else if (diceValue === 6 && state.rules.extraTurnOnSix && player.rank === null) {
    extraTurnReason = 'SIX';
  }

  state.seq += 1;
  const moveRecord: LudoMoveRecord = {
    seq: state.seq,
    actionId,
    type: 'MOVE',
    seatIndex,
    diceValue,
    tokenIndex,
    fromProgress,
    toProgress,
    captured,
    extraTurnReason,
    timestamp: now,
  };
  state.lastMove = moveRecord;
  state.history.push(moveRecord);

  // Check game finish
  if (maybeFinishGame(state, now)) {
    return { ok: true, state };
  }

  if (extraTurnReason !== null) {
    state.currentDice = null;
    state.validTokenIndices = [];
    state.phase = 'ROLL';
    state.turnStartedAt = now;
  } else {
    advanceTurn(state, now);
  }

  return { ok: true, state };
}

export function resignLudoPlayer(
  currentState: LudoGameState,
  seatIndex: number,
  options?: { actionId?: string; now?: number },
): EngineActionResult<LudoGameState> {
  const now = options?.now ?? Date.now();
  const actionId = options?.actionId ?? generateActionId('ludo_resign');
  if (currentState.phase === 'FINISHED') {
    return { ok: false, state: currentState, error: 'Game already finished.' };
  }
  const player = currentState.players[seatIndex];
  if (!player || player.isResigned) {
    return { ok: false, state: currentState, error: 'Invalid player.' };
  }

  const state = cloneState(currentState);
  state.players[seatIndex].isResigned = true;
  state.players[seatIndex].isConnected = false;
  state.seq += 1;

  const rec: LudoMoveRecord = {
    seq: state.seq,
    actionId,
    type: 'RESIGN',
    seatIndex,
    timestamp: now,
  };
  state.lastMove = rec;
  state.history.push(rec);

  if (!maybeFinishGame(state, now) && state.currentSeatIndex === seatIndex) {
    advanceTurn(state, now);
  }

  return { ok: true, state };
}

export function getLudoResultSummary(state: LudoGameState): GameResultSummary | null {
  if (state.phase !== 'FINISHED' || state.winnerSeatIndex === null) return null;
  const durationSeconds = Math.max(
    1,
    Math.round(((state.endedAt ?? Date.now()) - state.gameStartedAt) / 1000),
  );
  return {
    gameType: 'LUDO',
    winnerSeatIndex: state.winnerSeatIndex,
    rankings: state.rankings.map((seat) => {
      const p = state.players[seat];
      return {
        seatIndex: p.seatIndex,
        id: p.id,
        userId: p.userId,
        name: p.name,
        color: p.color,
        rank: p.rank ?? state.players.length,
        type: p.type,
        stats: {
          finishedTokens: p.finishedCount,
          captures: p.captures,
          sixesRolled: p.sixesRolled,
        },
      };
    }),
    durationSeconds,
    totalMoves: state.history.length,
  };
}
