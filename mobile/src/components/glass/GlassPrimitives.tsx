import React from 'react';
import {
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { AVATAR_CATALOG } from '@glassboard/game-engine';
import { useTheme } from '../../theme/ThemeContext';
import { RADII, TYPOGRAPHY } from '../../theme/tokens';

export const AmbientBackground: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { theme } = useTheme();
  return (
    <View style={styles.flex}>
      <LinearGradient
        colors={theme.bgGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {/* Soft ambient glass light orbs */}
      <View style={[styles.orb, styles.orbA, { backgroundColor: theme.orbA }]} />
      <View style={[styles.orb, styles.orbB, { backgroundColor: theme.orbB }]} />
      <View style={[styles.orb, styles.orbC, { backgroundColor: theme.orbC }]} />
      {children}
    </View>
  );
};

interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  strong?: boolean;
  intensity?: number;
  onPress?: () => void;
}

export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  style,
  strong = false,
  intensity = 32,
  onPress,
}) => {
  const { theme } = useTheme();
  const inner = (
    <View
      style={[
        styles.cardBase,
        {
          borderColor: theme.glassBorder,
          backgroundColor: strong ? theme.glassFillStrong : theme.glassFill,
          shadowColor: theme.cardShadow,
        },
        style,
      ]}
    >
      {Platform.OS !== 'web' && (
        <BlurView
          intensity={intensity}
          tint={theme.blurTint}
          style={StyleSheet.absoluteFill}
        />
      )}
      <LinearGradient
        colors={[theme.glassHighlight, 'transparent']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 0.6 }}
        style={styles.specularTop}
        pointerEvents="none"
      />
      {children}
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
        {inner}
      </Pressable>
    );
  }
  return inner;
};

interface GlassButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const GlassButton: React.FC<GlassButtonProps> = ({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  style,
}) => {
  const { theme } = useTheme();

  if (variant === 'primary') {
    return (
      <Pressable
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.btnWrap,
          { opacity: disabled ? 0.45 : pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
          style,
        ]}
      >
        <LinearGradient
          colors={theme.accentGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.btnInner}
        >
          <Text style={[styles.btnText, { color: '#FFFFFF' }]}>
            {icon ? `${icon}  ${label}` : label}
          </Text>
        </LinearGradient>
      </Pressable>
    );
  }

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btnWrap,
        styles.btnInner,
        {
          backgroundColor:
            variant === 'danger'
              ? 'rgba(239, 68, 68, 0.2)'
              : variant === 'ghost'
                ? 'transparent'
                : theme.glassFillStrong,
          borderWidth: 1,
          borderColor: variant === 'danger' ? 'rgba(239, 68, 68, 0.5)' : theme.glassBorder,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      <Text
        style={[
          styles.btnText,
          { color: variant === 'danger' ? theme.danger : theme.textPrimary },
        ]}
      >
        {icon ? `${icon}  ${label}` : label}
      </Text>
    </Pressable>
  );
};

export const GlassInput: React.FC<TextInputProps & { label?: string }> = ({ label, style, ...props }) => {
  const { theme } = useTheme();
  return (
    <View style={{ marginBottom: 12 }}>
      {label && (
        <Text style={[TYPOGRAPHY.caption, { color: theme.textSecondary, marginBottom: 6 }]}>
          {label}
        </Text>
      )}
      <TextInput
        placeholderTextColor={theme.textMuted}
        style={[
          styles.input,
          {
            color: theme.textPrimary,
            backgroundColor: theme.glassFillStrong,
            borderColor: theme.glassBorder,
          },
          style,
        ]}
        {...props}
      />
    </View>
  );
};

export const GlassChip: React.FC<{
  label: string;
  selected?: boolean;
  onPress?: () => void;
  accentColor?: string;
}> = ({ label, selected = false, onPress, accentColor }) => {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? accentColor ?? theme.accent : theme.glassFill,
          borderColor: selected ? 'rgba(255,255,255,0.4)' : theme.glassBorder,
        },
      ]}
    >
      <Text
        style={[
          TYPOGRAPHY.caption,
          { color: selected ? '#FFFFFF' : theme.textPrimary, fontWeight: selected ? '700' : '500' },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
};

export const AvatarBadge: React.FC<{
  avatarId: string;
  size?: number;
  ringColor?: string;
  online?: boolean;
}> = ({ avatarId, size = 44, ringColor, online }) => {
  const avatar = AVATAR_CATALOG.find((a) => a.id === avatarId) ?? AVATAR_CATALOG[0];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: `${avatar.accent}33`,
        borderWidth: ringColor ? 2.5 : 1.5,
        borderColor: ringColor ?? 'rgba(255,255,255,0.5)',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontSize: size * 0.5 }}>{avatar.emoji}</Text>
      {online !== undefined && (
        <View
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: Math.max(10, size * 0.26),
            height: Math.max(10, size * 0.26),
            borderRadius: 99,
            backgroundColor: online ? '#10B981' : '#94A3B8',
            borderWidth: 2,
            borderColor: '#FFFFFF',
          }}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  orb: {
    position: 'absolute',
    borderRadius: 999,
  },
  orbA: { width: 280, height: 280, top: -60, right: -80 },
  orbB: { width: 240, height: 240, bottom: 120, left: -90 },
  orbC: { width: 200, height: 200, bottom: -40, right: 30 },
  cardBase: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 16,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 18,
    elevation: 4,
  },
  specularTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 18,
    opacity: 0.22,
  },
  btnWrap: {
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  btnInner: {
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADII.md,
  },
  btnText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  input: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
});
