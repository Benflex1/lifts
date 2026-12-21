import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ChevronUp } from 'lucide-react-native';
import { useRestTimer, useWorkout, useWorkoutClock } from '../context/WorkoutContext';
import { useSettings } from '../context/SettingsContext';
import { useI18n } from '../i18n';
import { formatWeight } from '../utils/units';
import { formatTimer } from '../utils/calculator';
import { colors, type } from '../theme';
import { workoutVolumeKg } from '../workout/tracking';
import { GlassPressable } from './glass/GlassPressable';
import { CAPSULE_HEIGHT } from './glass/lens';
import { swell } from '../theme/motion';
import { LiveDot } from './LiveDot';

/**
 * The minimised session: a capsule of glass floating just above the dock,
 * carrying the session's name, its running clock and any rest countdown.
 * Tapping it brings the logger back.
 */
export const ActiveWorkoutMiniBar: React.FC = () => {
  const { isWorkingOut, isMinimized, activeWorkout, maximizeWorkout } = useWorkout();
  const elapsedSeconds = useWorkoutClock();
  const restTimer = useRestTimer();
  const { unit } = useSettings();
  const { t } = useI18n();

  if (!isWorkingOut || !isMinimized || !activeWorkout) {
    return null;
  }

  const volume = workoutVolumeKg(activeWorkout.exercises);
  const resting = Boolean(restTimer?.isActive && restTimer.remainingSeconds > 0);

  return (
    <GlassPressable
      material="regular"
      lens
      radius={CAPSULE_HEIGHT / 2}
      swell={swell.large}
      style={styles.capsule}
      onPress={maximizeWorkout}
      accessibilityRole="button"
      accessibilityLabel={t('logger.miniBar.resumeA11y', { name: activeWorkout.name })}
      accessibilityHint={t('logger.miniBar.resumeHint')}
    >
      <LiveDot />
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {activeWorkout.name}
        </Text>
        {resting && restTimer ? (
          <Text style={[styles.meta, styles.rest]} numberOfLines={1}>
            {t('logger.miniBar.rest', { time: formatTimer(restTimer.remainingSeconds) })}
          </Text>
        ) : (
          <Text style={styles.meta} numberOfLines={1}>
            {t('logger.miniBar.lifted', { volume: formatWeight(volume, unit) })}
          </Text>
        )}
      </View>
      <Text style={styles.clock}>{formatTimer(elapsedSeconds)}</Text>
      <ChevronUp size={18} color={colors.textSecondary} />
    </GlassPressable>
  );
};

const styles = StyleSheet.create({
  capsule: {
    height: CAPSULE_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 20,
    paddingRight: 16,
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  meta: {
    marginTop: 1,
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  rest: {
    color: colors.live,
    fontWeight: '600',
  },
  clock: {
    ...type.number,
    fontSize: 22,
    color: colors.live,
  },
});
