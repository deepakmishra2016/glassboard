import { describe, expect, it } from 'vitest';
import {
  PLAYER_COLOR_ORDER,
  PlayerSlotConfig,
  calculateLevelFromXp,
  chooseLudoAIMove,
  createLudoGame,
  createSnakesGame,
  getAbsoluteTrackIndex,
  getLudoResultSummary,
  getSnakesResultSummary,
  moveLudoToken,
  resignLudoPlayer,
  rollLudoDice,
  rollSnakesDice,
  squareToGridCoords,
} from '../src';

function makeSlots(count: number, aiCount = 0): PlayerSlotConfig[] {
  return Array.from({ length: count }, (_, i) => ({
    seatIndex: i,
    id: `p${i}`,
    userId: i < count - aiCount ? `u${i}` : undefined,
    name: `Player ${i + 1}`,
    avatarId: 'aurora',
    color: PLAYER_COLOR_ORDER[i],
    type: i < count - aiCount ? 'HUMAN' : 'AI',
    aiDifficulty: i < count - aiCount ? undefined : 'HARD',
  }));
}

describe('Ludo Engine — Standard 2-4 Player', () => {
  it('requires a 6 to exit base and grants extra turn on 6', () => {
    let state = createLudoGame(makeSlots(4));
    expect(state.mainTrackLength).toBe(52);
    expect(state.finishProgress).toBe(56);

    // Non-6 skips turn when all tokens are in base
    const r1 = rollLudoDice(state, 0, { forcedDice: 3 });
    expect(r1.ok).toBe(true);
    expect(r1.state.currentSeatIndex).toBe(1);

    // Wrong player cannot roll
    const bad = rollLudoDice(r1.state, 0, { forcedDice: 6 });
    expect(bad.ok).toBe(false);

    // Player 1 rolls 6 -> MOVE phase with all 4 tokens valid
    const r2 = rollLudoDice(r1.state, 1, { forcedDice: 6 });
    expect(r2.ok).toBe(true);
    expect(r2.state.phase).toBe('MOVE');
    expect(r2.state.validTokenIndices).toEqual([0, 1, 2, 3]);

    // Move token 0 out of base -> gets extra turn because of 6
    const m1 = moveLudoToken(r2.state, 1, 0);
    expect(m1.ok).toBe(true);
    expect(m1.state.players[1].tokens[0].progress).toBe(0);
    expect(m1.state.currentSeatIndex).toBe(1);
    expect(m1.state.phase).toBe('ROLL');
  });

  it('captures opponent token on non-safe square and protects tokens on safe squares', () => {
    let state = createLudoGame(makeSlots(2)); // seats map to startIndices 0 and 26
    expect(state.players[0].startTrackIndex).toBe(0);
    expect(state.players[1].startTrackIndex).toBe(26);

    // Manually advance P0 token 0 to abs 28 (non-safe) and P1 token 0 to abs 26 (start)
    state.players[0].tokens[0].progress = 28;
    state.players[1].tokens[0].progress = 0; // abs 26

    // P0 shouldn't move; switch turn to P1
    state.currentSeatIndex = 1;
    let res = rollLudoDice(state, 1, { forcedDice: 2 });
    expect(res.ok).toBe(true);
    res = moveLudoToken(res.state, 1, 0); // P1 moves 26 -> 28, captures P0!
    expect(res.ok).toBe(true);
    expect(res.state.players[0].tokens[0].progress).toBe(-1);
    expect(res.state.players[1].captures).toBe(1);
    expect(res.state.lastMove?.extraTurnReason).toBe('CAPTURE');
    expect(res.state.currentSeatIndex).toBe(1); // Bonus turn for capture!

    // Now test safe square protection (abs 8 is a safe star square)
    state = createLudoGame(makeSlots(2));
    state.players[0].tokens[0].progress = 8; // abs 8 (safe!)
    state.players[1].tokens[0].progress = 32; // (26 + 32) % 52 = 6
    state.currentSeatIndex = 1;
    res = rollLudoDice(state, 1, { forcedDice: 2 }); // moves to abs 8
    res = moveLudoToken(res.state, 1, 0);
    expect(res.state.players[0].tokens[0].progress).toBe(8); // Protected!
    expect(res.state.players[1].captures).toBe(0);
  });

  it('forfeits turn on three consecutive sixes', () => {
    let state = createLudoGame(makeSlots(2), { tripleSixRule: 'FORFEIT_TURN' });
    state = rollLudoDice(state, 0, { forcedDice: 6 }).state;
    state = moveLudoToken(state, 0, 0).state;
    expect(state.consecutiveSixes).toBe(1);

    state = rollLudoDice(state, 0, { forcedDice: 6 }).state;
    state = moveLudoToken(state, 0, 0).state;
    expect(state.consecutiveSixes).toBe(2);

    state = rollLudoDice(state, 0, { forcedDice: 6 }).state;
    expect(state.lastMove?.type).toBe('FORFEIT_TRIPLE_SIX');
    expect(state.currentSeatIndex).toBe(1);
    expect(state.consecutiveSixes).toBe(0);
  });

  it('requires exact roll into home and finishes game with rankings', () => {
    let state = createLudoGame(makeSlots(2), { tokensPerPlayer: 2 });
    state.players[0].tokens[0].progress = 56;
    state.players[0].tokens[0].isFinished = true;
    state.players[0].finishedCount = 1;
    state.players[0].tokens[1].progress = 54; // Needs 2 to finish

    // Roll 5 -> overshoot, no valid moves -> skips turn
    const over = rollLudoDice(state, 0, { forcedDice: 5 });
    expect(over.state.lastMove?.type).toBe('SKIP');
    expect(over.state.currentSeatIndex).toBe(1);

    // Next turn, roll 2 -> exact finish!
    state = rollLudoDice(state, 0, { forcedDice: 2 }).state;
    state = moveLudoToken(state, 0, 1).state;
    expect(state.phase).toBe('FINISHED');
    expect(state.winnerSeatIndex).toBe(0);
    const summary = getLudoResultSummary(state);
    expect(summary?.rankings[0].seatIndex).toBe(0);
    expect(summary?.rankings[0].rank).toBe(1);
  });
});

