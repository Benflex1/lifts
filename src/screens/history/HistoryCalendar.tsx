import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { colors, radii, type } from '../../theme';
import { useI18n } from '../../i18n';
import { AppTouchable } from '../../components/ui';
import { CalendarDay, WEEKDAY_SHORT_KEYS, formatDayLabel, formatMonthTitle } from './calendarLogic';

export interface HistoryCalendarProps {
  year: number;
  monthIndex: number;
  grid: CalendarDay[][];
  /** `getDay()` values, first column first. */
  weekdays: number[];
  selectedDateKey: string | null;
  onSelectDay: (dateKey: string) => void;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
}

/** Presentational month grid: training days carry an Arc bead and a count above one. */
export const HistoryCalendar: React.FC<HistoryCalendarProps> = ({
  year,
  monthIndex,
  grid,
  weekdays,
  selectedDateKey,
  onSelectDay,
  onPreviousMonth,
  onNextMonth,
}) => {
  const { t } = useI18n();

  return (
    <View style={styles.container}>
      <View style={styles.monthRow}>
        <AppTouchable
          onPress={onPreviousMonth}
          style={styles.navButton}
          accessibilityLabel={t('calendar.prevMonthA11y')}
        >
          <ChevronLeft size={20} color={colors.text} />
        </AppTouchable>
        <Text style={styles.monthTitle} accessibilityRole="header">
          {formatMonthTitle(year, monthIndex, t)}
        </Text>
        <AppTouchable
          onPress={onNextMonth}
          style={styles.navButton}
          accessibilityLabel={t('calendar.nextMonthA11y')}
        >
          <ChevronRight size={20} color={colors.text} />
        </AppTouchable>
      </View>

      <View style={styles.weekRow}>
        {weekdays.map(weekday => (
          <Text key={weekday} style={styles.weekdayLabel} importantForAccessibility="no">
            {t(WEEKDAY_SHORT_KEYS[weekday])}
          </Text>
        ))}
      </View>

      {grid.map(week => (
        <View key={week[0].dateKey} style={styles.weekRow}>
          {week.map(day => {
            const count = day.workoutIds.length;
            const selected = day.dateKey === selectedDateKey;
            const date = formatDayLabel(day.dateKey, t);
            const label =
              count === 0
                ? t('calendar.dayA11yNone', { date })
                : count === 1
                  ? t('calendar.dayA11yOne', { date })
                  : t('calendar.dayA11yMany', { date, count });
            return (
              <AppTouchable
                key={day.dateKey}
                onPress={() => onSelectDay(day.dateKey)}
                style={[
                  styles.cell,
                  day.isToday && styles.cellToday,
                  selected && styles.cellSelected,
                ]}
                accessibilityLabel={label}
                accessibilityState={{ selected }}
              >
                <Text
                  style={[
                    styles.dayNumber,
                    !day.inMonth && styles.dayOutside,
                    selected && styles.dayNumberSelected,
                  ]}
                >
                  {day.day}
                </Text>
                <View style={styles.beadRow}>
                  {count > 0 && <View style={styles.bead} />}
                  {count > 1 && <Text style={styles.count}>{count}</Text>}
                </View>
              </AppTouchable>
            );
          })}
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingBottom: 12 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthTitle: { ...type.headline },
  navButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  weekRow: { flexDirection: 'row' },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    paddingVertical: 4,
    ...type.subhead,
    color: colors.textMuted,
  },
  cell: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  cellToday: { borderColor: colors.borderStrong },
  cellSelected: { backgroundColor: colors.control, borderColor: colors.live },
  dayNumber: { ...type.body },
  dayOutside: { color: colors.textFaint },
  dayNumberSelected: { fontWeight: '700' },
  beadRow: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 10 },
  bead: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.live },
  count: { fontSize: 10, lineHeight: 10, color: colors.textSecondary },
});
