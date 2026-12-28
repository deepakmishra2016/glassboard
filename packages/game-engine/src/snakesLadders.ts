import {
  DEFAULT_SNAKES_RULES,
  SNAKES_LADDERS_LAYOUTS,
  defaultRng,
  generateActionId,
} from './constants';
import {
  EngineActionResult,
  GameResultSummary,
  PlayerSlotConfig,
  RngFn,
  SnakeOrLadder,
  SnakesGameState,
  SnakesMoveRecord,
  SnakesPlayerState,
  SnakesRulesConfig,
} from './types';

function cloneState(state: SnakesGameState): SnakesGameState {
  return {
    ...state,
    rules: { ...state.rules },
    snakes: state.snakes.map((s) => ({ ...s })),
    ladders: state.ladders.map((l) => ({ ...l })),
    players: state.players.map((p) => ({ ...p })),
    rankings: [...state.rankings],
    history: [...state.history],
  };
}

/**
 * Converts square number (1..100) into 0-based grid coordinates (row 0 = top, col 0 = left)
 * using classic boustrophedon (zig-zag) layout.
 */
export function squareToGridCoords(
  square: number,
  gridSize = 10,
): { row: number; col: number } {
  const clamped = Math.max(1, Math.min(gridSize * gridSize, square));
  const zeroBased = clamped - 1;
  const rowFromBottom = Math.floor(zeroBased / gridSize);
  const colInRow = zeroBased % gridSize;
  const col = rowFromBottom % 2 === 0 ? colInRow : gridSize - 1 - colInRow;
  const row = gridSize - 1 - rowFromBottom;
  return { row, col };
}

export function createSnakesGame(
  playerSlots: PlayerSlotConfig[],
  customRules?: Partial<SnakesRulesConfig>,
  now: number = Date.now(),
): SnakesGameState {
  if (playerSlots.length < 1 || playerSlots.length > 6) {
    throw new Error('Snakes & Ladders supports between 1 and 6 players.');
  }

  const rules: SnakesRulesConfig = {
    ...DEFAULT_SNAKES_RULES,
    ...customRules,
  };

  const layout = SNAKES_LADDERS_LAYOUTS[rules.boardPreset] ?? SNAKES_LADDERS_LAYOUTS.CLASSIC;

  const players: SnakesPlayerState[] = playerSlots.map((slot, idx) => ({
    seatIndex: idx,
    id: slot.id,
    userId: slot.userId,
    name: slot.name,
    avatarId: slot.avatarId,
    color: slot.color,
    type: slot.type,
    aiDifficulty: slot.aiDifficulty,
    aiPersonality: slot.aiPersonality,
    position: 0,
    started: !rules.requireSixToStart,
    rank: null,
    laddersClimbed: 0,
    snakesBitten: 0,
    sixesRolled: 0,
    isConnected: slot.isConnected ?? true,
    isResigned: false,
  }));

  return {
    gameType: 'SNAKES_LADDERS',
    phase: 'ROLL',
    rules,
    boardSize: 100,
    snakes: layout.snakes.map((s) => ({ ...s })),
    ladders: layout.ladders.map((l) => ({ ...l })),
    players,
    currentSeatIndex: 0,
    currentDice: null,
    validAction: 'ROLL',
    rankings: [],
    winnerSeatIndex: null,
    turnStartedAt: now,
    gameStartedAt: now,
    endedAt: null,
    seq: 0,
    lastMove: null,
    history: [],
  };
}

function advanceTurn(state: SnakesGameState, now: number): void {
  const total = state.players.length;
  if (total === 1) {
    state.turnStartedAt = now;
    state.phase = 'ROLL';
    state.validAction = 'ROLL';
    return;
  }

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
  state.phase = 'ROLL';
  state.validAction = 'ROLL';
  state.turnStartedAt = now;
}

function maybeFinishGame(state: SnakesGameState, now: number): boolean {
  const active = state.players.filter((p) => !p.isResigned && p.rank === null);

  if (state.players.length === 1 && state.rankings.length >= 1) {
    state.winnerSeatIndex = state.rankings[0];
    state.phase = 'FINISHED';
    state.validAction = 'NONE';
    state.endedAt = now;
    return true;
  }

  if (!state.rules.continueAfterFirstWinner && state.rankings.length >= 1) {
    state.winnerSeatIndex = state.rankings[0];
    const remaining = [...active].sort((a, b) => b.position - a.position);
    for (const p of remaining) {
      p.rank = state.rankings.length + 1;
      state.rankings.push(p.seatIndex);
    }
    state.phase = 'FINISHED';
    state.validAction = 'NONE';
    state.endedAt = now;
    return true;
  }

  if (active.length <= 1 && state.players.length > 1) {
    if (active.length === 1) {
      active[0].rank = state.rankings.length + 1;
      state.rankings.push(active[0].seatIndex);
    }
    if (state.rankings.length > 0) {
      state.winnerSeatIndex = state.rankings[0];
    }
    state.phase = 'FINISHED';
    state.validAction = 'NONE';
    state.endedAt = now;
    return true;
  }

  return false;
}

