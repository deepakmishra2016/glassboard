import React, { useEffect } from 'react';
import {
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PLAYER_COLOR_PALETTE } from '@glassboard/game-engine';
import {
  AmbientBackground,
  AvatarBadge,
  GlassButton,
  GlassCard,
} from '../components/glass/GlassPrimitives';
import { LudoBoard } from '../components/game/LudoBoard';
import { SnakesLaddersBoard } from '../components/game/SnakesLaddersBoard';
import { Dice3D } from '../components/game/Dice3D';
import { QuickChatOverlay } from '../components/game/QuickChatOverlay';
import { ConfettiBurst } from '../components/game/ConfettiBurst';
import { useTheme } from '../theme/ThemeContext';
import { SPACING, TYPOGRAPHY } from '../theme/tokens';
import { useGameStore } from '../store/useGameStore';
import { useAuthStore } from '../store/useAuthStore';
import { triggerHaptic } from '../services/haptics';

const BOARD_SIZE = Math.min(Dimensions.get('window').width - 28, 390);

// 9. Ludo Board Screen
export const LudoBoardScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const hapticsEnabled = useAuthStore((s) => s.hapticsEnabled);
  const {
    gameState,
    isOnline,
    mySeatIndex,
    isRolling,
    chatBanners,
    reactions,
    rollDice,
    moveToken,
    resignMatch,
    sendQuickChat,
    sendReaction,
  } = useGameStore();

  useEffect(() => {
    if (gameState?.phase === 'FINISHED') {
      triggerHaptic('success', hapticsEnabled);
      navigation.navigate('GameResults');
    }
  }, [gameState?.phase, hapticsEnabled, navigation]);

  if (!gameState || gameState.gameType !== 'LUDO') {
    return (
      <AmbientBackground>
        <SafeAreaView style={styles.center}>
          <Text style={[TYPOGRAPHY.h2, { color: theme.textPrimary }]}>No active Ludo game</Text>
          <GlassButton label="Setup Match" onPress={() => navigation.replace('PlayerCount')} style={{ marginTop: 14 }} />
        </SafeAreaView>
      </AmbientBackground>
    );
  }

  const currentPlayer = gameState.players[gameState.currentSeatIndex];
  const currentPal = PLAYER_COLOR_PALETTE[currentPlayer.color];
  const isMyTurn = !isOnline || mySeatIndex === gameState.currentSeatIndex;
  const canRoll = isMyTurn && currentPlayer.type === 'HUMAN' && gameState.phase === 'ROLL';
  const canMove = isMyTurn && currentPlayer.type === 'HUMAN' && gameState.phase === 'MOVE';

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        {/* Floating Reactions */}
        <View style={styles.reactionsLayer} pointerEvents="none">
          {reactions.map((r) => (
            <Text key={r.id} style={{ fontSize: 34, transform: [{ translateX: r.xOffset }] }}>
              {r.emoji}
            </Text>
          ))}
        </View>

        <View style={styles.boardTopBar}>
          <GlassButton label="Leave" variant="secondary" onPress={() => { resignMatch(); navigation.goBack(); }} style={styles.smallBtn} />
          <View style={{ alignItems: 'center' }}>
            <Text style={[TYPOGRAPHY.h3, { color: theme.textPrimary }]}>
              Ludo {gameState.rules.variant === 'EXTENDED_6' ? '• Hex 6' : '• Classic'}
            </Text>
            <Text style={[TYPOGRAPHY.micro, { color: isOnline ? theme.success : theme.textMuted }]}>
              {isOnline ? 'LIVE ONLINE' : 'LOCAL MATCH'}
            </Text>
          </View>
          <GlassButton label="Rules" variant="ghost" onPress={() => navigation.navigate('Settings')} style={styles.smallBtn} />
        </View>

        {/* Live Chat Banners */}
        {chatBanners.length > 0 && (
          <View style={styles.bannerWrap}>
            {chatBanners.slice(-1).map((b) => (
              <GlassCard key={b.id} strong style={{ paddingVertical: 8, paddingHorizontal: 14 }}>
                <Text style={[TYPOGRAPHY.caption, { color: theme.textPrimary }]}>
                  {b.emoji}  <Text style={{ fontWeight: '700' }}>{b.displayName}:</Text> {b.text}
                </Text>
              </GlassCard>
            ))}
          </View>
        )}

        {/* Players Strip */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.playersStrip}>
          {gameState.players.map((p) => {
            const active = p.seatIndex === gameState.currentSeatIndex;
            const pal = PLAYER_COLOR_PALETTE[p.color];
            return (
              <GlassCard
                key={p.seatIndex}
                strong={active}
                style={[styles.playerChip, active && { borderColor: pal.primary, borderWidth: 2 }]}
              >
                <AvatarBadge avatarId={p.avatarId} size={32} ringColor={pal.primary} />
                <View>
                  <Text style={[TYPOGRAPHY.caption, { color: theme.textPrimary, fontWeight: '700' }]} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={[TYPOGRAPHY.micro, { color: theme.textSecondary }]}>
                    {p.finishedCount}/{gameState.rules.tokensPerPlayer} HOME
                  </Text>
                </View>
              </GlassCard>
            );
          })}
        </ScrollView>

        {/* Prominent High-Readability Board */}
        <View style={styles.boardCenter}>
          <LudoBoard
            state={gameState}
            size={BOARD_SIZE}
            interactive={canMove}
            onTokenPress={(tokenIdx) => {
              triggerHaptic('medium', hapticsEnabled);
              moveToken(tokenIdx);
            }}
          />
        </View>

        {/* Turn Status + Dice Control */}
        <GlassCard strong style={styles.controlDock}>
          <View style={{ flex: 1 }}>
            <Text style={[TYPOGRAPHY.micro, { color: currentPal.primary }]}>
              {currentPlayer.type === 'AI' ? 'AI THINKING' : isMyTurn ? 'YOUR TURN' : 'WAITING FOR TURN'}
            </Text>
            <Text style={[TYPOGRAPHY.h2, { color: theme.textPrimary }]} numberOfLines={1}>
              {currentPlayer.name}
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary, marginTop: 2 }]}>
              {gameState.phase === 'MOVE'
                ? `Tap a highlighted token (+${gameState.currentDice})`
                : gameState.lastMove?.extraTurnReason
                  ? `Bonus turn! (${gameState.lastMove.extraTurnReason})`
                  : 'Roll the dice to begin'}
            </Text>
          </View>
          <Dice3D
            value={gameState.currentDice}
            rolling={isRolling}
            canRoll={canRoll}
            accentColor={currentPal.primary}
            onPress={() => {
              triggerHaptic('light', hapticsEnabled);
              rollDice();
            }}
          />
        </GlassCard>

        <QuickChatOverlay onSendPreset={sendQuickChat} onSendEmoji={sendReaction} />
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 10. Snakes & Ladders Board Screen
export const SnakesLaddersBoardScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const hapticsEnabled = useAuthStore((s) => s.hapticsEnabled);
  const {
    gameState,
    isOnline,
    mySeatIndex,
    isRolling,
    chatBanners,
    rollDice,
    resignMatch,
    sendQuickChat,
    sendReaction,
  } = useGameStore();

  useEffect(() => {
    if (gameState?.phase === 'FINISHED') {
      triggerHaptic('success', hapticsEnabled);
      navigation.navigate('GameResults');
    }
  }, [gameState?.phase, hapticsEnabled, navigation]);

  if (!gameState || gameState.gameType !== 'SNAKES_LADDERS') {
    return (
      <AmbientBackground>
        <SafeAreaView style={styles.center}>
          <Text style={[TYPOGRAPHY.h2, { color: theme.textPrimary }]}>No active Snakes & Ladders game</Text>
          <GlassButton label="Setup Match" onPress={() => navigation.replace('PlayerCount')} style={{ marginTop: 14 }} />
        </SafeAreaView>
      </AmbientBackground>
    );
  }

  const currentPlayer = gameState.players[gameState.currentSeatIndex];
  const currentPal = PLAYER_COLOR_PALETTE[currentPlayer.color];
  const isMyTurn = !isOnline || mySeatIndex === gameState.currentSeatIndex;
  const canRoll = isMyTurn && currentPlayer.type === 'HUMAN' && gameState.phase === 'ROLL';
  const lastJump = gameState.lastMove?.jump;

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <View style={styles.boardTopBar}>
          <GlassButton label="Leave" variant="secondary" onPress={() => { resignMatch(); navigation.goBack(); }} style={styles.smallBtn} />
          <View style={{ alignItems: 'center' }}>
            <Text style={[TYPOGRAPHY.h3, { color: theme.textPrimary }]}>Snakes & Ladders</Text>
            <Text style={[TYPOGRAPHY.micro, { color: isOnline ? theme.success : theme.textMuted }]}>
              {isOnline ? 'LIVE ONLINE' : `${gameState.players.length} PLAYERS • ${gameState.rules.boardPreset}`}
            </Text>
          </View>
          <GlassButton label="⚙" variant="ghost" onPress={() => navigation.navigate('Settings')} style={styles.smallBtn} />
        </View>

        {chatBanners.length > 0 && (
          <View style={styles.bannerWrap}>
            {chatBanners.slice(-1).map((b) => (
              <GlassCard key={b.id} strong style={{ paddingVertical: 8, paddingHorizontal: 14 }}>
                <Text style={[TYPOGRAPHY.caption, { color: theme.textPrimary }]}>
                  {b.emoji}  <Text style={{ fontWeight: '700' }}>{b.displayName}:</Text> {b.text}
                </Text>
              </GlassCard>
            ))}
          </View>
        )}

        {/* Progress Tracker */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.playersStrip}>
          {gameState.players.map((p) => {
            const active = p.seatIndex === gameState.currentSeatIndex;
            const pal = PLAYER_COLOR_PALETTE[p.color];
            return (
              <GlassCard
                key={p.seatIndex}
                strong={active}
                style={[styles.playerChip, active && { borderColor: pal.primary, borderWidth: 2 }]}
              >
                <AvatarBadge avatarId={p.avatarId} size={32} ringColor={pal.primary} />
                <View>
                  <Text style={[TYPOGRAPHY.caption, { color: theme.textPrimary, fontWeight: '700' }]}>
                    {p.name}
                  </Text>
                  <Text style={[TYPOGRAPHY.micro, { color: theme.textSecondary }]}>
                    SQ {p.position} / 100
                  </Text>
                </View>
              </GlassCard>
            );
          })}
        </ScrollView>

        <View style={styles.boardCenter}>
          <SnakesLaddersBoard state={gameState} size={BOARD_SIZE} />
        </View>

        <GlassCard strong style={styles.controlDock}>
          <View style={{ flex: 1 }}>
            <Text style={[TYPOGRAPHY.micro, { color: currentPal.primary }]}>
              {currentPlayer.type === 'AI' ? 'AI TURN' : isMyTurn ? 'YOUR TURN' : 'WAITING'}
            </Text>
            <Text style={[TYPOGRAPHY.h2, { color: theme.textPrimary }]}>{currentPlayer.name}</Text>
            <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary, marginTop: 2 }]}>
              {lastJump
                ? lastJump.type === 'LADDER'
                  ? `🪜 Climbed ${lastJump.from} → ${lastJump.to}!`
                  : `🐍 Slid ${lastJump.from} → ${lastJump.to}!`
                : gameState.lastMove?.bounced
                  ? 'Bounced back! Need exact roll.'
                  : 'Roll dice to race to 100'}
            </Text>
          </View>
          <Dice3D
            value={gameState.currentDice}
            rolling={isRolling}
            canRoll={canRoll}
            accentColor={currentPal.primary}
            onPress={() => {
              triggerHaptic('medium', hapticsEnabled);
              rollDice();
            }}
          />
        </GlassCard>

        <QuickChatOverlay onSendPreset={sendQuickChat} onSendEmoji={sendReaction} />
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 23. Game Results / Winner Screen
export const GameResultsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const { resultSummary, startLocalMatch, resetMatch } = useGameStore();

  const winner = resultSummary?.rankings[0];

  return (
    <AmbientBackground>
      <ConfettiBurst active />
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.resultsPad}>
          <GlassCard strong style={{ alignItems: 'center', paddingVertical: 28 }}>
            <Text style={{ fontSize: 64 }}>🏆</Text>
            <Text style={[TYPOGRAPHY.micro, { color: theme.warning, marginTop: 6 }]}>CHAMPION</Text>
            <Text style={[TYPOGRAPHY.hero, { color: theme.textPrimary, marginTop: 4 }]}>
              {winner?.name ?? 'Winner!'}
            </Text>
            <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary, marginTop: 6 }]}>
              {resultSummary?.gameType === 'LUDO' ? 'Ludo' : 'Snakes & Ladders'}  •  {resultSummary?.totalMoves ?? 0} moves  •  {resultSummary?.durationSeconds ?? 0}s
            </Text>
            <View style={styles.rewardRow}>
              <GlassCard style={styles.rewardChip}>
                <Text style={[TYPOGRAPHY.bodyBold, { color: theme.accent }]}>+140 XP</Text>
              </GlassCard>
              <GlassCard style={styles.rewardChip}>
                <Text style={[TYPOGRAPHY.bodyBold, { color: theme.warning }]}>+90 Coins</Text>
              </GlassCard>
            </View>
          </GlassCard>

          <Text style={[TYPOGRAPHY.h3, { color: theme.textPrimary, marginTop: 20, marginBottom: 10 }]}>
            Final Standings
          </Text>
          {(resultSummary?.rankings ?? []).map((r) => (
            <GlassCard key={r.seatIndex} style={styles.rankRow}>
              <Text style={[TYPOGRAPHY.h2, { color: r.rank === 1 ? theme.warning : theme.textSecondary, width: 34 }]}>
                #{r.rank}
              </Text>
              <View style={{ flex: 1 }}>
                <Text style={[TYPOGRAPHY.bodyBold, { color: theme.textPrimary }]}>{r.name}</Text>
                <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary }]}>
                  {r.type === 'AI' ? 'AI Opponent' : 'Player'}  •  {PLAYER_COLOR_PALETTE[r.color].name}
                </Text>
              </View>
            </GlassCard>
          ))}

          <View style={{ gap: 10, marginTop: 22 }}>
            <GlassButton
              label="Rematch"
              icon="🔄"
              onPress={() => {
                startLocalMatch();
                navigation.replace(resultSummary?.gameType === 'LUDO' ? 'LudoBoard' : 'SnakesLaddersBoard');
              }}
            />
            <GlassButton
              label="Back to Home"
              variant="secondary"
              onPress={() => {
                resetMatch();
                navigation.popToTop();
              }}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.lg },
  boardTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  smallBtn: { minWidth: 68, paddingVertical: 8 },
  bannerWrap: { position: 'absolute', top: 76, left: 16, right: 16, alignItems: 'center', zIndex: 40 },
  reactionsLayer: { position: 'absolute', bottom: 120, left: 0, right: 0, alignItems: 'center', zIndex: 45 },
  playersStrip: { paddingHorizontal: 14, paddingVertical: 6, gap: 8, maxHeight: 68 },
  playerChip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 16 },
  boardCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  controlDock: {
    marginHorizontal: 14,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  resultsPad: { padding: SPACING.lg, paddingBottom: 40 },
  rewardRow: { flexDirection: 'row', gap: 12, marginTop: 18 },
  rewardChip: { paddingVertical: 8, paddingHorizontal: 16, borderRadius: 99 },
  rankRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, paddingVertical: 12 },
});
