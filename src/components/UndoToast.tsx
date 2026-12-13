import React, { useEffect, useRef } from 'react';
import { Text, StyleSheet, Animated, Platform } from 'react-native';
import { AppTouchable } from './ui';
import { colors } from '../theme';
import { springs } from '../theme/motion';
import { GlassSurface } from './glass/GlassSurface';
import { useI18n } from '../i18n';
import { useAccessibilityPrefs } from './glass/useAccessibilityPrefs';

const useNativeDriver = Platform.OS !== 'web';
const DEFAULT_DURATION_MS = 5000;

export interface UndoToastProps {
  visible: boolean;
  message: string;
  actionLabel?: string;
  durationMs?: number;
  /** Distance from the bottom edge; lets the host keep the toast above other floating surfaces. */
  bottomOffset?: number;
  onUndo: () => void;
  onExpire: () => void;
}

/**
 * A floating glass capsule with one action. It expires on its own after `durationMs`;
 * a new `message` while visible restarts the countdown. Knows nothing about what was undone.
 */
export const UndoToast: React.FC<UndoToastProps> = ({
  visible,
  message,
  actionLabel,
  durationMs = DEFAULT_DURATION_MS,
  bottomOffset = 24,
  onUndo,
  onExpire,
}) => {
  const { t } = useI18n();
  const label = actionLabel ?? t('common.undo');
  const { reduceMotion } = useAccessibilityPrefs();
  const slideAnim = useRef(new Animated.Value(24)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    if (!visible) return;

    if (reduceMotion) slideAnim.setValue(0);
    Animated.parallel([
      reduceMotion
        ? Animated.timing(slideAnim, { toValue: 0, duration: 0, useNativeDriver })
        : Animated.spring(slideAnim, { toValue: 0, ...springs.pop, useNativeDriver }),
      Animated.timing(opacityAnim, { toValue: 1, duration: 160, useNativeDriver }),
    ]).start();

    const timer = setTimeout(() => onExpireRef.current(), durationMs);
    return () => clearTimeout(timer);
    // Animation handles are refs; the countdown restarts on a new message or visibility only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, message, durationMs]);

  if (!visible) return null;

  return (
    <Animated.View
      style={[
        styles.container,
        { bottom: bottomOffset, opacity: opacityAnim, transform: [{ translateY: slideAnim }] },
      ]}
      accessibilityLiveRegion="polite"
    >
      <GlassSurface material="regular" lens radius={26} style={styles.glass}>
        <Text style={styles.message} numberOfLines={1}>
          {message}
        </Text>
        <AppTouchable
          style={styles.action}
          onPress={onUndo}
          hitSlop={{ top: 4, bottom: 4, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={label}
        >
          <Text style={styles.actionText}>{label}</Text>
        </AppTouchable>
      </GlassSurface>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 1001,
    elevation: 12,
  },
  glass: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
    paddingLeft: 18,
    paddingRight: 6,
  },
  message: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    fontWeight: '500',
  },
  action: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '700',
  },
});
