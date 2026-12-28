export type ThemeMode = 'light' | 'dark';

export interface GlassTheme {
  mode: ThemeMode;
  isDark: boolean;
  bgGradient: [string, string, string];
  orbA: string;
  orbB: string;
  orbC: string;
  glassFill: string;
  glassFillStrong: string;
  glassBorder: string;
  glassHighlight: string;
  navFill: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSecondary: string;
  accentGradient: [string, string];
  ludoGradient: [string, string];
  snakesGradient: [string, string];
  success: string;
  warning: string;
  danger: string;
  cardShadow: string;
  boardSurface: string;
  boardGridLine: string;
  blurTint: 'light' | 'dark';
}

export const RADII = {
  sm: 12,
  md: 18,
  lg: 22,
  xl: 26,
  pill: 999,
};

export const SPACING = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
};

export const TYPOGRAPHY = {
  fontFamily: 'Inter',
  hero: { fontSize: 30, fontWeight: '800' as const, letterSpacing: -0.8 },
  h1: { fontSize: 24, fontWeight: '700' as const, letterSpacing: -0.5 },
  h2: { fontSize: 19, fontWeight: '700' as const, letterSpacing: -0.3 },
  h3: { fontSize: 16, fontWeight: '600' as const, letterSpacing: -0.2 },
  body: { fontSize: 14, fontWeight: '400' as const },
  bodyBold: { fontSize: 14, fontWeight: '600' as const },
  caption: { fontSize: 12, fontWeight: '500' as const },
  micro: { fontSize: 10, fontWeight: '700' as const, letterSpacing: 0.6 },
};

export const LIGHT_THEME: GlassTheme = {
  mode: 'light',
  isDark: false,
  bgGradient: ['#EEF4FF', '#F5EEFF', '#E9FAF6'],
  orbA: 'rgba(99, 102, 241, 0.24)',
  orbB: 'rgba(236, 72, 153, 0.16)',
  orbC: 'rgba(16, 185, 129, 0.20)',
  glassFill: 'rgba(255, 255, 255, 0.62)',
  glassFillStrong: 'rgba(255, 255, 255, 0.84)',
  glassBorder: 'rgba(255, 255, 255, 0.9)',
  glassHighlight: 'rgba(255, 255, 255, 0.95)',
  navFill: 'rgba(255, 255, 255, 0.78)',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  accent: '#4F46E5',
  accentSecondary: '#8B5CF6',
  accentGradient: ['#4F46E5', '#7C3AED'],
  ludoGradient: ['#3B82F6', '#8B5CF6'],
  snakesGradient: ['#10B981', '#0D9488'],
  success: '#059669',
  warning: '#D97706',
  danger: '#DC2626',
  cardShadow: 'rgba(15, 23, 42, 0.08)',
  boardSurface: '#FFFFFF',
  boardGridLine: '#E2E8F0',
  blurTint: 'light',
};

export const DARK_THEME: GlassTheme = {
  mode: 'dark',
  isDark: true,
  bgGradient: ['#080D20', '#121536', '#091E28'],
  orbA: 'rgba(99, 102, 241, 0.34)',
  orbB: 'rgba(236, 72, 153, 0.22)',
  orbC: 'rgba(20, 184, 166, 0.24)',
  glassFill: 'rgba(255, 255, 255, 0.08)',
  glassFillStrong: 'rgba(255, 255, 255, 0.14)',
  glassBorder: 'rgba(255, 255, 255, 0.18)',
  glassHighlight: 'rgba(255, 255, 255, 0.28)',
  navFill: 'rgba(15, 23, 42, 0.76)',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  accent: '#818CF8',
  accentSecondary: '#C084FC',
  accentGradient: ['#6366F1', '#A855F7'],
  ludoGradient: ['#3B82F6', '#7C3AED'],
  snakesGradient: ['#10B981', '#06B6D4'],
  success: '#34D399',
  warning: '#FBBF24',
  danger: '#F87171',
  cardShadow: 'rgba(0, 0, 0, 0.4)',
  boardSurface: '#F8FAFC',
  boardGridLine: '#CBD5E1',
  blurTint: 'dark',
};
