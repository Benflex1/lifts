import React, { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Play, Square } from 'lucide-react-native';
import { useI18n, type Translate } from '../i18n';
import { elapsedSeconds } from '../workout/set-stopwatch';
import { AppTouchable } from './ui';
import { SetType, WorkoutSet, type TrackingType } from '../types';
import { kgToDisplay, WeightUnit } from '../utils/units';
import { formatPreviousMetric } from '../workout/gym-display';
import {
  DEFAULT_TRACKING_TYPE,
  distanceUnitFor,
  formatSetDuration,
  metersToDisplay,
  previousTrackedValues,
  usesDistance,
  usesDuration,
  usesReps,
  usesWeight,
} from '../workout/tracking';
import { isSameSetPRResult, SetPRResult } from '../workout/pr';
import { colors } from '../theme';
import { styles } from '../screens/activeWorkoutStyles';
import { SwipeableSetRow } from './SwipeableSetRow';
import { WeightInput } from './WeightInput';
import { RepsInput } from './RepsInput';
import { DistanceInput, DurationInput } from './TrackedValueInput';
import { PRBadge } from './PRBadge';
import { SetBead } from './SetBead';
import type { SetInputHandle } from './setInputHandle';
import {
  nextSetField,
  nextSubmitAction,
  setTableLayout,
  type SetField,
} from '../screens/activeWorkout/activeWorkoutLogic';

function getSetBadgeStyle(type: SetType, t: Translate) {
  switch (type) {
    case 'warmup':
      return {
        bg: colors.warningSoft,
        border: 'transparent',
        text: colors.warning,
        label: t('history.setBadge.warmup'),
      };
    case 'drop':
      return {
        bg: colors.purpleSoft,
        border: 'transparent',
        text: colors.purpleLight,
        label: t('history.setBadge.drop'),
      };
    case 'failure':
      return {
        bg: colors.dangerSoft,
        border: 'transparent',
        text: colors.danger,
        label: t('history.setBadge.failure'),
      };
    default:
      return { bg: 'transparent', border: 'transparent', text: colors.textSoft, label: '' };
  }
}

/** Live elapsed time of a running stopwatch; the once-a-second refresh stays inside this leaf. */
function RunningStopwatchTime({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);
  const seconds = elapsedSeconds({ exerciseId: '', setId: '', startedAt }, now);
  return (
    <Text style={{ color: colors.live, fontWeight: '700' }}>{formatSetDuration(seconds)}</Text>
  );
}

export interface ActiveSetRowProps {
  set: WorkoutSet;
  exerciseId: string;
  exerciseName: string;
  targetReps?: string;
  unit: WeightUnit;
  trackingType: TrackingType;
  showRpeColumn: boolean;
  gymTrackingEnabled: boolean;
  setPR?: SetPRResult;
  onToggleSet: (exerciseId: string, setId: string) => void;
  onApplyPrevious: (exerciseId: string, set: WorkoutSet, targetReps?: string) => void;
  onUpdateSet: (exerciseId: string, setId: string, updates: Partial<WorkoutSet>) => void;
  onRemoveSet: (exerciseId: string, setId: string) => void;
  onOpenSetOptions: (exerciseId: string, exerciseName: string, set: WorkoutSet) => void;
  onInputFocus: (event: any, inputRef?: React.RefObject<any>) => void;
  /** Start time of this set's running stopwatch; undefined while it is not running. */
  stopwatchStartedAt?: number;
  onToggleStopwatch: (exerciseId: string, setId: string) => void;
}

export function areRowPropsEqual(prev: ActiveSetRowProps, next: ActiveSetRowProps): boolean {
  if (prev.set !== next.set) return false;
  if (prev.exerciseId !== next.exerciseId) return false;
  if (prev.exerciseName !== next.exerciseName) return false;
  if (prev.targetReps !== next.targetReps) return false;
  if (prev.unit !== next.unit) return false;
  if (prev.trackingType !== next.trackingType) return false;
  if (prev.showRpeColumn !== next.showRpeColumn) return false;
  if (prev.gymTrackingEnabled !== next.gymTrackingEnabled) return false;
  if (!isSameSetPRResult(prev.setPR, next.setPR)) return false;
  if (prev.onToggleSet !== next.onToggleSet) return false;
  if (prev.onApplyPrevious !== next.onApplyPrevious) return false;
  if (prev.onUpdateSet !== next.onUpdateSet) return false;
  if (prev.onRemoveSet !== next.onRemoveSet) return false;
  if (prev.onOpenSetOptions !== next.onOpenSetOptions) return false;
  if (prev.onInputFocus !== next.onInputFocus) return false;
  if (prev.stopwatchStartedAt !== next.stopwatchStartedAt) return false;
  if (prev.onToggleStopwatch !== next.onToggleStopwatch) return false;
  return true;
}

