import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { calculateLevelFromXp } from '@glassboard/game-engine';
import {
  AmbientBackground,
  AvatarBadge,
  GlassButton,
  GlassCard,
  GlassChip,
} from '../components/glass/GlassPrimitives';
import { useTheme } from '../theme/ThemeContext';
import { SPACING, TYPOGRAPHY } from '../theme/tokens';
import { useAuthStore } from '../store/useAuthStore';
import { apiRequest } from '../services/api';

// 17. Player Profile Screen
export const PlayerProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const { user, refreshProfile } = useAuthStore();
  const [claimMsg, setClaimMsg] = useState<string | null>(null);

  const p = user?.profile;
  const lvl = calculateLevelFromXp(p?.xp ?? 0);
  const winRate = p && p.gamesPlayed > 0 ? Math.round((p.gamesWon / p.gamesPlayed) * 100) : 0;

  const claimDaily = async () => {
    try {
      const res = await apiRequest<{ reward: { coins: number; xp: number }; streakDay: number }>(
        '/gamification/daily-reward/claim',
        { method: 'POST' },
      );
      setClaimMsg(`Claimed Day ${res.streakDay}: +${res.reward.coins} coins, +${res.reward.xp} XP!`);
      refreshProfile();
    } catch (err) {
      setClaimMsg((err as Error).message);
    }
  };

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.pad}>
          <GlassCard strong style={{ alignItems: 'center', paddingVertical: 24 }}>
            <AvatarBadge avatarId={p?.avatarId ?? 'aurora'} size={78} ringColor={theme.accent} />
            <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary, marginTop: 12 }]}>
              {p?.displayName ?? 'Guest Player'}
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary, marginTop: 2 }]}>
              @{user?.username ?? 'offline_guest'}  •  {user?.playerId ?? 'GB-LOCAL'}
            </Text>
            <Text style={[TYPOGRAPHY.bodyBold, { color: theme.accent, marginTop: 8 }]}>
              Level {lvl.level}  •  🪙 {p?.coins ?? 500}  •  🔥 Streak {p?.currentStreak ?? 0}
            </Text>
          </GlassCard>

          <View style={styles.statsGrid}>
            {[
              { label: 'Played', value: String(p?.gamesPlayed ?? 0) },
              { label: 'Wins', value: String(p?.gamesWon ?? 0) },
              { label: 'Win Rate', value: `${winRate}%` },
              { label: 'Rating', value: String(p?.skillRating ?? 1000) },
            ].map((s) => (
              <GlassCard key={s.label} style={styles.statTile}>
                <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>{s.value}</Text>
                <Text style={[TYPOGRAPHY.micro, { color: theme.textMuted }]}>{s.label.toUpperCase()}</Text>
              </GlassCard>
            ))}
          </View>

          <GlassCard style={{ marginTop: 14 }}>
            <Text style={[TYPOGRAPHY.h3, { color: theme.textPrimary }]}>Daily Login Reward</Text>
            <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary, marginVertical: 6 }]}>
              Keep your streak alive for cosmetic coins & XP bonuses. Zero pay-to-win.
            </Text>
            <GlassButton label="Claim Daily Reward" icon="🎁" onPress={claimDaily} />
            {claimMsg && (
              <Text style={[TYPOGRAPHY.caption, { color: theme.success, marginTop: 8 }]}>{claimMsg}</Text>
            )}
          </GlassCard>

          <View style={{ gap: 10, marginTop: 14 }}>
            <GlassButton label="Achievements" icon="🏅" variant="secondary" onPress={() => navigation.navigate('Achievements')} />
            <GlassButton label="Game History" icon="🕘" variant="secondary" onPress={() => navigation.navigate('GameHistory')} />
            <GlassButton label="Settings" icon="⚙️" variant="secondary" onPress={() => navigation.navigate('Settings')} />
          </View>
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 18. Leaderboard Screen
export const LeaderboardScreen: React.FC<{ navigation: any }> = () => {
  const { theme } = useTheme();
  const [scope, setScope] = useState<'GLOBAL' | 'LUDO' | 'SNAKES_LADDERS'>('GLOBAL');
  const [period, setPeriod] = useState<'ALL_TIME' | 'WEEKLY'>('ALL_TIME');
  const [entries, setEntries] = useState<
    Array<{ rank: number; displayName: string; avatarId: string; level: number; score: number; wins: number }>
  >([]);

  useEffect(() => {
    apiRequest<{ entries: typeof entries }>(
      `/gamification/leaderboards?scope=${scope}&period=${period}`,
    )
      .then((res) => setEntries(res.entries))
      .catch(() => setEntries([]));
  }, [scope, period]);

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.pad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>Leaderboard</Text>
          <View style={styles.chipRow}>
            {(['GLOBAL', 'LUDO', 'SNAKES_LADDERS'] as const).map((s) => (
              <GlassChip
                key={s}
                label={s === 'GLOBAL' ? 'Global' : s === 'LUDO' ? 'Ludo' : 'Snakes'}
                selected={scope === s}
                onPress={() => setScope(s)}
              />
            ))}
          </View>
          <View style={[styles.chipRow, { marginTop: 0 }]}>
            <GlassChip label="All Time" selected={period === 'ALL_TIME'} onPress={() => setPeriod('ALL_TIME')} />
            <GlassChip label="Weekly" selected={period === 'WEEKLY'} onPress={() => setPeriod('WEEKLY')} />
          </View>

          {entries.length === 0 ? (
            <GlassCard>
              <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary }]}>
                Play online matches to climb the global leaderboard!
              </Text>
            </GlassCard>
          ) : (
            entries.map((e) => (
              <GlassCard key={e.rank} style={styles.listRow}>
                <Text style={[TYPOGRAPHY.h2, { color: e.rank <= 3 ? theme.warning : theme.textSecondary, width: 36 }]}>
                  #{e.rank}
                </Text>
                <AvatarBadge avatarId={e.avatarId} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={[TYPOGRAPHY.bodyBold, { color: theme.textPrimary }]}>{e.displayName}</Text>
                  <Text style={[TYPOGRAPHY.caption, { color: theme.textMuted }]}>
                    Lvl {e.level}  •  {e.wins} Wins
                  </Text>
                </View>
                <Text style={[TYPOGRAPHY.bodyBold, { color: theme.accent }]}>{e.score} pts</Text>
              </GlassCard>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 19. Game History Screen
export const GameHistoryScreen: React.FC<{ navigation: any }> = () => {
  const { theme } = useTheme();
  const [history, setHistory] = useState<
    Array<{ id: string; gameType: string; mode: string; rank: number; isWinner: boolean; xpEarned: number; playedAt: string }>
  >([]);

  useEffect(() => {
    apiRequest<{ history: typeof history }>('/games/history')
      .then((res) => setHistory(res.history))
      .catch(() => setHistory([]));
  }, []);

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.pad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary, marginBottom: 14 }]}>Game History</Text>
          {history.length === 0 ? (
            <GlassCard>
              <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary }]}>
                No recorded online matches yet. Start playing to build your history!
              </Text>
            </GlassCard>
          ) : (
            history.map((h) => (
              <GlassCard key={h.id} style={styles.listRow}>
                <Text style={{ fontSize: 26 }}>{h.isWinner ? '🏆' : '🎲'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[TYPOGRAPHY.bodyBold, { color: theme.textPrimary }]}>
                    {h.gameType === 'LUDO' ? 'Ludo' : 'Snakes & Ladders'} • Rank #{h.rank}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: theme.textMuted }]}>
                    {h.mode}  •  +{h.xpEarned} XP
                  </Text>
                </View>
              </GlassCard>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 20. Achievements Screen
export const AchievementsScreen: React.FC<{ navigation: any }> = () => {
  const { theme } = useTheme();
  const [items, setItems] = useState<
    Array<{ id: string; icon: string; title: string; description: string; progress: number; targetValue: number; unlockedAt: string | null }>
  >([]);

  useEffect(() => {
    apiRequest<{ achievements: typeof items }>('/gamification/achievements')
      .then((res) => setItems(res.achievements))
      .catch(() => setItems([]));
  }, []);

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.pad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary, marginBottom: 14 }]}>Achievements</Text>
          {items.length === 0 ? (
            <GlassCard>
              <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary }]}>
                Sign in to track your unlocked badges and XP rewards.
              </Text>
            </GlassCard>
          ) : (
            items.map((a) => (
              <GlassCard key={a.id} strong={Boolean(a.unlockedAt)} style={styles.listRow}>
                <Text style={{ fontSize: 30 }}>{a.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[TYPOGRAPHY.bodyBold, { color: theme.textPrimary }]}>{a.title}</Text>
                  <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary }]}>{a.description}</Text>
                  <Text style={[TYPOGRAPHY.micro, { color: a.unlockedAt ? theme.success : theme.textMuted, marginTop: 4 }]}>
                    {a.unlockedAt ? 'UNLOCKED' : `${a.progress} / ${a.targetValue}`}
                  </Text>
                </View>
              </GlassCard>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 21. Settings Screen
