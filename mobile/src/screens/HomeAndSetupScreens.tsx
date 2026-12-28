import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AVATAR_CATALOG,
  PLAYER_COLOR_ORDER,
  PLAYER_COLOR_PALETTE,
  calculateLevelFromXp,
} from '@glassboard/game-engine';
import {
  AmbientBackground,
  AvatarBadge,
  GlassButton,
  GlassCard,
  GlassChip,
  GlassInput,
} from '../components/glass/GlassPrimitives';
import { useTheme } from '../theme/ThemeContext';
import { RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { useAuthStore } from '../store/useAuthStore';
import { useGameStore } from '../store/useGameStore';

// 5. Home Dashboard Screen
export const HomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme, toggleTheme } = useTheme();
  const user = useAuthStore((s) => s.user);
  const { setSelectedGame, setSelectedMode } = useGameStore();
  const lvl = calculateLevelFromXp(user?.profile?.xp ?? 0);

  const launchSetup = (game: 'LUDO' | 'SNAKES_LADDERS', mode: 'LOCAL' | 'AI' | 'FRIENDS' | 'QUICK_MATCH') => {
    setSelectedGame(game);
    setSelectedMode(mode);
    navigation.navigate('PlayerCount');
  };

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollPad} showsVerticalScrollIndicator={false}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Pressable onPress={() => navigation.navigate('Profile')}>
                <AvatarBadge
                  avatarId={user?.profile?.avatarId ?? 'aurora'}
                  size={48}
                  ringColor={theme.accent}
                />
              </Pressable>
              <View>
                <Text style={[TYPOGRAPHY.h2, { color: theme.textPrimary }]}>
                  GlassBoard
                </Text>
                <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary }]}>
                  {user?.profile?.displayName ?? 'Guest Player'}  •  Lvl {lvl.level}
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <GlassCard style={styles.coinPill} intensity={20}>
                <Text style={[TYPOGRAPHY.caption, { color: theme.warning, fontWeight: '800' }]}>
                  🪙 {user?.profile?.coins ?? 500}
                </Text>
              </GlassCard>
              <Pressable onPress={toggleTheme} style={[styles.iconBtn, { borderColor: theme.glassBorder, backgroundColor: theme.glassFillStrong }]}>
                <Text style={{ fontSize: 16 }}>{theme.isDark ? '☀️' : '🌙'}</Text>
              </Pressable>
            </View>
          </View>

          {/* XP Progress Bar */}
          <View style={[styles.xpBarTrack, { backgroundColor: theme.glassFill }]}>
            <LinearGradient
              colors={theme.accentGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.xpBarFill, { width: `${Math.max(8, Math.round(lvl.progress * 100))}%` }]}
            />
          </View>
          <Text style={[TYPOGRAPHY.micro, { color: theme.textMuted, marginTop: 4, marginBottom: 16 }]}>
            {lvl.currentLevelXp} / {lvl.nextLevelXp} XP TO LEVEL {lvl.level + 1}
          </Text>

          {/* Two Large Game Cards */}
          <GlassCard strong style={styles.gameCard} onPress={() => launchSetup('LUDO', 'LOCAL')}>
            <Image source={require('../../assets/ludo_hero.jpg')} style={styles.heroImg} />
            <View style={styles.cardBody}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>Ludo</Text>
                <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary, marginTop: 2 }]}>
                  Roll the dice. Race to victory.
                </Text>
              </View>
              <GlassButton
                label="Play Now"
                onPress={() => launchSetup('LUDO', 'LOCAL')}
                style={{ minWidth: 112 }}
              />
            </View>
          </GlassCard>

          <GlassCard strong style={[styles.gameCard, { marginTop: 14 }]} onPress={() => launchSetup('SNAKES_LADDERS', 'LOCAL')}>
            <Image source={require('../../assets/snakes_hero.jpg')} style={styles.heroImg} />
            <View style={styles.cardBody}>
              <View style={{ flex: 1 }}>
                <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>Snakes & Ladders</Text>
                <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary, marginTop: 2 }]}>
                  Climb ladders. Avoid snakes. Reach the top.
                </Text>
              </View>
              <GlassButton
                label="Play Now"
                onPress={() => launchSetup('SNAKES_LADDERS', 'LOCAL')}
                style={{ minWidth: 112 }}
              />
            </View>
          </GlassCard>

          {/* Quick Actions Grid */}
          <Text style={[TYPOGRAPHY.h3, { color: theme.textPrimary, marginTop: 22, marginBottom: 10 }]}>
            Quick Play & Social
          </Text>
          <View style={styles.quickGrid}>
            {[
              { icon: '🤝', title: 'Play with Friends', onPress: () => navigation.navigate('Friends') },
              { icon: '⚡', title: 'Quick Online Match', onPress: () => launchSetup('LUDO', 'QUICK_MATCH') },
              { icon: '🤖', title: 'Play with Computer', onPress: () => launchSetup('LUDO', 'AI') },
              { icon: '🏠', title: 'Create Private Room', onPress: () => navigation.navigate('CreateRoom') },
              { icon: '🔑', title: 'Join Room', onPress: () => navigation.navigate('JoinRoom') },
              { icon: '🕘', title: 'Recent Games', onPress: () => navigation.navigate('GameHistory') },
              { icon: '🏆', title: 'Leaderboard', onPress: () => navigation.navigate('Leaderboard') },
              { icon: '🔔', title: 'Notifications', onPress: () => navigation.navigate('Notifications') },
            ].map((item) => (
              <GlassCard
                key={item.title}
                onPress={item.onPress}
                style={styles.quickTile}
              >
                <Text style={{ fontSize: 22 }}>{item.icon}</Text>
                <Text style={[TYPOGRAPHY.caption, { color: theme.textPrimary, fontWeight: '700', marginTop: 6 }]}>
                  {item.title}
                </Text>
              </GlassCard>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 6. Game Selection Screen
export const GameSelectionScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const { setSelectedGame, setSelectedMode } = useGameStore();

  const pick = (game: 'LUDO' | 'SNAKES_LADDERS', mode: 'LOCAL' | 'AI' | 'PRIVATE_ROOM' | 'QUICK_MATCH') => {
    setSelectedGame(game);
    setSelectedMode(mode);
    if (mode === 'PRIVATE_ROOM') navigation.navigate('CreateRoom');
    else navigation.navigate('PlayerCount');
  };

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollPad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>Choose Game</Text>
          <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary, marginTop: 4, marginBottom: 18 }]}>
            Select a board and how you want to play.
          </Text>

          {(['LUDO', 'SNAKES_LADDERS'] as const).map((game) => (
            <GlassCard key={game} strong style={{ marginBottom: 16 }}>
              <Image
                source={
                  game === 'LUDO'
                    ? require('../../assets/ludo_hero.jpg')
                    : require('../../assets/snakes_hero.jpg')
                }
                style={styles.heroImg}
              />
              <Text style={[TYPOGRAPHY.h2, { color: theme.textPrimary, marginTop: 12 }]}>
                {game === 'LUDO' ? 'Ludo (2–6 Players)' : 'Snakes & Ladders (1–6 Players)'}
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary, marginTop: 4 }]}>
                {game === 'LUDO'
                  ? 'Standard 4-player board + optional 5–6 player extended hexagonal ring variant.'
                  : 'Classic 10×10 board with configurable exact-roll-to-win rule.'}
              </Text>
              <View style={styles.modeRow}>
                <GlassButton label="Local" variant="secondary" style={{ flex: 1 }} onPress={() => pick(game, 'LOCAL')} />
                <GlassButton label="vs AI" variant="secondary" style={{ flex: 1 }} onPress={() => pick(game, 'AI')} />
                <GlassButton label="Room" style={{ flex: 1 }} onPress={() => pick(game, 'PRIVATE_ROOM')} />
              </View>
            </GlassCard>
          ))}
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 7. Player Count Selection Screen (1–6)
export const PlayerCountScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const { selectedGame, selectedMode, selectedPlayerCount, setPlayerCount, setSelectedGame } = useGameStore();

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollPad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>Select Players</Text>
          <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary, marginTop: 4 }]}>
            Choose 1 to 6 participants — the board adapts automatically.
          </Text>

          <View style={styles.chipRow}>
            <GlassChip
              label="🎲 Ludo"
              selected={selectedGame === 'LUDO'}
              onPress={() => setSelectedGame('LUDO')}
            />
            <GlassChip
              label="🪜 Snakes & Ladders"
              selected={selectedGame === 'SNAKES_LADDERS'}
              onPress={() => setSelectedGame('SNAKES_LADDERS')}
            />
          </View>

          <View style={styles.countGrid}>
            {[1, 2, 3, 4, 5, 6].map((n) => {
              const selected = selectedPlayerCount === n;
              const isExtended = selectedGame === 'LUDO' && n >= 5;
              const subtitle =
                n === 1
                  ? selectedGame === 'LUDO'
                    ? 'Solo vs AI'
                    : 'Solo / Practice'
                  : isExtended
                    ? 'Extended Variant'
                    : `${n} Participants`;
              return (
                <GlassCard
                  key={n}
                  strong={selected}
                  onPress={() => setPlayerCount(n)}
                  style={[
                    styles.countTile,
                    selected && { borderColor: theme.accent, borderWidth: 2 },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.hero, { color: selected ? theme.accent : theme.textPrimary }]}>
                    {n}
                  </Text>
                  <Text style={[TYPOGRAPHY.bodyBold, { color: theme.textPrimary }]}>
                    {n === 1 ? 'Player' : 'Players'}
                  </Text>
                  <Text style={[TYPOGRAPHY.micro, { color: isExtended ? theme.warning : theme.textMuted, marginTop: 4 }]}>
                    {subtitle}
                  </Text>
                </GlassCard>
              );
            })}
          </View>

          {selectedGame === 'LUDO' && selectedPlayerCount >= 5 && (
            <GlassCard style={{ marginTop: 14, borderColor: theme.warning }}>
              <Text style={[TYPOGRAPHY.caption, { color: theme.warning, fontWeight: '700' }]}>
                ⬡ Extended Board Variant Enabled
              </Text>
              <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary, marginTop: 4 }]}>
                Standard Ludo uses a 4-player cross board (52 tiles). Selecting 5–6 players activates
                the optional 72-tile extended hexagonal ring variant.
              </Text>
            </GlassCard>
          )}

          <GlassButton
            label={selectedMode === 'QUICK_MATCH' ? 'Continue to Room' : 'Configure Players & Rules'}
            onPress={() => navigation.navigate('PlayerConfig')}
            style={{ marginTop: 22 }}
          />
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 8. Player Configuration Screen
export const PlayerConfigScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const {
    selectedGame,
    playerSlots,
    ludoRules,
    snakesRules,
    updatePlayerSlot,
    setLudoRules,
    setSnakesRules,
    startLocalMatch,
  } = useGameStore();

  const handleStart = () => {
    startLocalMatch();
    navigation.navigate(selectedGame === 'LUDO' ? 'LudoBoard' : 'SnakesLaddersBoard');
  };

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollPad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>Player & Rules Setup</Text>
          <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary, marginTop: 4, marginBottom: 14 }]}>
            Customize names, colors, avatars, AI difficulty, and match rules.
          </Text>

          {playerSlots.map((slot) => (
            <GlassCard key={slot.seatIndex} style={{ marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <AvatarBadge
                  avatarId={slot.avatarId}
                  size={44}
                  ringColor={PLAYER_COLOR_PALETTE[slot.color].primary}
                />
                <View style={{ flex: 1 }}>
                  <GlassInput
                    value={slot.name}
                    onChangeText={(txt) => updatePlayerSlot(slot.seatIndex, { name: txt })}
                    style={{ marginBottom: 0, paddingVertical: 8 }}
                  />
                </View>
                <GlassChip
                  label={slot.type === 'AI' ? '🤖 AI' : '🧑 Human'}
                  selected={slot.type === 'AI'}
                  onPress={() =>
                    updatePlayerSlot(slot.seatIndex, {
                      type: slot.type === 'AI' ? 'HUMAN' : 'AI',
                      aiDifficulty: slot.type === 'AI' ? undefined : 'MEDIUM',
                    })
                  }
                />
              </View>

              {/* Color Selector */}
              <View style={styles.colorRow}>
                {PLAYER_COLOR_ORDER.map((col) => (
                  <Pressable
                    key={col}
                    onPress={() => updatePlayerSlot(slot.seatIndex, { color: col })}
                    style={[
                      styles.colorDot,
                      {
                        backgroundColor: PLAYER_COLOR_PALETTE[col].primary,
                        borderWidth: slot.color === col ? 3 : 0,
                        borderColor: '#FFFFFF',
                      },
                    ]}
                  />
                ))}
              </View>

              {/* Avatar Quick Strip */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 10 }}>
                {AVATAR_CATALOG.slice(0, 8).map((av) => (
                  <Pressable
                    key={av.id}
                    onPress={() => updatePlayerSlot(slot.seatIndex, { avatarId: av.id })}
                    style={{
                      padding: 4,
                      borderRadius: 99,
                      borderWidth: slot.avatarId === av.id ? 2 : 0,
                      borderColor: theme.accent,
                    }}
                  >
                    <Text style={{ fontSize: 20 }}>{av.emoji}</Text>
                  </Pressable>
                ))}
              </ScrollView>

              {slot.type === 'AI' && (
                <View style={[styles.chipRow, { marginTop: 10, marginBottom: 0 }]}>
                  {(['EASY', 'MEDIUM', 'HARD'] as const).map((diff) => (
                    <GlassChip
                      key={diff}
                      label={diff}
                      selected={slot.aiDifficulty === diff}
                      onPress={() => updatePlayerSlot(slot.seatIndex, { aiDifficulty: diff })}
                    />
                  ))}
                </View>
              )}
            </GlassCard>
          ))}

          {/* Configurable Rules */}
          <GlassCard strong style={{ marginTop: 6 }}>
            <Text style={[TYPOGRAPHY.h3, { color: theme.textPrimary, marginBottom: 12 }]}>
              Game Rules
            </Text>
            {selectedGame === 'LUDO' ? (
              <View style={{ gap: 12 }}>
                <RuleSwitch
                  label="Extra turn on rolling 6"
                  value={ludoRules.extraTurnOnSix}
                  onValueChange={(v) => setLudoRules({ extraTurnOnSix: v })}
                />
                <RuleSwitch
                  label="Capture bonus extra turn"
                  value={ludoRules.captureBonusTurn}
                  onValueChange={(v) => setLudoRules({ captureBonusTurn: v })}
                />
                <RuleSwitch
                  label="Safe star squares enabled"
                  value={ludoRules.safeSquaresEnabled}
                  onValueChange={(v) => setLudoRules({ safeSquaresEnabled: v })}
                />
                <View style={[styles.chipRow, { marginTop: 2, marginBottom: 0 }]}>
                  {(['FORFEIT_TURN', 'REVERT_TURN_MOVES', 'DISABLED'] as const).map((r) => (
                    <GlassChip
                      key={r}
                      label={r === 'FORFEIT_TURN' ? '3×6 Forfeit' : r === 'REVERT_TURN_MOVES' ? '3×6 Revert' : 'No 3×6'}
                      selected={ludoRules.tripleSixRule === r}
                      onPress={() => setLudoRules({ tripleSixRule: r })}
                    />
                  ))}
                </View>
              </View>
            ) : (
              <View style={{ gap: 12 }}>
                <RuleSwitch
                  label="Extra turn on rolling 6"
                  value={snakesRules.extraTurnOnSix}
                  onValueChange={(v) => setSnakesRules({ extraTurnOnSix: v })}
                />
                <RuleSwitch
                  label="Require 6 to start"
                  value={snakesRules.requireSixToStart}
                  onValueChange={(v) => setSnakesRules({ requireSixToStart: v })}
                />
                <View style={[styles.chipRow, { marginBottom: 0 }]}>
                  {(['EXACT_BOUNCE', 'EXACT_STAY', 'OVERSHOOT_WINS'] as const).map((r) => (
                    <GlassChip
                      key={r}
                      label={r === 'EXACT_BOUNCE' ? 'Exact Bounce' : r === 'EXACT_STAY' ? 'Exact Stay' : 'Any Overshoot'}
                      selected={snakesRules.winRule === r}
                      onPress={() => setSnakesRules({ winRule: r })}
                    />
                  ))}
                </View>
                <View style={[styles.chipRow, { marginBottom: 0 }]}>
                  {(['CLASSIC', 'ROYAL_GARDEN'] as const).map((p) => (
                    <GlassChip
                      key={p}
                      label={p === 'CLASSIC' ? 'Classic Board' : 'Royal Garden'}
                      selected={snakesRules.boardPreset === p}
                      onPress={() => setSnakesRules({ boardPreset: p })}
                    />
                  ))}
                </View>
              </View>
            )}
          </GlassCard>

          <GlassButton label="Start Match" icon="🎲" onPress={handleStart} style={{ marginTop: 18 }} />
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

const RuleSwitch: React.FC<{ label: string; value: boolean; onValueChange: (v: boolean) => void }> = ({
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
  scrollPad: { padding: SPACING.md, paddingBottom: 110 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  coinPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADII.pill },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  xpBarTrack: { height: 7, borderRadius: 99, overflow: 'hidden' },
  xpBarFill: { height: '100%', borderRadius: 99 },
  gameCard: { padding: 12 },
  heroImg: { width: '100%', height: 158, borderRadius: 16, resizeMode: 'cover' },
  cardBody: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quickTile: { width: '48%', padding: 14 },
  modeRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 14 },
  countGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 },
  countTile: { width: '47%', alignItems: 'center', paddingVertical: 20 },
  colorRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  colorDot: { width: 26, height: 26, borderRadius: 13 },
});