export const ActiveSetRow = React.memo(function ActiveSetRow({
  set,
  exerciseId,
  exerciseName,
  targetReps,
  unit,
  trackingType = DEFAULT_TRACKING_TYPE,
  showRpeColumn,
  gymTrackingEnabled,
  setPR,
  onToggleSet,
  onApplyPrevious,
  onUpdateSet,
  onRemoveSet,
  onOpenSetOptions,
  onInputFocus,
  stopwatchStartedAt,
  onToggleStopwatch,
}: ActiveSetRowProps) {
  const { t } = useI18n();
  const badge = getSetBadgeStyle(set.type, t);
  const layout = setTableLayout(trackingType, showRpeColumn);
  const previousMetric = formatPreviousMetric(
    {
      weightKg: set.previousWeightKg ?? 0,
      reps: set.previousReps ?? 0,
      sourceGymId: set.previousGymId,
      sourceGymName: gymTrackingEnabled ? set.previousGymName : undefined,
      durationSeconds: set.previousDurationSeconds,
      distanceM: set.previousDistanceM,
    },
    unit,
    trackingType,
    t,
  );
  const previousTracked = previousTrackedValues(set, trackingType);
  const timedInputWrap = [styles.inputWrapWeight, { width: layout.timedInputWidth }];
  const inputRefs = {
    weight: useRef<SetInputHandle>(null),
    reps: useRef<SetInputHandle>(null),
    distance: useRef<SetInputHandle>(null),
    duration: useRef<SetInputHandle>(null),
  };
  // Enter is a web keyboard habit; on native the Done key keeps only closing the keyboard.
  const submitFor = (field: SetField) => {
    if (Platform.OS !== 'web') return undefined;
    return () => {
      const action = nextSubmitAction(field, trackingType, set.isCompleted);
      if (action === 'complete') onToggleSet(exerciseId, set.id);
      else if (action === 'focus-next') {
        const next = nextSetField(field, trackingType);
        if (next) inputRefs[next].current?.focus();
      }
    };
  };

  return (
    <SwipeableSetRow
      key={set.id}
      isCompleted={set.isCompleted}
      onDelete={() => onRemoveSet(exerciseId, set.id)}
    >
      <View style={[styles.setRow, set.isCompleted && styles.setRowCompleted]}>
        {/* Set Number / Type Toggle Badge */}
        <AppTouchable
          style={[styles.setBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}
          onPress={() => onOpenSetOptions(exerciseId, exerciseName, set)}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
          accessibilityRole="button"
          accessibilityLabel={t('logger.row.optionsA11y', { n: set.setNumber })}
          accessibilityHint={t('logger.row.optionsHint')}
        >
          <Text style={[styles.setBadgeText, { color: badge.text }]}>
            {badge.label || set.setNumber}
          </Text>
        </AppTouchable>

        {/* Previous Performance Comparison / PR Medal */}
        <View style={styles.previousCell}>
          {set.isCompleted && setPR?.primary ? (
            <View style={styles.prBadgeWrap}>
              <PRBadge
                achievement={setPR!.primary!}
                compact
                showGym={gymTrackingEnabled}
                additionalCount={Math.max(0, (setPR?.achievements.length || 0) - 1)}
                onPress={() => onOpenSetOptions(exerciseId, exerciseName, set)}
              />
            </View>
          ) : set.previousWeightKg !== undefined || set.previousReps !== undefined ? (
            <AppTouchable
              style={styles.previousButton}
              onPress={() => onApplyPrevious(exerciseId, set, targetReps)}
              disabled={set.isCompleted}
              activeOpacity={0.6}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={t('logger.row.applyPreviousA11y', { stats: previousMetric })}
            >
              <Text style={[styles.previousText, !set.isCompleted && styles.previousTextClickable]}>
                {previousMetric}
              </Text>
            </AppTouchable>
          ) : (
            <Text style={styles.previousPlaceholder}>—</Text>
          )}
        </View>
        {/* Weight Input */}
        {usesWeight(trackingType) && (
          <View style={styles.inputWrapWeight}>
            <WeightInput
              unit={unit}
              ref={inputRefs.weight}
              onSubmit={submitFor('weight')}
              value={set.weightKg}
              isEdited={set.isWeightEdited}
              onCommit={(w, edited) =>
                onUpdateSet(exerciseId, set.id, {
                  weightKg: w,
                  isWeightEdited: edited !== undefined ? edited : true,
                })
              }
              placeholder={
                set.previousWeightKg !== undefined && set.previousWeightKg > 0
                  ? kgToDisplay(set.previousWeightKg, unit).toString()
                  : '-'
              }
              completed={set.isCompleted}
              style={[styles.cellInput, set.isCompleted && styles.inputCompleted]}
              onFocus={onInputFocus}
              accessibilityLabel={t('logger.row.weightA11y', { n: set.setNumber })}
            />
          </View>
        )}

        {/* Reps Input */}
        {usesReps(trackingType) && (
          <View style={styles.inputWrapReps}>
            <RepsInput
              ref={inputRefs.reps}
              onSubmit={submitFor('reps')}
              value={set.reps}
              onCommit={r => onUpdateSet(exerciseId, set.id, { reps: r })}
              placeholder={targetReps || (set.previousReps ? set.previousReps.toString() : '10')}
              completed={set.isCompleted}
              style={[styles.cellInput, set.isCompleted && styles.inputCompleted]}
              onFocus={onInputFocus}
              accessibilityLabel={t('logger.row.repsA11y', { n: set.setNumber })}
            />
            {/* Compact RPE badge if defined and inline column is hidden */}
            {!showRpeColumn && set.rpe != null && (
              <AppTouchable
                style={styles.compactRpeBadge}
                onPress={() => onOpenSetOptions(exerciseId, exerciseName, set)}
                accessibilityRole="button"
                accessibilityLabel={t('logger.row.rpeA11y', { n: set.setNumber, rpe: set.rpe })}
              >
                <Text style={styles.compactRpeText}>@{set.rpe}</Text>
              </AppTouchable>
            )}
          </View>
        )}

        {usesDistance(trackingType) && (
          <View style={timedInputWrap}>
            <DistanceInput
              unit={unit}
              ref={inputRefs.distance}
              onSubmit={submitFor('distance')}
              value={set.distanceM}
              onCommit={distanceM => onUpdateSet(exerciseId, set.id, { distanceM })}
              placeholder={
                previousTracked.distanceM
                  ? metersToDisplay(previousTracked.distanceM, distanceUnitFor(unit)).toString()
                  : '-'
              }
              style={[styles.cellInput, set.isCompleted && styles.inputCompleted]}
              onFocus={onInputFocus}
              accessibilityLabel={t('logger.row.distanceA11y', { n: set.setNumber })}
            />
          </View>
        )}

        {usesDuration(trackingType) && (
          <View style={timedInputWrap}>
            <DurationInput
              ref={inputRefs.duration}
              onSubmit={submitFor('duration')}
              value={set.durationSeconds}
              onCommit={durationSeconds => onUpdateSet(exerciseId, set.id, { durationSeconds })}
              placeholder={
                previousTracked.durationSeconds
                  ? formatSetDuration(previousTracked.durationSeconds)
                  : '0:00'
              }
              style={[styles.cellInput, set.isCompleted && styles.inputCompleted]}
              onFocus={onInputFocus}
              accessibilityLabel={t('logger.row.timeA11y', { n: set.setNumber })}
            />
          </View>
        )}

        {/* Completed timed rows keep the stopwatch's place so the columns stay aligned. */}
        {layout.stopwatchSlot && set.isCompleted && <View style={styles.stopwatchSlot} />}
        {layout.stopwatchSlot && !set.isCompleted && (
          <AppTouchable
            style={styles.stopwatchSlot}
            onPress={() => onToggleStopwatch(exerciseId, set.id)}
            accessibilityRole="button"
            accessibilityLabel={t(
              stopwatchStartedAt !== undefined ? 'stopwatch.stop' : 'stopwatch.start',
              { n: set.setNumber },
            )}
          >
            {stopwatchStartedAt !== undefined ? (
              <>
                <Square size={16} color={colors.live} />
                <RunningStopwatchTime startedAt={stopwatchStartedAt} />
              </>
            ) : (
              <Play size={16} color={colors.textSoft} />
            )}
          </AppTouchable>
        )}

        {/* Optional Inline RPE Column */}
        {layout.rpeColumn && (
          <AppTouchable
            style={styles.rpeColCell}
            onPress={() => onOpenSetOptions(exerciseId, exerciseName, set)}
            hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={
              set.rpe != null
                ? t('logger.row.rpeA11y', { n: set.setNumber, rpe: set.rpe })
                : t('logger.row.rpeUnsetA11y', { n: set.setNumber })
            }
          >
            <Text style={styles.rpeColCellText}>{set.rpe != null ? set.rpe.toString() : '–'}</Text>
          </AppTouchable>
        )}

        {/* Completion bead */}
        <SetBead
          checked={set.isCompleted}
          onPress={() => onToggleSet(exerciseId, set.id)}
          accessibilityLabel={t('logger.row.completeA11y', { n: set.setNumber })}
        />
      </View>
    </SwipeableSetRow>
  );
}, areRowPropsEqual);
