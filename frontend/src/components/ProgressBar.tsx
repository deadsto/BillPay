import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { colors as c } from '../theme';

export function ProgressBar({ value, color = c.blue, height = 8 }: { value: number; color?: string; height?: number }) {
  const progress = useRef(new Animated.Value(0)).current;
  const clamped = Math.max(0, Math.min(100, value));
  useEffect(() => {
    Animated.timing(progress, { toValue: clamped, duration: 650, useNativeDriver: false }).start();
  }, [clamped, progress]);
  const width = progress.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] });
  return (
    <View style={[styles.track, { height }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}>
      <Animated.View style={[styles.fill, { width, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: '100%', backgroundColor: '#E9EDF5', overflow: 'hidden', borderRadius: 999 },
  fill: { height: '100%', borderRadius: 999 },
});