export function rollSnakesDice(
  currentState: SnakesGameState,
  seatIndex: number,
  options?: { rng?: RngFn; forcedDice?: number; actionId?: string; now?: number },
): EngineActionResult<SnakesGameState> {
  const now = options?.now ?? Date.now();
  const actionId = options?.actionId ?? generateActionId('snakes_roll');

  if (currentState.phase !== 'ROLL') {
    return { ok: false, state: currentState, error: 'Game is not accepting rolls.' };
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
  const fromPosition = player.position;

  if (diceValue === 6) {
    player.sixesRolled += 1;
  }

  let intermediatePosition = fromPosition;
  let toPosition = fromPosition;
  let bounced = false;
  let jump: SnakeOrLadder | null = null;

  if (!player.started) {
    if (diceValue === 6) {
      player.started = true;
      intermediatePosition = 1;
      toPosition = 1;
    }
  } else {
    const tentative = fromPosition + diceValue;
    if (tentative > state.boardSize) {
      if (state.rules.winRule === 'OVERSHOOT_WINS') {
        intermediatePosition = state.boardSize;
        toPosition = state.boardSize;
      } else if (state.rules.winRule === 'EXACT_BOUNCE') {
        bounced = true;
        const overflow = tentative - state.boardSize;
        intermediatePosition = state.boardSize - overflow;
        toPosition = intermediatePosition;
      } else {
        // EXACT_STAY
        intermediatePosition = fromPosition;
        toPosition = fromPosition;
      }
    } else {
      intermediatePosition = tentative;
      toPosition = tentative;
    }
  }

  // Check ladders and snakes at intermediate position
  if (toPosition > 0 && toPosition < state.boardSize) {
    const ladder = state.ladders.find((l) => l.from === toPosition);
    const snake = state.snakes.find((s) => s.from === toPosition);
    if (ladder) {
      jump = ladder;
      toPosition = ladder.to;
      player.laddersClimbed += 1;
    } else if (snake) {
      jump = snake;
      toPosition = snake.to;
      player.snakesBitten += 1;
    }
  }

  player.position = toPosition;
  state.currentDice = diceValue;
  state.seq += 1;

  if (toPosition === state.boardSize && player.rank === null) {
    player.rank = state.rankings.length + 1;
    state.rankings.push(player.seatIndex);
  }

  const extraTurn =
    diceValue === 6 &&
    state.rules.extraTurnOnSix &&
    player.rank === null;

  const record: SnakesMoveRecord = {
    seq: state.seq,
    actionId,
    type: 'ROLL',
    seatIndex,
    diceValue,
    fromPosition,
    intermediatePosition,
    toPosition,
    jump,
    bounced,
    extraTurn,
    timestamp: now,
  };
  state.lastMove = record;
  state.history.push(record);

  if (maybeFinishGame(state, now)) {
    return { ok: true, state };
  }

  if (extraTurn) {
    state.turnStartedAt = now;
  } else {
    advanceTurn(state, now);
  }

  return { ok: true, state };
}

export function resignSnakesPlayer(
  currentState: SnakesGameState,
  seatIndex: number,
  options?: { actionId?: string; now?: number },
): EngineActionResult<SnakesGameState> {
  const now = options?.now ?? Date.now();
  const actionId = options?.actionId ?? generateActionId('snakes_resign');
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

  const rec: SnakesMoveRecord = {
    seq: state.seq,
    actionId,
    type: 'RESIGN',
    seatIndex,
    fromPosition: player.position,
    intermediatePosition: player.position,
    toPosition: player.position,
    timestamp: now,
  };
  state.lastMove = rec;
  state.history.push(rec);

  if (!maybeFinishGame(state, now) && state.currentSeatIndex === seatIndex) {
    advanceTurn(state, now);
  }

  return { ok: true, state };
}

export function getSnakesResultSummary(state: SnakesGameState): GameResultSummary | null {
  if (state.phase !== 'FINISHED' || state.winnerSeatIndex === null) return null;
  const durationSeconds = Math.max(
    1,
    Math.round(((state.endedAt ?? Date.now()) - state.gameStartedAt) / 1000),
  );
  return {
    gameType: 'SNAKES_LADDERS',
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
          finalPosition: p.position,
          laddersClimbed: p.laddersClimbed,
          snakesBitten: p.snakesBitten,
          sixesRolled: p.sixesRolled,
        },
      };
    }),
    durationSeconds,
    totalMoves: state.history.length,
  };
}
