import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet } from 'react-native';
import { springs } from '../../theme/motion';
import { GlassSurface } from './GlassSurface';
import type { GlassMaterial } from './materials';
import { lensFrame } from './lens';
import { useAccessibilityPrefs } from './useAccessibilityPrefs';

const useNativeDriver = Platform.OS !== 'web';

export interface TravelLensProps {
  index: number;
  count: number;
  /** Measured track width; 0 until laid out. */
  width: number;
  inset: number;
  radius: number;
  material?: GlassMaterial;
  /** While set, the lens follows this x (a finger) instead of its option. */
  dragX?: number | null;
}

/**
 * A lens of clear glass that marks the selected option and travels to the next
 * one: it swells while it moves (wider and taller, as in the reference) and
 * settles on the travel spring (ω 14, ζ 0.75). A finger can hold it and drag
 * it, on the stiff drag spring.
 */
export function TravelLens({
  index,
  count,
  width,
  inset,
  radius,
  material = 'clear',
  dragX = null,
}: TravelLensProps) {
  const { reduceMotion } = useAccessibilityPrefs();
  const frame = lensFrame(index, count, width, inset);
  const x = useRef(new Animated.Value(frame.x)).current;
  const stretch = useRef(new Animated.Value(0)).current;
  const placed = useRef({ index, width });

  useEffect(() => {
    if (dragX !== null) {
      const target = Math.min(
        width - inset - frame.width,
        Math.max(inset, dragX - frame.width / 2),
      );
      Animated.spring(x, { toValue: target, ...springs.drag, useNativeDriver }).start();
      Animated.timing(stretch, { toValue: 0.6, duration: 120, useNativeDriver }).start();
      return;
    }
    const previous = placed.current;
    placed.current = { index, width };
    // A new layout (or no motion wanted) places the lens; only a new selection travels.
    if (reduceMotion || previous.width !== width || width === 0) {
      x.setValue(frame.x);
      stretch.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.spring(x, { toValue: frame.x, ...springs.travel, useNativeDriver }),
      Animated.sequence([
        Animated.timing(stretch, {
          toValue: previous.index === index ? 0 : 1,
          duration: 110,
          useNativeDriver,
        }),
        Animated.spring(stretch, { toValue: 0, ...springs.travel, useNativeDriver }),
      ]),
    ]).start();
  }, [dragX, frame.width, frame.x, index, inset, reduceMotion, stretch, width, x]);

  if (frame.width <= 0) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.lens,
        {
          top: inset,
          bottom: inset,
          width: frame.width,
          transform: [
            { translateX: x },
            { scaleX: stretch.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) },
            { scaleY: stretch.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] }) },
          ],
        },
      ]}
    >
      <GlassSurface material={material} radius={radius} flat style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  lens: {
    position: 'absolute',
    left: 0,
  },
});
