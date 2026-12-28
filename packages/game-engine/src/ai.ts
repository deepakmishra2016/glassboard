import { getAbsoluteTrackIndex } from './ludo';
import { AIDifficulty, LudoGameState } from './types';

function countOpponentThreatAt(
  state: LudoGameState,
  seatIndex: number,
  targetAbsTrack: number,
): number {
  if (state.safeTrackIndices.includes(targetAbsTrack)) return 0;
  let threats = 0;
  for (const opp of state.players) {
    if (opp.seatIndex === seatIndex || opp.isResigned) continue;
    for (const oppToken of opp.tokens) {
      if (oppToken.isFinished || oppToken.progress < 0 || oppToken.progress >= state.mainTrackSteps) {
        continue;
      }
      const oppAbs = getAbsoluteTrackIndex(state, opp, oppToken.progress);
      if (oppAbs === null) continue;
      // Distance ahead from opponent to our target square (1..6 means danger!)
      const dist = (targetAbsTrack - oppAbs + state.mainTrackLength) % state.mainTrackLength;
      if (dist >= 1 && dist <= 6) {
        threats += 1;
      }
    }
  }
  return threats;
}

function wouldCaptureOpponent(
  state: LudoGameState,
  seatIndex: number,
  targetAbsTrack: number | null,
): number {
  if (targetAbsTrack === null || state.safeTrackIndices.includes(targetAbsTrack)) return 0;
  let hits = 0;
  for (const opp of state.players) {
    if (opp.seatIndex === seatIndex || opp.isResigned) continue;
    for (const oppToken of opp.tokens) {
      if (oppToken.isFinished || oppToken.progress < 0) continue;
      const oppAbs = getAbsoluteTrackIndex(state, opp, oppToken.progress);
      if (oppAbs === targetAbsTrack) hits += 1;
    }
  }
  return hits;
}

/**
 * Selects a legal Ludo token index using the AI's difficulty tier.
 * Guarantees the returned tokenIndex is strictly inside state.validTokenIndices.
 */
export function chooseLudoAIMove(
  state: LudoGameState,
  seatIndex: number,
  difficulty: AIDifficulty = 'MEDIUM',
  randomFn: () => number = Math.random,
): number {
  const valid = state.validTokenIndices;
  if (valid.length === 0) {
    throw new Error('No valid moves available for AI.');
  }
  if (valid.length === 1) {
    return valid[0];
  }

  const player = state.players[seatIndex];
  const dice = state.currentDice ?? 1;

  // EASY: Mostly playful/random with slight preference for exiting base or reaching home
  if (difficulty === 'EASY') {
    const finishing = valid.find((idx) => player.tokens[idx].progress + dice === state.finishProgress);
    if (finishing !== undefined && randomFn() < 0.7) return finishing;
    const leavingBase = valid.find((idx) => player.tokens[idx].progress === -1);
    if (leavingBase !== undefined && randomFn() < 0.55) return leavingBase;
    return valid[Math.floor(randomFn() * valid.length)];
  }

  // Score every legal move
  let bestIdx = valid[0];
  let bestScore = -Infinity;

  for (const tokenIdx of valid) {
    const token = player.tokens[tokenIdx];
    const fromProg = token.progress;
    const toProg = fromProg === -1 ? 0 : fromProg + dice;
    const fromAbs = getAbsoluteTrackIndex(state, player, fromProg);
    const toAbs = getAbsoluteTrackIndex(state, player, toProg);

    let score = 0;

    // Reaching home triangle
    if (toProg === state.finishProgress) {
      score += difficulty === 'HARD' ? 140 : 100;
    }

    // Entering protected colored home stretch
    if (fromProg < state.mainTrackSteps && toProg >= state.mainTrackSteps && toProg < state.finishProgress) {
      score += difficulty === 'HARD' ? 85 : 60;
    }

    // Capturing opponent token
    const captures = wouldCaptureOpponent(state, seatIndex, toAbs);
    if (captures > 0) {
      score += (difficulty === 'HARD' ? 130 : 90) * captures;
    }

    // Leaving base yard to get more tokens active
    if (fromProg === -1) {
      const tokensOut = player.tokens.filter((t) => t.progress >= 0 && !t.isFinished).length;
      score += tokensOut === 0 ? 110 : tokensOut === 1 ? 65 : 42;
    }

    // Landing on a safe star/start square
    if (toAbs !== null && state.safeTrackIndices.includes(toAbs)) {
      score += difficulty === 'HARD' ? 40 : 25;
    }

    // Threat avoidance & escaping danger (stronger in HARD)
    if (difficulty === 'HARD') {
      const currentThreat = fromAbs !== null ? countOpponentThreatAt(state, seatIndex, fromAbs) : 0;
      const newThreat = toAbs !== null ? countOpponentThreatAt(state, seatIndex, toAbs) : 0;
      // Reward moving out of danger proportionally to how far along the token is!
      score += (currentThreat - newThreat) * (18 + Math.max(0, fromProg) * 0.4);
      // Slight penalty for sitting in immediate threat if avoidable
      score -= newThreat * 12;
      // Advance tokens further along to pressure opponents
      score += Math.max(0, toProg) * 0.6;
      // Prefer moving behind enemy tokens to stalk them
      if (toAbs !== null) {
        for (const opp of state.players) {
          if (opp.seatIndex === seatIndex || opp.isResigned) continue;
          for (const oppToken of opp.tokens) {
            if (oppToken.isFinished || oppToken.progress < 0) continue;
            const oppAbs = getAbsoluteTrackIndex(state, opp, oppToken.progress);
            if (oppAbs === null || state.safeTrackIndices.includes(oppAbs)) continue;
            const chaseDist = (oppAbs - toAbs + state.mainTrackLength) % state.mainTrackLength;
            if (chaseDist >= 1 && chaseDist <= 6) {
              score += 14;
            }
          }
        }
      }
    } else {
      // MEDIUM: gentle progress preference + small randomness for natural feel
      score += Math.max(0, toProg) * 0.4 + randomFn() * 10;
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = tokenIdx;
    }
  }

  return bestIdx;
}

export function getAIThinkDelayMs(difficulty: AIDifficulty = 'MEDIUM'): number {
  switch (difficulty) {
    case 'EASY':
      return 950;
    case 'MEDIUM':
      return 750;
    case 'HARD':
      return 600;
  }
}

export function getAIQuickReaction(
  event: 'CAPTURE' | 'GOT_CAPTURED' | 'LADDER' | 'SNAKE' | 'WIN' | 'SIX',
): string | null {
  const pool: Record<typeof event, string[]> = {
    CAPTURE: ['oops', 'well_played'],
    GOT_CAPTURED: ['oops'],
    LADDER: ['well_played'],
    SNAKE: ['oops'],
    WIN: ['gg', 'congrats'],
    SIX: ['well_played'],
  };
  const choices = pool[event];
  if (!choices || choices.length === 0) return null;
  return choices[Math.floor(Math.random() * choices.length)];
}
