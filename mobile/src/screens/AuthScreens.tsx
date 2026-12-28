import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AVATAR_CATALOG } from '@glassboard/game-engine';
import {
  AmbientBackground,
  AvatarBadge,
  GlassButton,
  GlassCard,
  GlassInput,
} from '../components/glass/GlassPrimitives';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { useAuthStore } from '../store/useAuthStore';

// 1. Splash Screen
export const SplashScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const restoreSession = useAuthStore((s) => s.restoreSession);

  useEffect(() => {
    let mounted = true;
    restoreSession().finally(() => {
      setTimeout(() => {
        if (!mounted) return;
        const user = useAuthStore.getState().user;
        navigation.replace(user ? 'MainTabs' : 'Onboarding');
      }, 900);
    });
    return () => {
      mounted = false;
    };
  }, [navigation, restoreSession]);

  return (
    <AmbientBackground>
      <View style={styles.center}>
        <Image source={require('../../assets/icon.jpg')} style={styles.logo} />
        <Text style={[TYPOGRAPHY.hero, { color: theme.textPrimary, marginTop: 18 }]}>
          GlassBoard
        </Text>
        <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary, marginTop: 6 }]}>
          Ludo  •  Snakes & Ladders
        </Text>
      </View>
    </AmbientBackground>
  );
};

// 2. Onboarding Screen
const SLIDES = [
  {
    emoji: '🎲',
    title: 'Classic Boards, Reimagined',
    desc: 'Play Ludo and Snakes & Ladders crafted in a tactile Liquid Glass interface.',
  },
  {
    emoji: '👥',
    title: 'Play With 1 to 6 Players',
    desc: 'Standard 4-player Ludo, extended 5–6 player ring variant, and 10×10 Snakes & Ladders.',
  },
  {
    emoji: '🌍',
    title: 'Real-Time Multiplayer',
    desc: 'Challenge friends in private rooms, share WhatsApp invite codes, or play smart AI anytime.',
  },
];

export const OnboardingScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const [step, setStep] = useState(0);
  const current = SLIDES[step];

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.pad}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <GlassCard strong style={{ alignItems: 'center', paddingVertical: 38 }}>
            <Text style={{ fontSize: 64 }}>{current.emoji}</Text>
            <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary, marginTop: 20, textAlign: 'center' }]}>
              {current.title}
            </Text>
            <Text
              style={[
                TYPOGRAPHY.body,
                { color: theme.textSecondary, marginTop: 10, textAlign: 'center', lineHeight: 22 },
              ]}
            >
              {current.desc}
            </Text>
            <View style={styles.dots}>
              {SLIDES.map((_, i) => (
                <View
                  key={i}
                  style={[
                    styles.dot,
                    {
                      width: i === step ? 24 : 8,
                      backgroundColor: i === step ? theme.accent : theme.textMuted,
                    },
                  ]}
                />
              ))}
            </View>
          </GlassCard>
        </View>

        <View style={{ gap: 10 }}>
          <GlassButton
            label={step < SLIDES.length - 1 ? 'Next' : 'Get Started'}
            onPress={() => {
              if (step < SLIDES.length - 1) setStep((s) => s + 1);
              else navigation.replace('Auth');
            }}
          />
          <GlassButton
            label="Play Offline Immediately"
            variant="secondary"
            onPress={() => navigation.replace('MainTabs')}
          />
        </View>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 3. Login / Signup Screen
