import React from 'react';
import { Text, View } from 'react-native';
import { AppTouchable } from './ui';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  Feather,
  FileText,
  MoreHorizontal,
  Pin,
  Plus,
  Timer,
  TrendingUp,
} from 'lucide-react-native';
import { ActiveExercise, Exercise, SetType, WorkoutSet } from '../types';
import { WeightUnit, formatWeight } from '../utils/units';
import { colors } from '../theme';
import { formatDuration } from '../utils/calculator';
import { getExerciseRowViewModel } from '../utils/exercise-ui';
import { ExerciseSupersetMeta } from '../workout/supersets';
import { isSameSetPRResult, WorkoutPRSummary } from '../workout/pr';
import { isOverloadFillTarget, OverloadSuggestion, suggestNextTarget } from '../workout/overload';
import {
  distanceUnitFor,
  getTrackingType,
  usesDistance,
  usesDuration,
  usesReps,
  usesWeight,
} from '../workout/tracking';
import { useI18n } from '../i18n';
import { equipmentLabel, muscleLabel } from '../workout/exercise-options';
import type { SetStopwatch } from '../workout/set-stopwatch';
import { setTableLayout } from '../screens/activeWorkout/activeWorkoutLogic';
import { styles } from '../screens/activeWorkoutStyles';
import { ActiveSetRow } from './ActiveSetRow';
import { ExerciseNoteInput } from './ExerciseNoteInput';
import { ExerciseVisual } from './MemoizedExerciseVisual';

export interface ActiveExerciseCardProps {
  exercise: ActiveExercise;
  supersetMeta?: ExerciseSupersetMeta;
  isExpanded: boolean;
  isNoteEditing: boolean;
  unit: WeightUnit;
  showRpeColumn: boolean;
  gymTrackingEnabled: boolean;
  prSummary: WorkoutPRSummary | null;
  overloadEnabled: boolean;
  isDeload: boolean;
  /** Pinned note for this exercise, shown above the session note. */
  stickyNote?: string;
  onApplyOverload: (exercise: ActiveExercise, suggestion: OverloadSuggestion) => void;
  onExplainOverload: (label: string, suggestion: OverloadSuggestion) => void;
  onToggleExpanded: (exerciseId: string) => void;
  onCommitNotes: (exerciseId: string, notes: string) => void;
  onOpenDetail: (exercise: Exercise | null) => void;
  onOpenMenu: (exercise: ActiveExercise) => void;
  onOpenRestWheel: (exercise: ActiveExercise) => void;
  onStartEditingNote: (exerciseId: string) => void;
  onUpdateSet: (exerciseId: string, setId: string, updates: Partial<WorkoutSet>) => void;
  onRemoveSet: (exerciseId: string, setId: string) => void;
  onAddSet: (exerciseId: string, type?: SetType) => void;
  onToggleSet: (exerciseId: string, setId: string) => void;
  onApplyPrevious: (exerciseId: string, set: WorkoutSet, targetReps?: string) => void;
  onOpenSetOptions: (exerciseId: string, exerciseName: string, set: WorkoutSet) => void;
  onInputFocus: (event: any, inputRef?: React.RefObject<any>) => void;
  /** The running stopwatch when it belongs to this exercise, otherwise null. */
  stopwatch?: SetStopwatch | null;
  onToggleStopwatch: (exerciseId: string, setId: string) => void;
}

function sameCardSetPRs(
  prev: WorkoutPRSummary | null,
  next: WorkoutPRSummary | null,
  sets: WorkoutSet[],
): boolean {
  if (prev === next) return true;
  if (!prev || !next) return false;
  for (const set of sets) {
    if (!isSameSetPRResult(prev.setPRs.get(set.id), next.setPRs.get(set.id))) return false;
  }
  return true;
}

function sameStopwatch(a?: SetStopwatch | null, b?: SetStopwatch | null): boolean {
  if (!a || !b) return !a && !b;
  return a.exerciseId === b.exerciseId && a.setId === b.setId && a.startedAt === b.startedAt;
}

