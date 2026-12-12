import React, { useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  type AccessibilityRole,
  type AccessibilityState,
  type GestureResponderEvent,
  type Insets,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { springs, swell as swellPresets } from '../../theme/motion';
import { GlassSurface } from './GlassSurface';
import type { GlassMaterial } from './materials';
import { useAccessibilityPrefs } from './useAccessibilityPrefs';

const useNativeDriver = Platform.OS !== 'web';

// Created on first use rather than at import, so importing the kit has no side effects.
let animatedPressable: ReturnType<
  typeof Animated.createAnimatedComponent<typeof Pressable>
> | null = null;
function getAnimatedPressable() {
  animatedPressable ??= Animated.createAnimatedComponent(Pressable);
  return animatedPressable;
}

export interface GlassPressableProps {
  onPress?: (event: GestureResponderEvent) => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  accessibilityLabel: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  disabled?: boolean;
  hitSlop?: Insets | number;
  /** The glass body behind the content; null keeps the press motion without a body. */
  material?: GlassMaterial | null;
  radius?: number;
  /** Scale the glass swells to under a finger (see `swell` presets). */
  swell?: number;
  /** Bend what passes behind the rim (web). */
  lens?: boolean;
  /** Layout and padding of the control; the glass fills it. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
  children?: React.ReactNode;
}

/**
 * A control that behaves like a drop of glass: pressed, it swells on an
 * under-damped spring and lets light into its body; released, it settles
 * back with a small overshoot (reference press spring, ω 16, ζ 0.6). Under
 * Reduce Motion only the light changes.
 */
export function GlassPressable({
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityRole = 'button',
  accessibilityHint,
  accessibilityState,
  disabled,
  hitSlop,
  material = 'clear',
  radius = 22,
  swell = swellPresets.medium,
  lens = false,
  style,
  testID,
  children,
}: GlassPressableProps) {
  const { reduceMotion } = useAccessibilityPrefs();
  const AnimatedPressable = getAnimatedPressable();
  const scale = useRef(new Animated.Value(1)).current;
  const light = useRef(new Animated.Value(0)).current;

  const settle = (toScale: number, toLight: number, lightMs: number) => {
    if (!reduceMotion) {
      Animated.spring(scale, { toValue: toScale, ...springs.press, useNativeDriver }).start();
    }
    Animated.timing(light, { toValue: toLight, duration: lightMs, useNativeDriver }).start();
  };

  const lightColor = material === 'chalk' ? '#000000' : '#FFFFFF';
  const lightPeak = material === 'chalk' ? 0.08 : 0.1;

  return (
    <AnimatedPressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => settle(swell, 1, 90)}
      onPressOut={() => settle(1, 0, 280)}
      disabled={disabled}
      hitSlop={hitSlop}
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityRole}
      accessibilityHint={accessibilityHint}
      accessibilityState={disabled ? { ...accessibilityState, disabled: true } : accessibilityState}
      style={[
        { borderRadius: radius },
        style,
        disabled && styles.disabled,
        { transform: [{ scale }] },
      ]}
    >
      {material ? (
        <GlassSurface
          material={material}
          radius={radius}
          lens={lens}
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.under]}
        />
      ) : null}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.under,
          {
            borderRadius: radius,
            backgroundColor: lightColor,
            opacity: light.interpolate({ inputRange: [0, 1], outputRange: [0, lightPeak] }),
          },
        ]}
      />
      {children}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  // Beneath the content: on the web, positioned layers would otherwise paint over in-flow icons.
  under: {
    zIndex: -1,
  },
  disabled: {
    opacity: 0.4,
  },
});