describe('Ludo Engine — Extended 5-6 Player Variant', () => {
  it('automatically uses extended 72-tile hexagonal ring for 5 and 6 players', () => {
    const s5 = createLudoGame(makeSlots(5));
    expect(s5.rules.variant).toBe('EXTENDED_6');
    expect(s5.mainTrackLength).toBe(72);
    expect(s5.finishProgress).toBe(76);
    expect(s5.players.length).toBe(5);

    const s6 = createLudoGame(makeSlots(6));
    expect(s6.rules.variant).toBe('EXTENDED_6');
    const starts = s6.players.map((p) => p.startTrackIndex);
    expect(starts).toEqual([0, 12, 24, 36, 48, 60]);

    // Verify wrap-around math
    const abs = getAbsoluteTrackIndex(s6, s6.players[5], 15);
    expect(abs).toBe((60 + 15) % 72);
  });

  it('handles resignation gracefully in multiplayer', () => {
    let state = createLudoGame(makeSlots(3));
    state = resignLudoPlayer(state, 0).state;
    expect(state.players[0].isResigned).toBe(true);
    expect(state.currentSeatIndex).toBe(1);
    expect(state.phase).toBe('ROLL');

    state = resignLudoPlayer(state, 1).state;
    expect(state.phase).toBe('FINISHED');
    expect(state.winnerSeatIndex).toBe(2);
  });
});

