import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AppTouchable } from './ui';
import { Timer, X } from 'lucide-react-native';
import { useRestTimer, useWorkout } from '../context/WorkoutContext';
import { formatTimer } from '../utils/calculator';
import { colors, type } from '../theme';
import { useI18n } from '../i18n';
import { GlassSurface } from './glass/GlassSurface';
import { RestRing } from './RestRing';
import {
  isRestWarning,
  REST_OVERLAY_PADDING_VERTICAL,
  REST_RING_SIZE,
  restRingFraction,
} from './restRing';

export interface RestTimerOverlayProps {
  nextUpText?: string | null;
  bottomOffset?: number;
}

/**
 * Rest between sets: a capsule of glass floating over the logger, with an Arc
 * ring that drains as the rest runs out and a large countdown. The last three
 * seconds turn it amber as a get-ready cue.
 */
export const RestTimerOverlay: React.FC<RestTimerOverlayProps> = ({ nextUpText, bottomOffset }) => {
  const { t } = useI18n();
  const { adjustRestTimer, stopRestTimer } = useWorkout();
  const restTimer = useRestTimer();

  if (!restTimer.isActive || restTimer.remainingSeconds <= 0) {
    return null;
  }

  const isWarning = isRestWarning(restTimer.remainingSeconds);
  const accent = isWarning ? colors.warning : colors.live;
  const countdown = formatTimer(restTimer.remainingSeconds);

  return (
    <GlassSurface
      material="regular"
      lens
      radius={32}
      style={[
        styles.capsule,
        isWarning && styles.capsuleWarning,
        bottomOffset !== undefined && { bottom: bottomOffset },
      ]}
    >
      <View style={styles.contentRow}>
        <RestRing
          size={REST_RING_SIZE}
          fraction={restRingFraction(restTimer.remainingSeconds, restTimer.totalSeconds)}
          color={accent}
        >
          <Timer size={18} color={accent} />
        </RestRing>

        <View style={styles.readout}>
          <Text
            style={[styles.countdown, { color: accent }]}
            accessibilityRole="timer"
            accessibilityLabel={t('rest.remaining')}
            accessibilityValue={{ text: countdown }}
            accessibilityLiveRegion="polite"
          >
            {countdown}
          </Text>
          <Text style={[styles.title, isWarning && { color: colors.warning }]} numberOfLines={1}>
            {isWarning
              ? t('rest.getReady', { seconds: restTimer.remainingSeconds })
              : t('rest.title')}
          </Text>
        </View>

        <View style={styles.controlsRow}>
          <AppTouchable
            style={styles.adjust}
            onPress={() => adjustRestTimer(-30)}
            hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={t('rest.decrease')}
          >
            <Text style={styles.adjustText}>−30</Text>
          </AppTouchable>
          <AppTouchable
            style={styles.adjust}
            onPress={() => adjustRestTimer(30)}
            hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={t('rest.increase')}
          >
            <Text style={styles.adjustText}>+30</Text>
          </AppTouchable>
          <AppTouchable
            style={styles.skip}
            onPress={stopRestTimer}
            hitSlop={{ top: 10, bottom: 10, left: 4, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={t('rest.skip')}
          >
            <X size={18} color={colors.onPrimary} strokeWidth={2.6} />
          </AppTouchable>
        </View>
      </View>

      {nextUpText ? (
        <View style={styles.nextUp}>
          <Text style={styles.nextUpLabel}>{t('rest.next')}</Text>
          <Text style={styles.nextUpText} numberOfLines={1}>
            {nextUpText}
          </Text>
        </View>
      ) : null}
    </GlassSurface>
  );
};

const styles = StyleSheet.create({
  capsule: {
    position: 'absolute',
    bottom: 75,
    left: 12,
    right: 12,
    zIndex: 999,
    paddingVertical: REST_OVERLAY_PADDING_VERTICAL,
    paddingLeft: 12,
    paddingRight: 10,
  },
  capsuleWarning: {
    borderColor: colors.warning,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  readout: {
    flex: 1,
    minWidth: 0,
  },
  countdown: {
    ...type.number,
    fontSize: 34,
    lineHeight: 38,
  },
  title: {
    color: colors.textSecondary,
    fontSize: 12,
    // 38 + 14 keeps the readout at the ring's 52 pt, so restOverlayHeight() stays true.
    lineHeight: 14,
    fontWeight: '500',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  adjust: {
    height: 44,
    minWidth: 52,
    paddingHorizontal: 10,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adjustText: {
    ...type.number,
    fontSize: 17,
    color: colors.text,
  },
  skip: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextUp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 10,
    paddingHorizontal: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
  },
  nextUpLabel: {
    color: colors.purpleLight,
    fontSize: 12,
    fontWeight: '600',
  },
  nextUpText: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
});
