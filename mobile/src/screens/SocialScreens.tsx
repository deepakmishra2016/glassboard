import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AmbientBackground,
  AvatarBadge,
  GlassButton,
  GlassCard,
  GlassInput,
} from '../components/glass/GlassPrimitives';
import { useTheme } from '../theme/ThemeContext';
import { SPACING, TYPOGRAPHY } from '../theme/tokens';
import { apiRequest } from '../services/api';

interface FriendItem {
  id: string;
  playerId: string;
  username: string;
  onlineStatus: string;
  profile?: { displayName: string; avatarId: string; level: number };
}

// 14. Friends List Screen
export const FriendsListScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { theme } = useTheme();
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [recent, setRecent] = useState<FriendItem[]>([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [fRes, rRes] = await Promise.all([
        apiRequest<{ friends: FriendItem[] }>('/friends'),
        apiRequest<{ players: FriendItem[] }>('/friends/recent-players'),
      ]);
      setFriends(fRes.friends);
      setRecent(rRes.players);
      setStatusNote(null);
    } catch {
      setStatusNote('Sign in and connect to backend to sync your live friends list.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.pad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>Friends</Text>
          <View style={styles.actionRow}>
            <GlassButton label="Search" icon="🔍" variant="secondary" style={{ flex: 1 }} onPress={() => navigation.navigate('FriendSearch')} />
            <GlassButton label="Requests" icon="📩" variant="secondary" style={{ flex: 1 }} onPress={() => navigation.navigate('FriendRequests')} />
          </View>

          {statusNote && (
            <GlassCard style={{ marginBottom: 14 }}>
              <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary }]}>{statusNote}</Text>
            </GlassCard>
          )}

          <Text style={[TYPOGRAPHY.h3, { color: theme.textPrimary, marginBottom: 8 }]}>
            Your Friends ({friends.length})
          </Text>
          {friends.length === 0 ? (
            <GlassCard style={{ marginBottom: 16 }}>
              <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary }]}>
                No friends added yet. Search by username or player ID to squad up!
              </Text>
            </GlassCard>
          ) : (
            friends.map((f) => (
              <GlassCard key={f.id} style={styles.rowCard}>
                <AvatarBadge
                  avatarId={f.profile?.avatarId ?? 'aurora'}
                  size={44}
                  online={f.onlineStatus !== 'OFFLINE'}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[TYPOGRAPHY.bodyBold, { color: theme.textPrimary }]}>
                    {f.profile?.displayName ?? f.username}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary }]}>
                    {f.playerId}  •  {f.onlineStatus}
                  </Text>
                </View>
                <GlassButton label="Invite" variant="secondary" onPress={() => navigation.navigate('CreateRoom')} style={styles.compactBtn} />
              </GlassCard>
            ))
          )}

          {recent.length > 0 && (
            <>
              <Text style={[TYPOGRAPHY.h3, { color: theme.textPrimary, marginTop: 14, marginBottom: 8 }]}>
                Recent Players
              </Text>
              {recent.map((r) => (
                <GlassCard key={r.id} style={styles.rowCard}>
                  <AvatarBadge avatarId={r.profile?.avatarId ?? 'nova'} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={[TYPOGRAPHY.bodyBold, { color: theme.textPrimary }]}>
                      {r.profile?.displayName ?? r.username}
                    </Text>
                    <Text style={[TYPOGRAPHY.caption, { color: theme.textMuted }]}>{r.playerId}</Text>
                  </View>
                </GlassCard>
              ))}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 15. Friend Search Screen
export const FriendSearchScreen: React.FC<{ navigation: any }> = () => {
  const { theme } = useTheme();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FriendItem[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const search = async () => {
    setFeedback(null);
    try {
      const res = await apiRequest<{ users: FriendItem[] }>(
        `/users/search?q=${encodeURIComponent(query.trim())}`,
      );
      setResults(res.users);
      if (res.users.length === 0) setFeedback('No matching players found.');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const sendReq = async (userId: string) => {
    try {
      await apiRequest('/friends/requests', {
        method: 'POST',
        body: JSON.stringify({ targetUserId: userId }),
      });
      setFeedback('Friend request sent!');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.pad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary }]}>Find Friends</Text>
          <GlassCard strong style={{ marginTop: 12 }}>
            <GlassInput
              label="Username or Player ID (e.g. GB-482910)"
              value={query}
              onChangeText={setQuery}
              placeholder="Search players..."
              autoCapitalize="none"
            />
            <GlassButton label="Search" onPress={search} />
          </GlassCard>

          {feedback && (
            <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary, marginTop: 12 }]}>{feedback}</Text>
          )}

          <View style={{ marginTop: 14 }}>
            {results.map((u) => (
              <GlassCard key={u.id} style={styles.rowCard}>
                <AvatarBadge avatarId={u.profile?.avatarId ?? 'aurora'} size={42} />
                <View style={{ flex: 1 }}>
                  <Text style={[TYPOGRAPHY.bodyBold, { color: theme.textPrimary }]}>
                    {u.profile?.displayName ?? u.username}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: theme.textMuted }]}>
                    @{u.username}  •  {u.playerId}
                  </Text>
                </View>
                <GlassButton label="Add" onPress={() => sendReq(u.id)} style={styles.compactBtn} />
              </GlassCard>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

// 16. Friend Requests Screen
export const FriendRequestsScreen: React.FC<{ navigation: any }> = () => {
  const { theme } = useTheme();
  const [incoming, setIncoming] = useState<Array<{ id: string; sender: FriendItem }>>([]);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ incoming: Array<{ id: string; sender: FriendItem }> }>('/friends/requests');
      setIncoming(res.incoming);
    } catch {
      setIncoming([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const respond = async (id: string, action: 'accept' | 'reject') => {
    await apiRequest(`/friends/requests/${id}/${action}`, { method: 'POST' }).catch(() => undefined);
    load();
  };

  return (
    <AmbientBackground>
      <SafeAreaView style={styles.flex}>
        <ScrollView contentContainerStyle={styles.pad}>
          <Text style={[TYPOGRAPHY.h1, { color: theme.textPrimary, marginBottom: 14 }]}>
            Friend Requests
          </Text>
          {incoming.length === 0 ? (
            <GlassCard>
              <Text style={[TYPOGRAPHY.body, { color: theme.textSecondary }]}>
                No pending incoming requests.
              </Text>
            </GlassCard>
          ) : (
            incoming.map((r) => (
              <GlassCard key={r.id} style={styles.rowCard}>
                <AvatarBadge avatarId={r.sender.profile?.avatarId ?? 'aurora'} size={42} />
                <View style={{ flex: 1 }}>
                  <Text style={[TYPOGRAPHY.bodyBold, { color: theme.textPrimary }]}>
                    {r.sender.profile?.displayName ?? r.sender.username}
                  </Text>
                  <Text style={[TYPOGRAPHY.caption, { color: theme.textMuted }]}>{r.sender.playerId}</Text>
                </View>
                <GlassButton label="Accept" onPress={() => respond(r.id, 'accept')} style={styles.compactBtn} />
                <GlassButton label="✕" variant="danger" onPress={() => respond(r.id, 'reject')} style={styles.compactBtn} />
              </GlassCard>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </AmbientBackground>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: SPACING.md, paddingBottom: 100 },
  actionRow: { flexDirection: 'row', gap: 10, marginVertical: 14 },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  compactBtn: { paddingVertical: 8, paddingHorizontal: 12 },
});
