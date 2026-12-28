import { create } from 'zustand';
import { apiRequest, clearTokens, getAccessToken, saveTokens } from '../services/api';
import { disconnectSocket } from '../services/socket';

export interface UserProfile {
  id: string;
  displayName: string;
  avatarId: string;
  bio?: string | null;
  level: number;
  xp: number;
  coins: number;
  skillRating: number;
  gamesPlayed: number;
  gamesWon: number;
  ludoPlayed: number;
  ludoWon: number;
  snakesPlayed: number;
  snakesWon: number;
  currentStreak: number;
  bestStreak: number;
  loginStreak: number;
  lastDailyClaimAt?: string | null;
  favouriteGame?: 'LUDO' | 'SNAKES_LADDERS' | null;
  equippedDiceSkin: string;
  equippedFrame: string;
  notifyPreferences: Record<string, boolean>;
  privacySettings: Record<string, unknown>;
}

export interface AuthUser {
  id: string;
  playerId: string;
  username: string;
  email?: string | null;
  isGuest: boolean;
  profile: UserProfile | null;
}

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  error: string | null;
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  restoreSession: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: { username: string; email: string; password: string; displayName?: string; avatarId?: string }) => Promise<void>;
  guestLogin: (displayName?: string, avatarId?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  toggleHaptics: () => void;
  toggleSound: () => void;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: false,
  error: null,
  hapticsEnabled: true,
  soundEnabled: true,

  restoreSession: async () => {
    const token = await getAccessToken();
    if (!token) return;
    set({ isLoading: true, error: null });
    try {
      const me = await apiRequest<AuthUser>('/users/me');
      set({ user: me, isLoading: false });
    } catch {
      await clearTokens();
      set({ user: null, isLoading: false });
    }
  },

  login: async (email, password) => {
    set({ isLoading: true, error: null });
    try {
      const data = await apiRequest<{ accessToken: string; refreshToken: string; user: AuthUser }>(
        '/auth/login',
        { method: 'POST', body: JSON.stringify({ email, password }) },
        false,
      );
      await saveTokens(data.accessToken, data.refreshToken);
      set({ user: data.user, isLoading: false });
    } catch (err) {
      set({ error: (err as Error).message, isLoading: false });
      throw err;
    }
  },

  signup: async (input) => {
    set({ isLoading: true, error: null });
    try {
      const data = await apiRequest<{ accessToken: string; refreshToken: string; user: AuthUser }>(
        '/auth/signup',
        { method: 'POST', body: JSON.stringify(input) },
        false,
      );
      await saveTokens(data.accessToken, data.refreshToken);
      set({ user: data.user, isLoading: false });
    } catch (err) {
      set({ error: (err as Error).message, isLoading: false });
      throw err;
    }
  },

  guestLogin: async (displayName, avatarId) => {
    set({ isLoading: true, error: null });
    try {
      const data = await apiRequest<{ accessToken: string; refreshToken: string; user: AuthUser }>(
        '/auth/guest',
        { method: 'POST', body: JSON.stringify({ displayName, avatarId }) },
        false,
      );
      await saveTokens(data.accessToken, data.refreshToken);
      set({ user: data.user, isLoading: false });
    } catch (err) {
      set({ error: (err as Error).message, isLoading: false });
      throw err;
    }
  },

  logout: async () => {
    await apiRequest('/auth/logout', { method: 'POST' }).catch(() => undefined);
    disconnectSocket();
    await clearTokens();
    set({ user: null, error: null });
  },

  refreshProfile: async () => {
    try {
      const me = await apiRequest<AuthUser>('/users/me');
      set({ user: me });
    } catch {
      // Keep cached profile
    }
  },

  toggleHaptics: () => set((s) => ({ hapticsEnabled: !s.hapticsEnabled })),
  toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
  clearError: () => set({ error: null }),
}));
