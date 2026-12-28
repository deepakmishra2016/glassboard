export type GameType = 'LUDO' | 'SNAKES_LADDERS';

export type GameMode =
  | 'LOCAL'
  | 'AI'
  | 'PRIVATE_ROOM'
  | 'QUICK_MATCH'
  | 'FRIENDS';

export type PlayerType = 'HUMAN' | 'AI';

export type AIDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

export type PlayerColor =
  | 'ruby'
  | 'sapphire'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'coral';

export type LudoVariant = 'STANDARD_4' | 'EXTENDED_6';

export type SnakesBoardPreset = 'CLASSIC' | 'ROYAL_GARDEN';

export type SnakesWinRule = 'EXACT_BOUNCE' | 'EXACT_STAY' | 'OVERSHOOT_WINS';

export type TripleSixRule = 'FORFEIT_TURN' | 'REVERT_TURN_MOVES' | 'DISABLED';

export type GamePhase =
  | 'WAITING'
  | 'ROLL'
  | 'MOVE'
  | 'FINISHED';

export interface PlayerSlotConfig {
  seatIndex: number;
  id: string;
  userId?: string;
  name: string;
  avatarId: string;
  color: PlayerColor;
  type: PlayerType;
  aiDifficulty?: AIDifficulty;
  aiPersonality?: string;
  isConnected?: boolean;
  isReady?: boolean;
}

export interface LudoRulesConfig {
  variant: LudoVariant;
  tokensPerPlayer: number; // default 4
  extraTurnOnSix: boolean;
  tripleSixRule: TripleSixRule;
  captureBonusTurn: boolean;
  homeBonusTurn: boolean;
  safeSquaresEnabled: boolean;
  turnTimeoutSeconds: number;
  maxGameDurationMinutes: number; // 0 = unlimited
  continueAfterFirstWinner: boolean;
}

export interface SnakesRulesConfig {
  boardPreset: SnakesBoardPreset;
  winRule: SnakesWinRule;
  extraTurnOnSix: boolean;
  requireSixToStart: boolean;
  turnTimeoutSeconds: number;
  maxGameDurationMinutes: number; // 0 = unlimited
  continueAfterFirstWinner: boolean;
}

export type GameRulesConfig = LudoRulesConfig | SnakesRulesConfig;

export interface LudoTokenState {
  id: string; // e.g. "0-0"
  tokenIndex: number; // 0..3
  /**
   * -1 = in base yard
   * 0..(homeStretchLength - 1) relative step on main track -> represented via progress:
   * progress: -1 (base), 0..(mainTrackSteps - 1) (on ring), mainTrackSteps..(mainTrackSteps + homeStretchLength - 1) (in home stretch), mainTrackSteps + homeStretchLength (finished/home!)
   */
  progress: number;
  isFinished: boolean;
}

export interface LudoPlayerState {
  seatIndex: number;
  id: string;
  userId?: string;
  name: string;
  avatarId: string;
  color: PlayerColor;
  type: PlayerType;
  aiDifficulty?: AIDifficulty;
  aiPersonality?: string;
  startTrackIndex: number;
  tokens: LudoTokenState[];
  finishedCount: number;
  rank: number | null;
  captures: number;
  sixesRolled: number;
  isConnected: boolean;
  isResigned: boolean;
}

export interface LudoMoveRecord {
  seq: number;
  actionId: string;
  type: 'ROLL' | 'MOVE' | 'SKIP' | 'FORFEIT_TRIPLE_SIX' | 'RESIGN' | 'TIMEOUT';
  seatIndex: number;
  diceValue?: number;
  tokenIndex?: number;
  fromProgress?: number;
  toProgress?: number;
  captured?: Array<{ seatIndex: number; tokenIndex: number; fromProgress: number }>;
  extraTurnReason?: 'SIX' | 'CAPTURE' | 'HOME' | null;
  timestamp: number;
}

export interface LudoGameState {
  gameType: 'LUDO';
  phase: GamePhase;
  rules: LudoRulesConfig;
  mainTrackLength: number; // 52 for STANDARD_4, 72 for EXTENDED_6
  mainTrackSteps: number; // 51 for STANDARD_4 (0..50 before home lane), 71 for EXTENDED_6
  homeStretchLength: number; // 5 colored lane squares + 1 final home square (= 6 total steps to finish)
  finishProgress: number; // mainTrackSteps + homeStretchLength (57 for standard, 77 for extended)
  safeTrackIndices: number[];
  players: LudoPlayerState[];
  currentSeatIndex: number;
  currentDice: number | null;
  consecutiveSixes: number;
  validTokenIndices: number[];
  rankings: number[]; // seatIndices in finish order
  winnerSeatIndex: number | null;
  turnStartedAt: number;
  gameStartedAt: number;
  endedAt: number | null;
  seq: number;
  lastMove: LudoMoveRecord | null;
  turnMovesBackup: Array<{
    seatIndex: number;
    tokenIndex: number;
    fromProgress: number;
    captured: Array<{ seatIndex: number; tokenIndex: number; fromProgress: number }>;
  }>;
  history: LudoMoveRecord[];
}

export interface SnakeOrLadder {
  from: number;
  to: number;
  type: 'SNAKE' | 'LADDER';
}

export interface SnakesPlayerState {
  seatIndex: number;
  id: string;
  userId?: string;
  name: string;
  avatarId: string;
  color: PlayerColor;
  type: PlayerType;
  aiDifficulty?: AIDifficulty;
  aiPersonality?: string;
  position: number; // 0 (off-board start) .. 100
  started: boolean;
  rank: number | null;
  laddersClimbed: number;
  snakesBitten: number;
  sixesRolled: number;
  isConnected: boolean;
  isResigned: boolean;
}

export interface SnakesMoveRecord {
  seq: number;
  actionId: string;
  type: 'ROLL' | 'RESIGN' | 'TIMEOUT';
  seatIndex: number;
  diceValue?: number;
  fromPosition: number;
  intermediatePosition: number; // after dice roll before snake/ladder
  toPosition: number;
  jump?: SnakeOrLadder | null;
  bounced?: boolean;
  extraTurn?: boolean;
  timestamp: number;
}

export interface SnakesGameState {
  gameType: 'SNAKES_LADDERS';
  phase: GamePhase;
  rules: SnakesRulesConfig;
  boardSize: number; // 100
  snakes: SnakeOrLadder[];
  ladders: SnakeOrLadder[];
  players: SnakesPlayerState[];
  currentSeatIndex: number;
  currentDice: number | null;
  validAction: 'ROLL' | 'NONE';
  rankings: number[];
  winnerSeatIndex: number | null;
  turnStartedAt: number;
  gameStartedAt: number;
  endedAt: number | null;
  seq: number;
  lastMove: SnakesMoveRecord | null;
  history: SnakesMoveRecord[];
}

export type AnyGameState = LudoGameState | SnakesGameState;

export type RngFn = () => number; // Returns integer 1..6 inclusive

export interface QuickChatPreset {
  id: string;
  text: string;
  emoji: string;
}

export interface GameResultSummary {
  gameType: GameType;
  winnerSeatIndex: number;
  rankings: Array<{
    seatIndex: number;
    id: string;
    userId?: string;
    name: string;
    color: PlayerColor;
    rank: number;
    type: PlayerType;
    stats: Record<string, number>;
  }>;
  durationSeconds: number;
  totalMoves: number;
}

export interface EngineActionResult<TState> {
  ok: boolean;
  state: TState;
  error?: string;
}
