import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Platform } from 'react-native';
import { AppTouchable } from './ui';
import { X } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { bestEffortHaptic } from '../utils/haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PRAchievement, formatPRDescription } from '../workout/pr';
import { WeightUnit } from '../utils/units';
import { colors, type } from '../theme';
import { springs } from '../theme/motion';
import { GlassSurface } from './glass/GlassSurface';
import { useAccessibilityPrefs } from './glass/useAccessibilityPrefs';

const useNativeDriver = Platform.OS !== 'web';

/** The record's colour as the toast's rim: lit along the top, a faint echo below. */
function rimFor(accent: string): string {
  return `inset 0 1px 0 0 ${accent}CC, inset 0 -1px 0 0 ${accent}44, 0 10px 30px 0 rgba(0, 0, 0, 0.5)`; // i18n-ignore: CSS box-shadow value, no text
}
import { PRMark, PR_RANK_COLORS } from './ui';
import { useI18n } from '../i18n';
import { formatWeight } from '../utils/units';
import { formatTrackedSet } from '../workout/tracking';
import type { TrackingType } from '../types';

export interface PRCelebrationEvent {
  exerciseName: string;
  /** Library id, so the toast can show the weight in that exercise's own unit. */
  exerciseId?: string;
  weightKg: number;
  reps: number;
  durationSeconds?: number;
  distanceM?: number;
  trackingType?: TrackingType;
  achievement: PRAchievement;
  secondaryCount?: number;
}

interface PRCelebrationToastProps {
  event: PRCelebrationEvent | null;
  unit: WeightUnit;
  onDismiss: () => void;
}

export const PRCelebrationToast: React.FC<PRCelebrationToastProps> = ({
  event,
  unit,
  onDismiss,
}) => {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useAccessibilityPrefs();
  const slideAnim = useRef(new Animated.Value(-80)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!event) return;

    if (Platform.OS !== 'web') {
      bestEffortHaptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
    }

    // Arrive on the pop spring; under Reduce Motion only fade in.
    if (reduceMotion) slideAnim.setValue(0);
    Animated.parallel([
      reduceMotion
        ? Animated.timing(slideAnim, { toValue: 0, duration: 0, useNativeDriver })
        : Animated.spring(slideAnim, { toValue: 0, ...springs.pop, useNativeDriver }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver,
      }),
    ]).start();

    // Auto dismiss after 3.5s
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      handleDismiss();
    }, 3500);

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
    // Animation handles are refs; restarting the toast only on a new event is intentional.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event]);

  const handleDismiss = () => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: reduceMotion ? 0 : -80,
        duration: 200,
        useNativeDriver,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver,
      }),
    ]).start(() => {
      onDismiss();
    });
  };

  if (!event) return null;

  const {
    achievement,
    exerciseName,
    weightKg,
    reps,
    durationSeconds,
    distanceM,
    trackingType,
    secondaryCount = 0,
  } = event;
  const accent = PR_RANK_COLORS[achievement.rank];
  const rankTitle =
    achievement.rank === 1
      ? achievement.isTie
        ? t('prToast.tied')
        : t('prToast.new')
      : achievement.rank === 2
        ? t('prToast.second')
        : t('prToast.third');
  const setText = trackingType
    ? formatTrackedSet({ weightKg, reps, durationSeconds, distanceM }, trackingType, unit, t)
    : weightKg > 0
      ? `${formatWeight(weightKg, unit)} × ${reps}`
      : t('common.repsCount', { count: reps });
  const desc = formatPRDescription(achievement, unit, t);

  return (
    <Animated.View
      style={[
        styles.container,
        {
          top: Math.max(Platform.OS === 'ios' ? 52 : 36, insets.top + 8),
          transform: [{ translateY: slideAnim }],
          opacity: opacityAnim,
        },
      ]}
    >
      <GlassSurface
        material="regular"
        lens
        radius={28}
        style={[styles.glass, { borderColor: accent, boxShadow: rimFor(accent) }]}
      >
        <AppTouchable
          style={styles.card}
          activeOpacity={0.9}
          onPress={handleDismiss}
          accessibilityRole="alert"
          accessibilityLabel={t('prToast.a11y', {
            title: rankTitle,
            exercise: exerciseName,
            set: setText,
            description: desc,
          })}
          accessibilityLiveRegion="assertive"
        >
          <PRMark rank={achievement.rank} size={40} />

          <View style={styles.content}>
            <View style={styles.headerRow}>
              <Text style={[styles.title, { color: accent }]}>{rankTitle}</Text>
              {secondaryCount > 0 && (
                <Text style={styles.moreText}>{t('prToast.more', { count: secondaryCount })}</Text>
              )}
            </View>
            <Text style={styles.exerciseName} numberOfLines={1}>
              {exerciseName} <Text style={styles.setText}>{setText}</Text>
            </Text>
            <Text style={styles.metrics} numberOfLines={1}>
              {desc}
            </Text>
          </View>

          <AppTouchable
            style={styles.closeBtn}
            onPress={handleDismiss}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={t('prToast.dismissA11y')}
          >
            <X size={16} color={colors.textMuted} />
          </AppTouchable>
        </AppTouchable>
      </GlassSurface>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 54 : 38,
    left: 12,
    right: 12,
    zIndex: 9999,
    elevation: 10,
  },
  glass: {
    borderWidth: 1,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 8,
  },
  content: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
  },
  moreText: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textMuted,
  },
  exerciseName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginTop: 2,
  },
  setText: {
    ...type.number,
    fontSize: 16,
    color: colors.textSoft,
  },
  metrics: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
});
