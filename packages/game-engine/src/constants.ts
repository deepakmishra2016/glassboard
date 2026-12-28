import {
  AIDifficulty,
  LudoRulesConfig,
  PlayerColor,
  QuickChatPreset,
  SnakeOrLadder,
  SnakesBoardPreset,
  SnakesRulesConfig,
} from './types';

export const PLAYER_COLOR_PALETTE: Record<
  PlayerColor,
  { name: string; primary: string; light: string; dark: string; glow: string }
> = {
  ruby: {
    name: 'Ruby',
    primary: '#EF4444',
    light: '#FEE2E2',
    dark: '#B91C1C',
    glow: 'rgba(239, 68, 68, 0.35)',
  },
  sapphire: {
    name: 'Sapphire',
    primary: '#3B82F6',
    light: '#DBEAFE',
    dark: '#1D4ED8',
    glow: 'rgba(59, 130, 246, 0.35)',
  },
  emerald: {
    name: 'Emerald',
    primary: '#10B981',
    light: '#D1FAE5',
    dark: '#047857',
    glow: 'rgba(16, 185, 129, 0.35)',
  },
  amber: {
    name: 'Amber',
    primary: '#F59E0B',
    light: '#FEF3C7',
    dark: '#B45309',
    glow: 'rgba(245, 158, 11, 0.35)',
  },
  violet: {
    name: 'Violet',
    primary: '#8B5CF6',
    light: '#EDE9FE',
    dark: '#6D28D9',
    glow: 'rgba(139, 92, 246, 0.35)',
  },
  coral: {
    name: 'Coral',
    primary: '#F472B6',
    light: '#FCE7F3',
    dark: '#BE185D',
    glow: 'rgba(244, 114, 182, 0.35)',
  },
};

export const PLAYER_COLOR_ORDER: PlayerColor[] = [
  'ruby',
  'sapphire',
  'emerald',
  'amber',
  'violet',
  'coral',
];

export const AVATAR_CATALOG = [
  { id: 'aurora', label: 'Aurora', emoji: '🦊', accent: '#F97316' },
  { id: 'nova', label: 'Nova', emoji: '🐼', accent: '#3B82F6' },
  { id: 'zephyr', label: 'Zephyr', emoji: '🦁', accent: '#F59E0B' },
  { id: 'lumi', label: 'Lumi', emoji: '🐱', accent: '#EC4899' },
  { id: 'orbit', label: 'Orbit', emoji: '🦉', accent: '#8B5CF6' },
  { id: 'coral', label: 'Coral', emoji: '🐬', accent: '#06B6D4' },
  { id: 'moss', label: 'Moss', emoji: '🐸', accent: '#10B981' },
  { id: 'ember', label: 'Ember', emoji: '🐲', accent: '#EF4444' },
  { id: 'pebble', label: 'Pebble', emoji: '🐧', accent: '#6366F1' },
  { id: 'sol', label: 'Sol', emoji: '🦄', accent: '#A855F7' },
  { id: 'breeze', label: 'Breeze', emoji: '🐨', accent: '#14B8A6' },
  { id: 'star', label: 'Star', emoji: '🐺', accent: '#64748B' },
] as const;

export interface AIPersonalityProfile {
  name: string;
  avatarId: string;
  personality: string;
  difficulty: AIDifficulty;
  thinkDelayMs: number;
}

export const AI_PROFILES: AIPersonalityProfile[] = [
  {
    name: 'Milo Bot',
    avatarId: 'pebble',
    personality: 'Cheerful beginner who loves rolling sixes.',
    difficulty: 'EASY',
    thinkDelayMs: 900,
  },
  {
    name: 'Aria AI',
    avatarId: 'lumi',
    personality: 'Balanced tactician who values safe squares.',
    difficulty: 'MEDIUM',
    thinkDelayMs: 750,
  },
  {
    name: 'Vortex Pro',
    avatarId: 'ember',
    personality: 'Aggressive strategist hunting captures.',
    difficulty: 'HARD',
    thinkDelayMs: 650,
  },
  {
    name: 'Kairo',
    avatarId: 'orbit',
    personality: 'Calm finisher focused on home stretches.',
    difficulty: 'HARD',
    thinkDelayMs: 700,
  },
  {
    name: 'Sunny',
    avatarId: 'breeze',
    personality: 'Friendly casual player for relaxed games.',
    difficulty: 'EASY',
    thinkDelayMs: 950,
  },
  {
    name: 'Nyx',
    avatarId: 'star',
    personality: 'Calculated risk-taker on every roll.',
    difficulty: 'MEDIUM',
    thinkDelayMs: 800,
  },
];

export const QUICK_CHAT_PRESETS: QuickChatPreset[] = [
  { id: 'gg', text: 'Good game!', emoji: '🤝' },
  { id: 'your_turn', text: 'Your turn!', emoji: '🎲' },
  { id: 'well_played', text: 'Well played!', emoji: '👏' },
  { id: 'play_again', text: "Let's play again!", emoji: '🔄' },
  { id: 'oops', text: 'Oops!', emoji: '😅' },
  { id: 'congrats', text: 'Congratulations!', emoji: '🎉' },
];

export const REACTION_EMOJIS = ['🎉', '🔥', '😮', '😂', '👏', '🍀', '💎', '👑'];