function sameSupersetMeta(a?: ExerciseSupersetMeta, b?: ExerciseSupersetMeta): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.groupId === b.groupId &&
    a.label === b.label &&
    a.type === b.type &&
    a.color === b.color &&
    a.isFirst === b.isFirst &&
    a.isLast === b.isLast &&
    a.positionInGroup === b.positionInGroup &&
    a.totalInGroup === b.totalInGroup
  );
}

/**
 * Custom comparison that keeps the heavy card subtree out of renders it does
 * not care about: a set toggle only replaces the owning exercise object, so
 * every other card skips re-rendering unless its own PR badges changed.
 */
export function areCardPropsEqual(
  prev: ActiveExerciseCardProps,
  next: ActiveExerciseCardProps,
): boolean {
  if (prev.exercise !== next.exercise) return false;
  if (prev.isExpanded !== next.isExpanded) return false;
  if (prev.isNoteEditing !== next.isNoteEditing) return false;
  if (prev.unit !== next.unit) return false;
  if (prev.showRpeColumn !== next.showRpeColumn) return false;
  if (prev.gymTrackingEnabled !== next.gymTrackingEnabled) return false;
  if (prev.overloadEnabled !== next.overloadEnabled) return false;
  if (prev.isDeload !== next.isDeload) return false;
  if (prev.stickyNote !== next.stickyNote) return false;
  if (prev.onApplyOverload !== next.onApplyOverload) return false;
  if (prev.onExplainOverload !== next.onExplainOverload) return false;
  if (!sameSupersetMeta(prev.supersetMeta, next.supersetMeta)) return false;
  if (!sameCardSetPRs(prev.prSummary, next.prSummary, next.exercise.sets)) return false;
  if (prev.onToggleExpanded !== next.onToggleExpanded) return false;
  if (prev.onCommitNotes !== next.onCommitNotes) return false;
  if (prev.onOpenDetail !== next.onOpenDetail) return false;
  if (prev.onOpenMenu !== next.onOpenMenu) return false;
  if (prev.onOpenRestWheel !== next.onOpenRestWheel) return false;
  if (prev.onStartEditingNote !== next.onStartEditingNote) return false;
  if (prev.onUpdateSet !== next.onUpdateSet) return false;
  if (prev.onRemoveSet !== next.onRemoveSet) return false;
  if (prev.onAddSet !== next.onAddSet) return false;
  if (prev.onToggleSet !== next.onToggleSet) return false;
  if (prev.onApplyPrevious !== next.onApplyPrevious) return false;
  if (prev.onOpenSetOptions !== next.onOpenSetOptions) return false;
  if (prev.onInputFocus !== next.onInputFocus) return false;
  if (!sameStopwatch(prev.stopwatch, next.stopwatch)) return false;
  if (prev.onToggleStopwatch !== next.onToggleStopwatch) return false;
  return true;
}

