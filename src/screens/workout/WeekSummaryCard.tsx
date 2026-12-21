import React from 'react';
import { Text, View } from 'react-native';
import { Check, Flame } from 'lucide-react-native';
import { WeekSnapshot } from '../../workout/week-summary';
import { WeightUnit, formatWeight } from '../../utils/units';
import { colors } from '../../theme';
import { styles } from '../workoutStyles';
import { formatWeekDuration } from './workoutScreenLogic';
import { useI18n } from '../../i18n';

export interface WeekSummaryCardProps {
  week: WeekSnapshot;
  unit: WeightUnit;
}

/**
 * ARCH-13: presentational week-in-review card for the workout screen. A row of
 * day beads (chalk when trained, ringed for today) over three condensed stats.
 */
export const WeekSummaryCard: React.FC<WeekSummaryCardProps> = ({ week, unit }) => {
  const { t, tn, formatLocale } = useI18n();
  return (
    <View style={styles.weekCard}>
      <View style={styles.weekHeader}>
        <Text style={styles.weekTitle}>{t('workout.week.title')}</Text>
        {week.streakWeeks > 1 && (
          <View style={styles.streakPill}>
            <Flame size={13} color={colors.warning} />
            <Text style={styles.streakText}>
              {t('workout.week.streak', { count: week.streakWeeks })}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.weekDays}>
        {week.days.map(day => (
          <View key={day.dateKey} style={styles.weekDay}>
            <View
              style={[
                styles.weekBead,
                day.isFuture && styles.weekBeadFuture,
                day.isToday && !day.trained && styles.weekBeadToday,
                day.trained && styles.weekBeadTrained,
              ]}
            >
              {day.trained && <Check size={15} color={colors.onPrimary} strokeWidth={3} />}
            </View>
            <Text style={[styles.weekDayLabel, day.isToday && styles.weekDayLabelToday]}>
              {day.label}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.weekStats}>
        <View style={styles.weekStat}>
          <Text style={styles.weekStatValue}>{week.workouts}</Text>
          <Text style={styles.weekStatLabel}>{tn('workout.week.workouts', week.workouts)}</Text>
        </View>
        <View style={styles.weekStat}>
          <Text style={styles.weekStatValue}>{formatWeight(week.volumeKg, unit)}</Text>
          <Text style={styles.weekStatLabel}>{t('workout.week.volume')}</Text>
        </View>
        <View style={styles.weekStat}>
          <Text style={styles.weekStatValue}>
            {formatWeekDuration(week.durationSeconds, t, formatLocale)}
          </Text>
          <Text style={styles.weekStatLabel}>{t('workout.week.trained')}</Text>
        </View>
      </View>
    </View>
  );
};
