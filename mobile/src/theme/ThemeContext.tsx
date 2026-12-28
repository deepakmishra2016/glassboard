import React, { createContext, useContext, useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DARK_THEME, GlassTheme, LIGHT_THEME, ThemeMode } from './tokens';

interface ThemeContextValue {
  theme: GlassTheme;
  preference: ThemeMode | 'system';
  setPreference: (pref: ThemeMode | 'system') => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'glassboard_theme_pref';

const ThemeContext = createContext<ThemeContextValue>({
  theme: DARK_THEME,
  preference: 'system',
  setPreference: () => undefined,
  toggleTheme: () => undefined,
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemeMode | 'system'>('dark');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((val) => {
      if (val === 'light' || val === 'dark' || val === 'system') {
        setPreferenceState(val);
      }
    });
  }, []);

  const setPreference = (pref: ThemeMode | 'system') => {
    setPreferenceState(pref);
    AsyncStorage.setItem(STORAGE_KEY, pref).catch(() => undefined);
  };

  const resolvedMode: ThemeMode =
    preference === 'system' ? (systemScheme === 'light' ? 'light' : 'dark') : preference;

  const toggleTheme = () => {
    setPreference(resolvedMode === 'dark' ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider
      value={{
        theme: resolvedMode === 'dark' ? DARK_THEME : LIGHT_THEME,
        preference,
        setPreference,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