export const ActiveExerciseCard = React.memo(function ActiveExerciseCard({
  exercise,
  supersetMeta,
  isExpanded,
  isNoteEditing,
  unit,
  showRpeColumn,
  gymTrackingEnabled,
  prSummary,
  overloadEnabled,
  isDeload,
  stickyNote,
  onApplyOverload,
  onExplainOverload,
  onToggleExpanded,
  onCommitNotes,
  onOpenDetail,
  onOpenMenu,
  onOpenRestWheel,
  onStartEditingNote,
  onUpdateSet,
  onRemoveSet,
  onAddSet,
  onToggleSet,
  onApplyPrevious,
  onOpenSetOptions,
  onInputFocus,
  stopwatch,
  onToggleStopwatch,
}: ActiveExerciseCardProps) {
  const { t } = useI18n();
  const completedCount = exercise.sets.filter(s => s.isCompleted).length;
  const totalCount = exercise.sets.length;
  const isAllCompleted = totalCount > 0 && completedCount === totalCount;
  const rowViewModel = exercise.exercise ? getExerciseRowViewModel(exercise.exercise, t) : null;
  const showNoteInput = isNoteEditing || Boolean(exercise.notes && exercise.notes.length > 0);

  const trackingType = getTrackingType(exercise);
  const showWeightInput = usesWeight(trackingType);
  const tableLayout = setTableLayout(trackingType, showRpeColumn);
  const showRepsInput = usesReps(trackingType);
  const weightHeader =
    trackingType === 'weighted_bodyweight'
      ? `+${unit}`
      : trackingType === 'assisted_bodyweight'
        ? `−${unit}`
        : unit;
  const overload =
    (overloadEnabled || isDeload) && exercise.sets.some(isOverloadFillTarget)
      ? suggestNextTarget(
          {
            sets: exercise.sets,
            targetReps: exercise.targetReps,
            trackingType,
            equipment: exercise.exercise?.equipment,
            unit,
            deload: isDeload,
          },
          t,
        )
      : null;
  const isDeloadTarget = overload?.kind === 'deload';
  const overloadLabel = overload
    ? `${trackingType === 'weighted_bodyweight' ? '+' : ''}${formatWeight(overload.weightKg, unit)} × ${overload.reps}`
    : '';

  const cardElement = !isExpanded ? (
    // Collapsed Accordion Row - Lyfta Screenshot 1
    <AppTouchable
      key={exercise.id}
      style={[
        styles.collapsedCard,
        supersetMeta && { borderLeftColor: supersetMeta.color, borderLeftWidth: 3.5 },
      ]}
      onPress={() => onToggleExpanded(exercise.id)}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={t('logger.card.collapsedA11y', {
        name: exercise.exercise?.name || t('logger.exerciseFallback'),
        done: completedCount,
        total: totalCount,
      })}
      accessibilityHint={t('logger.card.expandHint')}
    >
      <AppTouchable
        style={styles.exerciseAvatar}
        onPress={e => {
          e.stopPropagation();
          onOpenDetail(exercise.exercise || null);
        }}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel={t('logger.card.viewDetailsA11y', {
          name: exercise.exercise?.name || t('logger.exerciseLower'),
        })}
      >
        {exercise.exercise ? (
          <ExerciseVisual
            exercise={exercise.exercise}
            size="compact"
            accessibilityLabel={
              rowViewModel?.visualAccessibilityLabel || t('exercises.illustrationAltUnnamed')
            }
          />
        ) : (
          <Dumbbell size={20} color={colors.primary} />
        )}
      </AppTouchable>

      <View style={styles.collapsedContent}>
        <Text style={styles.collapsedTitle} numberOfLines={1}>
          {exercise.exercise?.name || t('logger.exerciseFallback')}
        </Text>
        <View style={styles.collapsedMetaRow}>
          {supersetMeta && (
            <View
              style={[styles.ssPositionBadge, { borderColor: supersetMeta.color, marginRight: 6 }]}
            >
              <Text style={[styles.ssPositionText, { color: supersetMeta.color }]}>
                {supersetMeta.positionInGroup}/{supersetMeta.totalInGroup}
              </Text>
            </View>
          )}
          <Text style={[styles.collapsedSubtitle, isAllCompleted && styles.completedSubtitleText]}>
            {t('logger.card.progress', { done: completedCount, total: totalCount })}
          </Text>
          {isAllCompleted && (
            <CheckCircle2 size={13} color={colors.success} style={{ marginLeft: 4 }} />
          )}
        </View>
      </View>

      <View style={styles.collapsedActions}>
        <AppTouchable
          style={styles.iconBtn}
          onPress={e => {
            e.stopPropagation();
            onOpenMenu(exercise);
          }}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
          accessibilityLabel={t('logger.card.menuA11y')}
          accessibilityRole="button"
        >
          <MoreHorizontal size={18} color={colors.textSecondary} />
        </AppTouchable>
        <ChevronDown size={18} color={colors.textMuted} />
      </View>
    </AppTouchable>
  ) : (
    // Expanded Full Exercise Card
    <View
      key={exercise.id}
      style={[
        styles.exerciseCard,
        supersetMeta && { borderLeftColor: supersetMeta.color, borderLeftWidth: 3.5 },
      ]}
    >
      {/* Exercise Header */}
      <View style={styles.cardHeader}>
        <AppTouchable
          style={styles.exerciseAvatar}
          onPress={() => onOpenDetail(exercise.exercise || null)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={t('logger.card.viewDetailsA11y', {
            name: exercise.exercise?.name || t('logger.exerciseLower'),
          })}
        >
          {exercise.exercise ? (
            <ExerciseVisual
              exercise={exercise.exercise}
              size="compact"
              accessibilityLabel={
                rowViewModel?.visualAccessibilityLabel || t('exercises.illustrationAltUnnamed')
              }
            />
          ) : (
            <Dumbbell size={20} color={colors.primary} />
          )}
        </AppTouchable>

        <AppTouchable
          style={styles.exerciseTitleGroup}
          onPress={() => onOpenDetail(exercise.exercise || null)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={t('logger.card.viewDetailsA11y', {
            name: exercise.exercise?.name || t('logger.exerciseLower'),
          })}
        >
          <Text style={styles.exerciseName}>
            {exercise.exercise?.name || t('logger.exerciseFallback')}
          </Text>
          <View style={styles.badgeRow}>
            <Text style={styles.muscleBadge} numberOfLines={1}>
              {[
                (Array.isArray(exercise.exercise?.primaryMuscles)
                  ? exercise.exercise.primaryMuscles
                  : []
                )
                  .map(muscle => muscleLabel(muscle, t))
                  .join(', '),
                exercise.exercise?.equipment && equipmentLabel(exercise.exercise.equipment, t),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {exercise.targetReps && showRepsInput ? (
              <Text style={styles.targetBadge}>
                {t('common.repsCount', { count: exercise.targetReps })}
              </Text>
            ) : null}
            {supersetMeta && (
              <View style={[styles.ssPositionBadge, { borderColor: supersetMeta.color }]}>
                <Text style={[styles.ssPositionText, { color: supersetMeta.color }]}>
                  {supersetMeta.positionInGroup}/{supersetMeta.totalInGroup}
                </Text>
              </View>
            )}
          </View>
        </AppTouchable>

        <View style={styles.headerActions}>
          <AppTouchable
            style={styles.iconBtn}
            onPress={() => onOpenMenu(exercise)}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={t('logger.card.optionsA11y', {
              name: exercise.exercise?.name || t('logger.exerciseFallback'),
            })}
          >
            <MoreHorizontal size={18} color={colors.textSecondary} />
          </AppTouchable>
          <AppTouchable
            style={styles.iconBtn}
            onPress={() => onToggleExpanded(exercise.id)}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={t('logger.card.collapseA11y', {
              name: exercise.exercise?.name || t('logger.exerciseLower'),
            })}
          >
            <ChevronUp size={18} color={colors.textSecondary} />
          </AppTouchable>
        </View>
      </View>

      {/* Rest timer + note pills */}
      <View style={styles.exerciseMetaRow}>
        <AppTouchable
          style={styles.restTimerRow}
          onPress={() => onOpenRestWheel(exercise)}
          accessibilityRole="button"
          accessibilityLabel={t('logger.exerciseMenu.restA11y')}
        >
          <Timer size={13} color={colors.textSecondary} />
          <Text style={styles.restTimerRowText}>
            {t('logger.card.rest', {
              value: exercise.restTimerSeconds
                ? formatDuration(exercise.restTimerSeconds, t)
                : t('settings.off'),
            })}
          </Text>
        </AppTouchable>
        {overload && (
          <AppTouchable
            style={[styles.overloadPill, isDeloadTarget && styles.deloadPill]}
            onPress={() => onApplyOverload(exercise, overload)}
            onLongPress={() => onExplainOverload(overloadLabel, overload)}
            accessibilityRole="button"
            accessibilityLabel={t('logger.card.nextTargetA11y', { target: overloadLabel })}
            accessibilityHint={t('logger.card.nextTargetHint', { reason: overload.reason })}
          >
            {isDeloadTarget ? (
              <Feather size={13} color={colors.warning} />
            ) : (
              <TrendingUp size={13} color={colors.successLight} />
            )}
            <Text style={[styles.overloadPillText, isDeloadTarget && styles.deloadPillText]}>
              {overloadLabel}
            </Text>
          </AppTouchable>
        )}
        {!showNoteInput && (
          <AppTouchable
            style={styles.addNotePrompt}
            onPress={() => onStartEditingNote(exercise.id)}
            accessibilityRole="button"
            accessibilityLabel={t('logger.card.addNoteA11y')}
          >
            <FileText size={13} color={colors.textSecondary} />
            <Text style={styles.addNotePromptText}>{t('logger.card.note')}</Text>
          </AppTouchable>
        )}
      </View>

      {stickyNote ? (
        <View
          style={styles.exerciseNoteRow}
          accessible
          accessibilityLabel={t('pinned.rowA11y', { note: stickyNote })}
        >
          <Pin size={13} color={colors.primary} />
          <Text style={styles.exerciseNoteInput}>{stickyNote}</Text>
        </View>
      ) : null}

      {showNoteInput && (
        <View style={styles.exerciseNoteRow}>
          <FileText size={13} color={colors.textSecondary} />
          <ExerciseNoteInput
            exerciseId={exercise.id}
            notes={exercise.notes}
            onCommit={onCommitNotes}
            style={styles.exerciseNoteInput}
            placeholder={t('logger.card.notePlaceholder')}
            placeholderTextColor={colors.textMuted}
            onFocus={onInputFocus}
            autoFocus={isNoteEditing && (!exercise.notes || exercise.notes.length === 0)}
            accessibilityLabel={t('logger.card.noteFor', {
              name: exercise.exercise?.name || t('logger.exerciseLower'),
            })}
          />
        </View>
      )}

      {/* Table Column Labels */}
      <View style={styles.tableHeader}>
        <Text numberOfLines={1} style={[styles.colHeader, { width: 38, textAlign: 'center' }]}>
          {t('logger.card.colSet')}
        </Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={[styles.colHeader, { flex: 1, paddingLeft: 8 }]}
        >
          {t('logger.card.colPrevious')}
        </Text>
        {showWeightInput && (
          <Text numberOfLines={1} style={[styles.colHeader, { width: 76, textAlign: 'center' }]}>
            {weightHeader}
          </Text>
        )}
        {showRepsInput && (
          <Text numberOfLines={1} style={[styles.colHeader, { width: 66, textAlign: 'center' }]}>
            {t('logger.card.colReps')}
          </Text>
        )}
        {usesDistance(trackingType) && (
          <Text
            numberOfLines={1}
            style={[styles.colHeader, { width: tableLayout.timedInputWidth, textAlign: 'center' }]}
          >
            {distanceUnitFor(unit)}
          </Text>
        )}
        {usesDuration(trackingType) && (
          <Text
            numberOfLines={1}
            style={[styles.colHeader, { width: tableLayout.timedInputWidth, textAlign: 'center' }]}
          >
            {t('logger.card.colTime')}
          </Text>
        )}
        {tableLayout.stopwatchSlot && <View style={styles.stopwatchHeaderSpacer} />}
        {tableLayout.rpeColumn && (
          <Text numberOfLines={1} style={[styles.colHeader, { width: 44, textAlign: 'center' }]}>
            {t('logger.card.colRpe')}
          </Text>
        )}
        <View style={{ width: 48 }} />
      </View>

      {/* Set Rows */}
      {exercise.sets.map(set => (
        <ActiveSetRow
          key={set.id}
          set={set}
          exerciseId={exercise.id}
          exerciseName={exercise.exercise?.name || t('logger.exerciseFallback')}
          targetReps={exercise.targetReps}
          trackingType={trackingType}
          unit={unit}
          showRpeColumn={showRpeColumn}
          gymTrackingEnabled={gymTrackingEnabled}
          setPR={prSummary?.setPRs.get(set.id)}
          onToggleSet={onToggleSet}
          onApplyPrevious={onApplyPrevious}
          onUpdateSet={onUpdateSet}
          onRemoveSet={onRemoveSet}
          onOpenSetOptions={onOpenSetOptions}
          onInputFocus={onInputFocus}
          stopwatchStartedAt={stopwatch?.setId === set.id ? stopwatch.startedAt : undefined}
          onToggleStopwatch={onToggleStopwatch}
        />
      ))}

      {/* Add Set Button */}
      <AppTouchable
        style={styles.addSetBtnWide}
        onPress={() => onAddSet(exercise.id, 'normal')}
        accessibilityRole="button"
        accessibilityLabel={t('logger.card.addSet')}
      >
        <Plus size={16} color={colors.text} />
        <Text style={styles.addSetBtnWideText}>{t('logger.card.addSet')}</Text>
      </AppTouchable>
    </View>
  );
  return cardElement;
}, areCardPropsEqual);