export const DEFAULT_LUDO_RULES: LudoRulesConfig = {
  variant: 'STANDARD_4',
  tokensPerPlayer: 4,
  extraTurnOnSix: true,
  tripleSixRule: 'FORFEIT_TURN',
  captureBonusTurn: true,
  homeBonusTurn: true,
  safeSquaresEnabled: true,
  turnTimeoutSeconds: 30,
  maxGameDurationMinutes: 0,
  continueAfterFirstWinner: false,
};

export const DEFAULT_SNAKES_RULES: SnakesRulesConfig = {
  boardPreset: 'CLASSIC',
  winRule: 'EXACT_BOUNCE',
  extraTurnOnSix: true,
  requireSixToStart: false,
  turnTimeoutSeconds: 25,
  maxGameDurationMinutes: 0,
  continueAfterFirstWinner: false,
};

/**
 * Standard 4-player Ludo track configuration:
 * - 52-square main perimeter track (indices 0..51)
 * - 4 player start squares at 0, 13, 26, 39
 * - 8 safe squares (4 start squares + 4 star squares at +8 offset)
 */
export const LUDO_STANDARD_CONFIG = {
  mainTrackLength: 52,
  mainTrackSteps: 51, // progress 0..50 on outer ring; 51..55 colored home lane; 56 home triangle
  homeStretchLength: 5, // 5 colored home lane squares + 1 final finish step
  finishProgress: 56, // 51 + 5
  startIndices: [0, 13, 26, 39],
  safeIndices: [0, 8, 13, 21, 26, 34, 39, 47],
};

/**
 * Extended 5-6 player Ludo hexagonal ring board variant:
 * Clearly distinct from standard 4-player Ludo:
 * - 72-square main perimeter ring (indices 0..71)
 * - 6 evenly spaced start squares at 0, 12, 24, 36, 48, 60
 * - 12 safe squares (6 start squares + 6 star squares at +7 offset)
 */
export const LUDO_EXTENDED_6_CONFIG = {
  mainTrackLength: 72,
  mainTrackSteps: 71, // progress 0..70 on outer ring; 71..75 colored home lane; 76 home triangle
  homeStretchLength: 5,
  finishProgress: 76, // 71 + 5
  startIndices: [0, 12, 24, 36, 48, 60],
  safeIndices: [0, 7, 12, 19, 24, 31, 36, 43, 48, 55, 60, 67],
};

export const SNAKES_LADDERS_LAYOUTS: Record<
  SnakesBoardPreset,
  { name: string; ladders: SnakeOrLadder[]; snakes: SnakeOrLadder[] }
> = {
  CLASSIC: {
    name: 'Classic Board',
    ladders: [
      { from: 4, to: 14, type: 'LADDER' },
      { from: 9, to: 31, type: 'LADDER' },
      { from: 20, to: 38, type: 'LADDER' },
      { from: 28, to: 84, type: 'LADDER' },
      { from: 40, to: 59, type: 'LADDER' },
      { from: 51, to: 67, type: 'LADDER' },
      { from: 63, to: 81, type: 'LADDER' },
      { from: 71, to: 91, type: 'LADDER' },
    ],
    snakes: [
      { from: 17, to: 7, type: 'SNAKE' },
      { from: 54, to: 34, type: 'SNAKE' },
      { from: 62, to: 19, type: 'SNAKE' },
      { from: 64, to: 60, type: 'SNAKE' },
      { from: 87, to: 24, type: 'SNAKE' },
      { from: 93, to: 73, type: 'SNAKE' },
      { from: 95, to: 75, type: 'SNAKE' },
      { from: 99, to: 78, type: 'SNAKE' },
    ],
  },
  ROYAL_GARDEN: {
    name: 'Royal Garden',
    ladders: [
      { from: 3, to: 22, type: 'LADDER' },
      { from: 8, to: 26, type: 'LADDER' },
      { from: 21, to: 42, type: 'LADDER' },
      { from: 32, to: 53, type: 'LADDER' },
      { from: 44, to: 75, type: 'LADDER' },
      { from: 50, to: 69, type: 'LADDER' },
      { from: 66, to: 86, type: 'LADDER' },
      { from: 77, to: 96, type: 'LADDER' },
    ],
    snakes: [
      { from: 27, to: 5, type: 'SNAKE' },
      { from: 39, to: 18, type: 'SNAKE' },
      { from: 58, to: 37, type: 'SNAKE' },
      { from: 72, to: 48, type: 'SNAKE' },
      { from: 83, to: 57, type: 'SNAKE' },
      { from: 89, to: 52, type: 'SNAKE' },
      { from: 94, to: 70, type: 'SNAKE' },
      { from: 98, to: 61, type: 'SNAKE' },
    ],
  },
};

export const XP_PER_LEVEL_BASE = 250;

export function calculateLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progress: number;
} {
  let remaining = Math.max(0, Math.floor(xp));
  let level = 1;
  let required = XP_PER_LEVEL_BASE;

  while (remaining >= required) {
    remaining -= required;
    level += 1;
    required = Math.round(XP_PER_LEVEL_BASE * (1 + (level - 1) * 0.25));
  }

  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: required,
    progress: required > 0 ? Math.min(1, remaining / required) : 0,
  };
}

export function defaultRng(): number {
  return Math.floor(Math.random() * 6) + 1;
}

export function generateActionId(prefix = 'act'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function getRoomCodeAlphabet(): string {
  return 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
}
