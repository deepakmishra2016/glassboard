import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

const COLORS = ['#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#F472B6', '#FDE047'];

const Piece: React.FC<{ index: number }> = ({ index }) => {
  const startX = ((index * 37) % 340) - 170;
  const drift = ((index * 29) % 120) - 60;
  const y = useSharedValue(-40);
  const rot = useSharedValue(0);
  const opacity = useSharedValue(1);

  useEffect(() => {
    const delay = (index % 8) * 90;
    y.value = withDelay(delay, withTiming(620, { duration: 2200 + (index % 5) * 300 }));
    rot.value = withDelay(delay, withTiming(720 + (index % 3) * 180, { duration: 2400 }));
    opacity.value = withDelay(delay + 1700, withTiming(0, { duration: 700 }));
  }, [index, opacity, rot, y]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateX: startX + drift * (y.value / 620) },
      { translateY: y.value },
      { rotate: `${rot.value}deg` },
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.piece,
        {
          backgroundColor: COLORS[index % COLORS.length],
          width: index % 2 === 0 ? 10 : 7,
          height: index % 3 === 0 ? 14 : 9,
        },
        style,
      ]}
    />
  );
};

export const ConfettiBurst: React.FC<{ active?: boolean }> = ({ active = true }) => {
  if (!active) return null;
  return (
    <View style={styles.container} pointerEvents="none">
      {Array.from({ length: 32 }, (_, i) => (
        <Piece key={i} index={i} />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    overflow: 'hidden',
    zIndex: 99,
  },
  piece: {
    position: 'absolute',
    top: 0,
    borderRadius: 3,
  },
});
