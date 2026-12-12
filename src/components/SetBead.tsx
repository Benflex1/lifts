import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet } from 'react-native';
import { Check } from 'lucide-react-native';
import { AppTouchable } from './ui';
import { colors } from '../theme';
import { springs } from '../theme/motion';
import { useAccessibilityPrefs } from './glass/useAccessibilityPrefs';

const useNativeDriver = Platform.OS !== 'web';
const SIZE = 44;

export interface SetBeadProps {
  checked: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}

/**
 * The set-complete control. Open, it is a ring of glass with a faint check;
 * done, a solid chalk bead with a black check that pops on the `pop` spring.
 * Under Reduce Motion the state changes without the pop.
 */
export const SetBead = React.memo(function SetBead({
  checked,
  onPress,
  accessibilityLabel,
}: SetBeadProps) {
  const { reduceMotion } = useAccessibilityPrefs();
  const scale = useRef(new Animated.Value(1)).current;
  const wasChecked = useRef(checked);

  useEffect(() => {
    const becameChecked = checked && !wasChecked.current;
    wasChecked.current = checked;
    if (!becameChecked || reduceMotion) return;
    scale.setValue(0.78);
    Animated.spring(scale, { toValue: 1, ...springs.pop, useNativeDriver }).start();
  }, [checked, reduceMotion, scale]);

  return (
    <AppTouchable
      style={styles.hit}
      onPress={onPress}
      activeOpacity={0.8}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked }}
      aria-checked={checked}
    >
      <Animated.View
        style={[styles.bead, checked ? styles.done : styles.open, { transform: [{ scale }] }]}
      >
        <Check
          size={20}
          color={checked ? colors.onPrimary : colors.textFaint}
          strokeWidth={checked ? 3 : 2.4}
        />
      </Animated.View>
    </AppTouchable>
  );
});

const styles = StyleSheet.create({
  hit: {
    width: SIZE,
    height: SIZE,
    marginLeft: 4,
  },
  bead: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A ring of clear glass: a lit hairline rim over a faint body.
  open: {
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    boxShadow: 'inset 1px 1px 0 0 rgba(255, 255, 255, 0.08)',
  },
  // Chalk glass: solid, with the rim light still reading along the top edge.
  done: {
    backgroundColor: colors.primary,
    boxShadow: 'inset 0 1px 0 0 rgba(255, 255, 255, 0.95), inset 0 -2px 3px 0 rgba(0, 0, 0, 0.14)',
  },
});