describe('Snakes & Ladders Engine', () => {
  it('maps squares 1..100 cleanly in boustrophedon zig-zag coordinates', () => {
    expect(squareToGridCoords(1)).toEqual({ row: 9, col: 0 });
    expect(squareToGridCoords(10)).toEqual({ row: 9, col: 9 });
    expect(squareToGridCoords(11)).toEqual({ row: 8, col: 9 });
    expect(squareToGridCoords(20)).toEqual({ row: 8, col: 0 });
    expect(squareToGridCoords(100)).toEqual({ row: 0, col: 0 });
  });

  it('climbs ladders and slides down snakes accurately', () => {
    let state = createSnakesGame(makeSlots(2), { boardPreset: 'CLASSIC' });
    // Roll 4 -> lands on ladder 4 -> climbs to 14
    state = rollSnakesDice(state, 0, { forcedDice: 4 }).state;
    expect(state.players[0].position).toBe(14);
    expect(state.players[0].laddersClimbed).toBe(1);
    expect(state.lastMove?.jump?.type).toBe('LADDER');

    // Roll 3 for P1, then place P1 at 12 and roll 5 -> lands on snake 17 -> slides to 7
    state.players[1].position = 12;
    state = rollSnakesDice(state, 1, { forcedDice: 5 }).state;
    expect(state.players[1].position).toBe(7);
    expect(state.players[1].snakesBitten).toBe(1);
    expect(state.lastMove?.jump?.type).toBe('SNAKE');
  });

  it('supports exact-bounce, exact-stay, and overshoot-wins rules', () => {
    // EXACT_BOUNCE
    let sBounce = createSnakesGame(makeSlots(2), { winRule: 'EXACT_BOUNCE' });
    sBounce.players[0].position = 97;
    sBounce = rollSnakesDice(sBounce, 0, { forcedDice: 5 }).state; // 97 + 5 = 102 -> bounce to 98
    expect(sBounce.players[0].position).toBe(98);
    expect(sBounce.lastMove?.bounced).toBe(true);

    // EXACT_STAY
    let sStay = createSnakesGame(makeSlots(2), { winRule: 'EXACT_STAY' });
    sStay.players[0].position = 97;
    sStay = rollSnakesDice(sStay, 0, { forcedDice: 5 }).state;
    expect(sStay.players[0].position).toBe(97);

    // OVERSHOOT_WINS
    let sOver = createSnakesGame(makeSlots(2), { winRule: 'OVERSHOOT_WINS' });
    sOver.players[0].position = 97;
    sOver = rollSnakesDice(sOver, 0, { forcedDice: 5 }).state;
    expect(sOver.players[0].position).toBe(100);
    expect(sOver.phase).toBe('FINISHED');
    expect(getSnakesResultSummary(sOver)?.winnerSeatIndex).toBe(0);
  });

  it('supports 1-player solo practice and up to 6 players', () => {
    let solo = createSnakesGame(makeSlots(1), { winRule: 'OVERSHOOT_WINS' });
    solo.players[0].position = 96;
    solo = rollSnakesDice(solo, 0, { forcedDice: 4 }).state;
    expect(solo.phase).toBe('FINISHED');
    expect(solo.winnerSeatIndex).toBe(0);

    const six = createSnakesGame(makeSlots(6));
    expect(six.players.length).toBe(6);
  });
});

describe('AI Opponent Engine', () => {
  it('Hard AI prioritizes capturing an opponent token over a random move', () => {
    let state = createLudoGame(makeSlots(2, 1));
    state.players[0].tokens[0].progress = 29; // abs 29 (non-safe!)
    state.players[1].tokens[0].progress = 0; // abs 26 -> needs 3 to capture!
    state.players[1].tokens[1].progress = 10; // abs 36 (safe move, no capture)
    state.currentSeatIndex = 1;
    state = rollLudoDice(state, 1, { forcedDice: 3 }).state;

    const chosen = chooseLudoAIMove(state, 1, 'HARD');
    expect(chosen).toBe(0); // Captures player 0!
  });

  it('Always returns strictly valid token indices across all difficulties', () => {
    const difficulties = ['EASY', 'MEDIUM', 'HARD'] as const;
    for (const diff of difficulties) {
      let state = createLudoGame(makeSlots(4, 3));
      for (let step = 0; step < 60 && state.phase !== 'FINISHED'; step++) {
        const seat = state.currentSeatIndex;
        state = rollLudoDice(state, seat).state;
        if (state.phase === 'MOVE') {
          const idx = chooseLudoAIMove(state, seat, diff);
          expect(state.validTokenIndices).toContain(idx);
          const moved = moveLudoToken(state, seat, idx);
          expect(moved.ok).toBe(true);
          state = moved.state;
        }
      }
    }
  });
});

describe('XP & Level Curve', () => {
  it('computes levels monotonically', () => {
    expect(calculateLevelFromXp(0).level).toBe(1);
    expect(calculateLevelFromXp(250).level).toBe(2);
    expect(calculateLevelFromXp(1000).level).toBeGreaterThan(2);
  });
});
