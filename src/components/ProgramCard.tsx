import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Repeat, MoreHorizontal, Check, Feather } from 'lucide-react-native';
import { ProgramState, formatDaysAgo } from '../workout/programs';
import { colors, radii, slate, type } from '../theme';
import { GlassButton, IconButton } from './ui';
import { SolidPlay } from './glyphs';
import { useI18n } from '../i18n';

interface ProgramCardProps {
  state: ProgramState;
  onStart: () => void;
  onMenu: () => void;
}

/** "Push Day (Chest/Shoulders)" reads as "Push Day" under the progress bar. */
export function shortRoutineName(name: string): string {
  const short = name.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return short || name;
}

/** The "up next" hero for a routine rotation on the Workout tab. */
export function ProgramCard({ state, onStart, onMenu }: ProgramCardProps) {
  const { t } = useI18n();
  const { program, rotation, next, nextIndex, cycle, isDeload, lastWorkout, lastRoutine } = state;
  const exerciseCount = next.exercises.length;
  const setCount = next.exercises.reduce((sum, item) => sum + (item.targetSets || 0), 0);
  // Finished steps of the cycle show progress in Arc; a deload week runs in amber.
  const done = isDeload ? colors.warning : colors.live;
  const shortName = shortRoutineName(next.name);
  const detail =
    shortName !== next.name
      ? next.name
          .slice(shortName.length)
          .trim()
          .replace(/^\(|\)$/g, '')
      : '';

  return (
    <View style={[styles.card, isDeload && styles.cardDeload]}>
      <View style={styles.headerRow}>
        <View style={styles.eyebrowRow}>
          <Repeat size={13} color={isDeload ? colors.warning : colors.textSecondary} />
          <Text style={[styles.eyebrow, isDeload && { color: colors.warning }]} numberOfLines={1}>
            {t('routines.program.cycleEyebrow', { folder: program.folderName, cycle })}
          </Text>
          {isDeload && (
            <View style={styles.deloadPill}>
              <Feather size={11} color={colors.warning} />
              <Text style={styles.deloadPillText}>{t('workout.deloadWeek')}</Text>
            </View>
          )}
        </View>
        <IconButton
          icon={MoreHorizontal}
          tone="ghost"
          size={32}
          iconSize={18}
          onPress={onMenu}
          accessibilityLabel={t('routines.program.optionsA11y', { folder: program.folderName })}
        />
      </View>

      <Text style={styles.upNext}>{t('routines.program.upNext')}</Text>
      <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {shortName}
      </Text>
      {detail ? (
        <Text style={styles.detail} numberOfLines={1}>
          {detail}
        </Text>
      ) : null}
      <Text style={styles.meta}>
        {t(
          isDeload
            ? exerciseCount === 1
              ? 'routines.program.metaLighterOne'
              : 'routines.program.metaLighterOther'
            : exerciseCount === 1
              ? 'workout.routineMetaOne'
              : 'workout.routineMetaOther',
          { exercises: exerciseCount, sets: setCount },
        )}
      </Text>

      <View
        style={styles.track}
        accessible
        accessibilityLabel={t('routines.program.stepA11y', {
          n: nextIndex + 1,
          total: rotation.length,
        })}
      >
        {rotation.map((routine, index) => {
          const isDone = state.doneThisCycleIds.includes(routine.id) && index !== nextIndex;
          const isNext = index === nextIndex;
          return (
            <View key={routine.id} style={styles.step}>
              <View
                style={[
                  styles.segment,
                  isDone && { backgroundColor: done },
                  isNext && styles.segmentNext,
                  isNext && isDeload && { backgroundColor: colors.warning },
                ]}
              />
              <View style={styles.stepLabelRow}>
                {isDone && <Check size={10} color={colors.textMuted} strokeWidth={3} />}
                <Text style={[styles.stepLabel, isNext && styles.stepLabelNext]} numberOfLines={1}>
                  {shortRoutineName(routine.name)}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {lastWorkout && lastRoutine && (
        <Text style={styles.lastLine} numberOfLines={1}>
          {t('routines.program.last', {
            name: lastRoutine.name,
            when: formatDaysAgo(lastWorkout.startTime, new Date(), t),
          })}
        </Text>
      )}

      <GlassButton
        label={t('workout.startRoutineOf', { name: shortName })}
        icon={SolidPlay}
        tone="chalk"
        size="lg"
        onPress={onStart}
        accessibilityLabel={t('workout.startRoutineOf', { name: next.name })}
        style={styles.startButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...slate,
    borderRadius: radii.xxl,
    paddingTop: 16,
    paddingHorizontal: 20,
    paddingBottom: 20,
    marginBottom: 12,
  },
  cardDeload: {
    borderColor: colors.warningSoft,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginRight: -8,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    marginRight: 8,
  },
  eyebrow: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
    flexShrink: 1,
  },
  deloadPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.warningSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  deloadPillText: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: '600',
  },
  upNext: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '500',
  },
  title: {
    ...type.display,
    color: colors.text,
    marginTop: 2,
  },
  detail: {
    color: colors.textSoft,
    fontSize: 15,
    fontWeight: '500',
    marginTop: 2,
  },
  meta: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
    marginTop: 6,
  },
  track: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 20,
  },
  step: {
    flex: 1,
    minWidth: 0,
  },
  segment: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceHigh,
  },
  segmentNext: {
    backgroundColor: colors.primary,
  },
  stepLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 8,
  },
  stepLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
  },
  stepLabelNext: {
    color: colors.text,
    fontWeight: '600',
  },
  lastLine: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 14,
  },
  startButton: {
    marginTop: 18,
  },
});
