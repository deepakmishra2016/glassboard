import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

const PIP_LAYOUTS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [[26, 26], [74, 74]],
  3: [[26, 26], [50, 50], [74, 74]],
  4: [[26, 26], [74, 26], [26, 74], [74, 74]],
  5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
  6: [[26, 24], [74, 24], [26, 50], [74, 50], [26, 76], [74, 76]],
};

interface Dice3DProps {
  value: number | null;
  rolling: boolean;
  canRoll: boolean;
  accentColor: string;
  onPress: () => void;
  size?: number;
}

export const Dice3D: React.FC<Dice3DProps> = ({
  value,
  rolling,
  canRoll,
  accentColor,
  onPress,
  size = 64,
}) => {
  const rotate = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (rolling) {
      rotate.value = withSequence(
        withTiming(180, { duration: 150 }),
        withTiming(360, { duration: 150 }),
        withTiming(0, { duration: 1 }),
      );
      scale.value = withSequence(withTiming(1.18, { duration: 140 }), withSpring(1));
    } else if (value !== null) {
      scale.value = withSequence(withTiming(1.12, { duration: 90 }), withSpring(1));
    }
  }, [rolling, value, rotate, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotate.value}deg` }, { scale: scale.value }],
  }));

  const pips = PIP_LAYOUTS[value ?? 6] ?? PIP_LAYOUTS[1];

  return (
    <Pressable
      onPress={onPress}
      disabled={!canRoll || rolling}
      style={[
        styles.touchWrap,
        {
          borderColor: canRoll ? accentColor : 'rgba(255,255,255,0.2)',
          shadowColor: canRoll ? accentColor : 'transparent',
          opacity: canRoll || rolling || value !== null ? 1 : 0.6,
        },
      ]}
    >
      <Animated.View style={animStyle}>
        <LinearGradient
          colors={['#FFFFFF', '#E2E8F0']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.dieFace, { width: size, height: size, borderRadius: size * 0.24 }]}
        >
          {pips.map(([x, y], idx) => (
            <View
              key={idx}
              style={[
                styles.pip,
                {
                  width: size * 0.17,
                  height: size * 0.17,
                  borderRadius: size * 0.09,
                  left: `${x}%`,
                  top: `${y}%`,
                  marginLeft: -(size * 0.085),
                  marginTop: -(size * 0.085),
                  backgroundColor: value === 6 ? accentColor : '#0F172A',
                },
              ]}
            />
          ))}
        </LinearGradient>
      </Animated.View>
      <Text style={[styles.hint, { color: canRoll ? accentColor : '#94A3B8' }]}>
        {rolling ? 'ROLLING' : canRoll ? 'TAP TO ROLL' : 'WAIT'}
      </Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  touchWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    borderRadius: 22,
    borderWidth: 2,
    backgroundColor: 'rgba(255,255,255,0.12)',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
  },
  dieFace: {
    position: 'relative',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 6,
    elevation: 6,
  },
  pip: {
    position: 'absolute',
  },
  hint: {
    marginTop: 5,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
});
