import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { QUICK_CHAT_PRESETS, REACTION_EMOJIS } from '@glassboard/game-engine';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, TYPOGRAPHY } from '../../theme/tokens';

interface QuickChatOverlayProps {
  onSendPreset: (presetId: string) => void;
  onSendEmoji: (emoji: string) => void;
}

export const QuickChatOverlay: React.FC<QuickChatOverlayProps> = ({
  onSendPreset,
  onSendEmoji,
}) => {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.anchor}>
      {open && (
        <View
          style={[
            styles.panel,
            {
              backgroundColor: theme.glassFillStrong,
              borderColor: theme.glassBorder,
            },
          ]}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.emojiRow}>
            {REACTION_EMOJIS.map((emoji) => (
              <Pressable
                key={emoji}
                onPress={() => {
                  onSendEmoji(emoji);
                  setOpen(false);
                }}
                style={styles.emojiBtn}
              >
                <Text style={{ fontSize: 22 }}>{emoji}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.presetGrid}>
            {QUICK_CHAT_PRESETS.map((preset) => (
              <Pressable
                key={preset.id}
                onPress={() => {
                  onSendPreset(preset.id);
                  setOpen(false);
                }}
                style={[styles.presetBtn, { borderColor: theme.glassBorder }]}
              >
                <Text style={[TYPOGRAPHY.caption, { color: theme.textPrimary }]}>
                  {preset.emoji}  {preset.text}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <Pressable
        onPress={() => setOpen((v) => !v)}
        style={[
          styles.fab,
          {
            backgroundColor: open ? theme.accent : theme.glassFillStrong,
            borderColor: theme.glassBorder,
          },
        ]}
      >
        <Text style={{ fontSize: 20 }}>{open ? '✕' : '💬'}</Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    right: 16,
    bottom: 24,
    alignItems: 'flex-end',
    zIndex: 50,
  },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },
  panel: {
    marginBottom: 10,
    width: 280,
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 8,
  },
  emojiRow: {
    gap: 8,
    paddingBottom: 10,
  },
  emojiBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
});