export const AuthScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const { login, signup, error, isLoading, clearError } = useAuthStore();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async () => {
    clearError();
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await signup({ username: username.trim(), email: email.trim(), password });
      }
      navigation.replace('MainTabs');
    } catch {
      // Error displayed from store
    }
  };

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollPad}>
          <View style={{ alignItems: 'center', marginVertical: 20 }}>
            <Image source={require('../../assets/icon.jpg')} style={styles.logoSm} />
            <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary, marginTop: 12 }]}>
              {mode === 'login' ? 'Welcome Back' : 'Create Account'}
            </Text>
            <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary, marginTop: 4 }]}>
              Sign in for online multiplayer, rooms & leaderboards.
            </Text>
          </View>

          <GlassCard strong>
            <View style={styles.switchRow}>
              {(['login', 'signup'] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => {
                    setMode(m);
                    clearError();
                  }}
                  style={[
                    styles.switchBtn,
                    { backgroundColor: mode === m ? theme.accent : 'transparent' },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.bodyBold, { color: mode === m ? '#FFFFFF' : theme.textSecondary }]}>
                    {m === 'login' ? 'Login' : 'Sign Up'}
                  </Text>
                </Pressable>
              ))}
            </View>

            {mode === 'signup' && (
              <GlassInput
                label="Username"
                placeholder="alex_plays"
                autoCapitalize="none"
                value={username}
                onChangeText={setUsername}
              />
            )}
            <GlassInput
              label="Email"
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
            />
            <GlassInput
              label="Password"
              placeholder="Minimum 8 characters"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            {error && (
              <Text style={[TYPOGRAPHY.caption, { color: theme.danger, marginBottom: 10 }]}>
                {error}
              </Text>
            )}

            <GlassButton
              label={isLoading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
              onPress={handleSubmit}
              disabled={isLoading}
            />

            <View style={styles.socialRow}>
              <GlassButton
                label="Google"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => navigation.navigate('GuestLogin', { providerNote: 'Configure GOOGLE_CLIENT_ID on backend to enable Google OAuth.' })}
              />
              <GlassButton
                label="Apple"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => navigation.navigate('GuestLogin', { providerNote: 'Configure Apple JWKS on backend to enable Apple Sign-In.' })}
              />
            </View>
          </GlassCard>

          <View style={{ marginTop: 14, gap: 10 }}>
            <GlassButton
              label="Continue as Guest"
              variant="secondary"
              icon="✨"
              onPress={() => navigation.navigate('GuestLogin')}
            />
            <GlassButton
              label="Skip & Play Local Offline"
              variant="ghost"
              onPress={() => navigation.replace('MainTabs')}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 4. Guest Login Screen
export const GuestLoginScreen: React.FC<{ navigation: any; route: any }> = ({ navigation, route }) => {
  const { theme } = useTheme();
  const { guestLogin, isLoading, error } = useAuthStore();
  const [name, setName] = useState('');
  const [avatarId, setAvatarId] = useState<string>('nova');

  const handleContinue = async () => {
    try {
      await guestLogin(name.trim() || undefined, avatarId);
      navigation.replace('MainTabs');
    } catch {
      // Displayed below
    }
  };

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollPad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>Guest Profile</Text>
          <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary, marginTop: 4, marginBottom: 16 }]}>
            {route?.params?.providerNote ?? 'Pick a quick nickname and avatar to start playing right away.'}
          </Text>

          <GlassCard strong>
            <GlassInput
              label="Display Name"
              placeholder="e.g. AceRoller"
              value={name}
              onChangeText={setName}
            />
            <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary, marginBottom: 10 }]}>
              Choose Avatar
            </Text>
            <View style={styles.avatarGrid}>
              {AVATAR_CATALOG.map((av) => (
                <Pressable key={av.id} onPress={() => setAvatarId(av.id)}>
                  <AvatarBadge
                    avatarId={av.id}
                    size={52}
                    ringColor={avatarId === av.id ? theme.accent : undefined}
                  />
                </Pressable>
              ))}
            </View>
            {error && (
              <Text style={[TYPOGRAPHY.caption, { color: theme.danger, marginTop: 10 }]}>
                {error}
              </Text>
            )}
            <GlassButton
              label={isLoading ? 'Creating Guest...' : 'Start Playing'}
              onPress={handleContinue}
              style={{ marginTop: 18 }}
            />
            <GlassButton
              label="Play Local Offline"
              variant="ghost"
              onPress={() => navigation.replace('MainTabs')}
              style={{ marginTop: 6 }}
            />
          </GlassCard>
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { flex: 1, padding: SPACING.lg, justifyContent: 'space-between' },
  scrollPad: { padding: SPACING.lg, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 112, height: 112, borderRadius: 28 },
  logoSm: { width: 68, height: 68, borderRadius: 18 },
  dots: { flexDirection: 'row', gap: 6, marginTop: 26 },
  dot: { height: 8, borderRadius: 4 },
  switchRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(148,163,184,0.18)',
    borderRadius: RADII.md,
    padding: 4,
    marginBottom: 16,
  },
  switchBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADII.sm,
    alignItems: 'center',
  },
  socialRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'center',
  },
});
