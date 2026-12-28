import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { PLAYER_COLOR_PALETTE } from '@glassboard/game-engine';
import {
  AmbientBackground,
  AvatarBadge,
  GlassButton,
  GlassCard,
  GlassChip,
  GlassInput,
} from '../components/glass/GlassPrimitives';
import { useTheme } from '../theme/ThemeContext';
import { SPACING, TYPOGRAPHY } from '../theme/tokens';
import { useGameStore } from '../store/useGameStore';
import { useAuthStore } from '../store/useAuthStore';
import { apiRequest } from '../services/api';

// 11. Create Room Screen
export const CreateRoomScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const { selectedGame, setSelectedGame, joinOnlineRoom } = useGameStore();
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [fillWithAI, setFillWithAI] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{
        room: { roomCode: string; gameType: 'LUDO' | 'SNAKES_LADDERS'; maxPlayers: number };
      }>('/rooms', {
        method: 'POST',
        body: JSON.stringify({
          gameType: selectedGame,
          mode: 'PRIVATE_ROOM',
          maxPlayers,
          fillWithAI,
        }),
      });
      await joinOnlineRoom(res.room.roomCode, {
        gameType: res.room.gameType,
        maxPlayers: res.room.maxPlayers,
      });
      navigation.replace('MultiplayerLobby');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.pad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>Create Private Room</Text>
          <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary, marginTop: 4, marginBottom: 16 }]}>
            Generate a unique room code and invite friends via WhatsApp or link.
          </Text>

          <GlassCard strong>
            <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary, marginBottom: 8 }]}>
              Select Game
            </Text>
            <View style={styles.rowGap}>
              <GlassChip label="🎲 Ludo" selected={selectedGame === 'LUDO'} onPress={() => setSelectedGame('LUDO')} />
              <GlassChip label="🪜 Snakes & Ladders" selected={selectedGame === 'SNAKES_LADDERS'} onPress={() => setSelectedGame('SNAKES_LADDERS')} />
            </View>

            <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary, marginTop: 16, marginBottom: 8 }]}>
              Max Players
            </Text>
            <View style={styles.rowGap}>
              {[2, 3, 4, 5, 6].map((n) => (
                <GlassChip key={n} label={`${n}P`} selected={maxPlayers === n} onPress={() => setMaxPlayers(n)} />
              ))}
            </View>

            <View style={{ marginTop: 16 }}>
              <GlassChip
                label={fillWithAI ? '🤖 Auto-fill empty slots with AI: ON' : '🤖 Auto-fill with AI: OFF'}
                selected={fillWithAI}
                onPress={() => setFillWithAI((v) => !v)}
              />
            </View>

            {error && (
              <Text style={[TYPOGRAPHY.caption, { color: theme.danger, marginTop: 12 }]}>{error}</Text>
            )}

            <GlassButton
              label={busy ? 'Creating Room...' : 'Create Room & Get Code'}
              onPress={handleCreate}
              disabled={busy}
              style={{ marginTop: 18 }}
            />
          </GlassCard>
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 12. Join Room Screen
export const JoinRoomScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const joinOnlineRoom = useGameStore((s) => s.joinOnlineRoom);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async () => {
    const clean = code.trim().toUpperCase();
    if (clean.length < 4) {
      setError('Enter a valid room code.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiRequest('/rooms/join', {
        method: 'POST',
        body: JSON.stringify({ roomCode: clean }),
      });
      await joinOnlineRoom(clean);
      navigation.replace('MultiplayerLobby');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.pad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>Join Room</Text>
          <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary, marginTop: 4, marginBottom: 16 }]}>
            Enter the room code shared by your friend.
          </Text>

          <GlassCard strong>
            <GlassInput
              label="Room Code"
              placeholder="e.g. A7K9P2"
              autoCapitalize="characters"
              value={code}
              onChangeText={setCode}
              style={{ textAlign: 'center', fontSize: 22, fontWeight: '800', letterSpacing: 4 }}
            />
            {error && (
              <Text style={[TYPOGRAPHY.caption, { color: theme.danger, marginBottom: 10 }]}>{error}</Text>
            )}
            <GlassButton
              label={busy ? 'Joining...' : 'Join Lobby'}
              onPress={handleJoin}
              disabled={busy}
            />
          </GlassCard>
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 13. Multiplayer Lobby Screen
export const MultiplayerLobbyScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const user = useAuthStore((s) => s.user);
  const {
    activeRoom,
    gameState,
    setOnlineReady,
    addOnlineAI,
    kickOnlinePlayer,
    startOnlineMatch,
  } = useGameStore();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (gameState && activeRoom?.status === 'PLAYING') {
      navigation.replace(gameState.gameType === 'LUDO' ? 'LudoBoard' : 'SnakesLaddersBoard');
    }
  }, [activeRoom?.status, gameState, navigation]);

  if (!activeRoom) {
    return (
      <AmbientBackground>
        <SafeAreaView style={styles.center}>
          <Text style={[TYPOGRAPHY.h2, { color: theme.textPrimary }]}>No Active Lobby</Text>
          <GlassButton label="Create Room" onPress={() => navigation.replace('CreateRoom')} style={{ marginTop: 12 }} />
        </SafeAreaView>
      </AmbientBackground>
    );
  }

  const isHost = activeRoom.hostUserId === user?.id;
  const mySlot = activeRoom.slots.find((s) => s.userId === user?.id);

  const shareWhatsApp = () => {
    const text = `Join my GlassBoard ${activeRoom.gameType === 'LUDO' ? 'Ludo' : 'Snakes & Ladders'} match! Room code: ${activeRoom.roomCode}`;
    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`).catch(() => undefined);
  };

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.pad}>
          <GlassCard strong style={{ alignItems: 'center' }}>
            <Text style={[TYPOGRAPHY.micro, { color: theme.textMuted }]}>
              {activeRoom.gameType === 'LUDO' ? 'LUDO ROOM' : 'SNAKES & LADDERS ROOM'}
            </Text>
            <Text style={[TYPOGRAPHY.hero, { color: theme.accent, letterSpacing: 4, marginVertical: 6 }]}>
              {activeRoom.roomCode}
            </Text>
            <View style={styles.rowGap}>
              <GlassButton
                label={copied ? 'Copied!' : 'Copy Code'}
                variant="secondary"
                onPress={async () => {
                  await Clipboard.setStringAsync(activeRoom.roomCode);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
              />
              <GlassButton label="WhatsApp Share" variant="secondary" onPress={shareWhatsApp} />
            </View>
          </GlassCard>

          <Text style={[TYPOGRAPHY.h3, { color: theme.textPrimary, marginTop: 20, marginBottom: 10 }]}>
            Players ({activeRoom.slots.length} / {activeRoom.maxPlayers})
          </Text>
          {activeRoom.slots.map((slot) => {
            const pal = PLAYER_COLOR_PALETTE[slot.color as keyof typeof PLAYER_COLOR_PALETTE] ?? PLAYER_COLOR_PALETTE.ruby;
            return (
              <GlassCard key={slot.seatIndex} style={styles.slotRow}>
                <AvatarBadge avatarId={slot.avatarId} size={42} ringColor={pal.primary} online={slot.isConnected} />
                <View style={{ flex: 1 }}>
                  <Text style={[TYPOGRAPHY.bodyBold, { color: theme.textPrimary }]}>
                    {slot.displayName} {slot.userId === activeRoom.hostUserId ? '👑' : ''}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary }]}>
                    {slot.type === 'AI' ? `AI (${slot.aiDifficulty})` : slot.isReady ? 'Ready' : 'Not Ready'}
                  </Text>
                </View>
                {isHost && slot.userId !== user?.id && (
                  <GlassButton
                    label="Remove"
                    variant="danger"
                    onPress={() => kickOnlinePlayer(slot.seatIndex)}
                    style={{ paddingVertical: 6, paddingHorizontal: 10 }}
                  />
                )}
              </GlassCard>
            );
          })}

          {error && <Text style={[TYPOGRAPHY.caption, { color: theme.danger, marginTop: 8 }]}>{error}</Text>}

          <View style={{ gap: 10, marginTop: 18 }}>
            {isHost && activeRoom.slots.length < activeRoom.maxPlayers && (
              <GlassButton label="Add AI Bot" icon="🤖" variant="secondary" onPress={() => addOnlineAI('MEDIUM')} />
            )}
            {isHost ? (
              <GlassButton
                label="Start Game"
                icon="🚀"
                onPress={async () => {
                  try {
                    await startOnlineMatch();
                  } catch (err) {
                    setError((err as Error).message);
                  }
                }}
              />
            ) : (
              <GlassButton
                label={mySlot?.isReady ? 'Unready' : 'I am Ready'}
                onPress={() => setOnlineReady(!mySlot?.isReady)}
              />
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: SPACING.md, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACING.lg },
  rowGap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
});