export const SettingsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme, toggleTheme } = useTheme();
  const { hapticsEnabled, soundEnabled, toggleHaptics, toggleSound, logout } = useAuthStore();

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.pad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary, marginBottom: 14 }]}>Settings</Text>
          <GlassCard strong style={{ gap: 16 }}>
            <SettingToggle label="Dark Liquid Glass Theme" value={theme.isDark} onValueChange={toggleTheme} />
            <SettingToggle label="Haptic Feedback" value={hapticsEnabled} onValueChange={toggleHaptics} />
            <SettingToggle label="Sound Effects" value={soundEnabled} onValueChange={toggleSound} />
          </GlassCard>

          <GlassButton
            label="Notification Center"
            variant="secondary"
            icon="🔔"
            onPress={() => navigation.navigate('Notifications')}
            style={{ marginTop: 14 }}
          />
          <GlassButton
            label="Sign Out"
            variant="danger"
            onPress={async () => {
              await logout();
              navigation.reset({ index: 0, routes: [{ name: 'Auth' }] });
            }}
            style={{ marginTop: 10 }}
          />
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 22. Notifications Screen
export const NotificationsScreen: React.FC<{ navigation: any }> = () => {
  const { theme } = useTheme();
  const [notes, setNotes] = useState<Array<{ id: string; title: string; body: string; isRead: boolean }>>([]);

  useEffect(() => {
    apiRequest<{ notifications: typeof notes }>('/notifications')
      .then((res) => setNotes(res.notifications))
      .catch(() => setNotes([]));
  }, []);

  const markAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' }).catch(() => undefined);
    setNotes((n) => n.map((item) => ({ ...item, isRead: true })));
  };

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.pad}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>Notifications</Text>
            <GlassButton label="Mark Read" variant="secondary" onPress={markAllRead} style={{ paddingVertical: 6, paddingHorizontal: 12 }} />
          </View>
          {notes.length === 0 ? (
            <GlassCard>
              <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary }]}>
                You're all caught up!
              </Text>
            </GlassCard>
          ) : (
            notes.map((n) => (
              <GlassCard key={n.id} strong={!n.isRead} style={{ marginBottom: 10 }}>
                <Text style={[TYPOGRAPHY.bodyBold, { color: theme.textPrimary }]}>{n.title}</Text>
                <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary, marginTop: 3 }]}>{n.body}</Text>
              </GlassCard>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

const SettingToggle: React.FC<{ label: string; value: boolean; onValueChange: () => void }> = ({
  label,
  value,
  onValueChange,
}) => {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Text style={[TYPOGRAPHY.body, { color: theme.textPrimary }]}>{label}</Text>
      <Switch value={value} onValueChange={onValueChange} trackColor={{ true: theme.accent }} />
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: SPACING.md, paddingBottom: 100 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  statTile: { width: '48%', alignItems: 'center', paddingVertical: 16 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 12 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
});
