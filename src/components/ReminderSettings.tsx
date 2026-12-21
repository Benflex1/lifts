import React from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { colors } from '../theme';
import { useI18n } from '../i18n';
import { formatDate } from '../utils/dates';
import type { WeekStart } from '../workout/preferences';
import {
  orderedWeekdays,
  reminderTime,
  stepHour,
  stepMinute,
  toggleReminderDay,
  type ReminderSettings as ReminderSettingsValue,
} from '../workout/reminders';

interface ReminderSettingsProps {
  settings: ReminderSettingsValue;
  weekStart: WeekStart;
  /** The system refused notifications at the last sync: show a passive note. */
  notificationsDenied?: boolean;
  onChange: (settings: ReminderSettingsValue) => void;
}

/** A date that falls on the weekday (`getDay()` value), to name it in the app's language. */
function dateOnWeekday(day: number): Date {
  // 13 December 2026 is a Sunday.
  return new Date(2026, 11, 13 + day, 12);
}

/**
 * Workout reminder controls: a switch, the seven training days (ordered by the week start) and the
 * reminder time in hour and five-minute steps. Rendered by the settings sheet only on platforms
 * that can deliver reminders.
 */
export function ReminderSettings({
  settings,
  weekStart,
  notificationsDenied = false,
  onChange,
}: ReminderSettingsProps) {
  const { t, formatLocale } = useI18n();
  const time = formatDate(reminderTime(settings), 'time', formatLocale);

  const stepper = (
    label: string,
    earlierKey: 'reminders.hourEarlier' | 'reminders.minutesEarlier',
    laterKey: 'reminders.hourLater' | 'reminders.minutesLater',
    step: (current: ReminderSettingsValue, direction: 1 | -1) => ReminderSettingsValue,
  ) => (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperButtons}>
        <TouchableOpacity
          style={styles.stepButton}
          onPress={() => onChange(step(settings, -1))}
          accessibilityRole="button"
          accessibilityLabel={t(earlierKey)}
          // The live region below speaks the new time on Android only; iOS reads this value.
          accessibilityValue={{ text: time }}
        >
          <Minus size={18} color={colors.text} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.stepButton}
          onPress={() => onChange(step(settings, 1))}
          accessibilityRole="button"
          accessibilityLabel={t(laterKey)}
          accessibilityValue={{ text: time }}
        >
          <Plus size={18} color={colors.text} />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.title}>{t('reminders.settingsTitle')}</Text>
          <Text style={styles.subtitle}>{t('reminders.settingsSubtitle')}</Text>
        </View>
        <Switch
          value={settings.enabled}
          onValueChange={enabled => onChange({ ...settings, enabled })}
          trackColor={{ false: colors.control, true: colors.primary }}
          thumbColor={settings.enabled ? colors.text : colors.textSecondary}
          accessibilityLabel={t('reminders.settingsTitle')}
          accessibilityRole="switch"
          accessibilityState={{ checked: settings.enabled }}
        />
      </View>

      {settings.enabled && notificationsDenied && (
        <Text style={styles.deniedNote}>{t('reminders.deniedNote')}</Text>
      )}

      {settings.enabled && (
        <View>
          <Text style={styles.groupLabel}>{t('reminders.daysLabel')}</Text>
          <View style={styles.days}>
            {orderedWeekdays(weekStart).map(day => {
              const selected = settings.days.includes(day);
              const date = dateOnWeekday(day);
              return (
                <TouchableOpacity
                  key={day}
                  style={[styles.day, selected && styles.dayActive]}
                  onPress={() => onChange(toggleReminderDay(settings, day))}
                  accessibilityRole="button"
                  accessibilityLabel={formatDate(date, 'weekdayLong', formatLocale)}
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.dayText, selected && styles.dayTextActive]}>
                    {formatDate(date, 'weekdayNarrow', formatLocale)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.groupLabel}>{t('reminders.timeLabel')}</Text>
          <Text
            style={styles.time}
            accessibilityLabel={t('reminders.timeA11y', { time })}
            accessibilityRole="text"
            accessibilityLiveRegion="polite"
          >
            {time}
          </Text>
          <View style={styles.steppers}>
            {stepper(
              t('reminders.hourLabel'),
              'reminders.hourEarlier',
              'reminders.hourLater',
              stepHour,
            )}
            {stepper(
              t('reminders.minutesLabel'),
              'reminders.minutesEarlier',
              'reminders.minutesLater',
              stepMinute,
            )}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerText: {
    flex: 1,
    paddingRight: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 14,
    lineHeight: 18,
  },
  deniedNote: {
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 14,
    lineHeight: 18,
  },
  groupLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSoft,
    marginBottom: 8,
  },
  // Seven beads share the row at any width; each keeps the 44 px height.
  days: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 16,
  },
  day: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.control,
    backgroundColor: colors.border,
  },
  dayActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dayText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSoft,
  },
  dayTextActive: {
    color: colors.bg,
  },
  time: {
    fontSize: 28,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 8,
  },
  steppers: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  stepper: {
    flexShrink: 1,
  },
  stepperLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: 6,
  },
  stepperButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  stepButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.control,
    backgroundColor: colors.border,
  },
});
