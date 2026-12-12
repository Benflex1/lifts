import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet } from 'react-native';
import { colors } from '../theme';
import { useAccessibilityPrefs } from './glass/useAccessibilityPrefs';

const useNativeDriver = Platform.OS !== 'web';

/** The dot breathes only while something is running, and never under Reduce Motion. */
export function pulseEnabled(live: boolean, reduceMotion: boolean): boolean {
  return live && !reduceMotion;
}

/** A small Arc dot marking a running session; it breathes slowly while live. */
export function LiveDot({ live = true, size = 8 }: { live?: boolean; size?: number }) {
  const { reduceMotion } = useAccessibilityPrefs();
  const opacity = useRef(new Animated.Value(1)).current;
  const pulsing = pulseEnabled(live, reduceMotion);

  useEffect(() => {
    if (!pulsing) {
      opacity.setValue(1);
      return;
    }
    const breathe = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.35,
          duration: 900,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver,
        }),
      ]),
    );
    breathe.start();
    return () => breathe.stop();
  }, [pulsing, opacity]);

  return (
    <Animated.View
      accessible={false}
      style={[
        styles.dot,
        { width: size, height: size, borderRadius: size / 2, opacity },
        !live && styles.idle,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  dot: {
    backgroundColor: colors.live,
  },
  idle: {
    backgroundColor: colors.textMuted,
  },
});
