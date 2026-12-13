import React, { Suspense, useState, useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import {
  X,
  Edit2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ArrowRightLeft,
  Play,
  Pause,
  Pin,
  Scale,
  Star,
  Target,
  Trophy,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Exercise, DualExerciseStats, Gym, ExerciseGymScope, Workout } from '../types';
import { useSettings } from '../context/SettingsContext';
import { formatWeight } from '../utils/units';
import {
  goalForExercise,
  goalProgress,
  goalValueForChart,
  unitForExercise,
} from '../workout/exercise-prefs';
import { ExerciseUnitSheet } from './ExerciseUnitSheet';
import { getStore, reassignExerciseHistory } from '../database/db';
import { getAllowedGymIds, resolveExerciseScope } from '../workout/gym-scope';
import { loadExerciseDetailData } from '../workout/exercise-detail';
import { ExercisePodium } from '../workout/pr';
import { ExercisePodiumView } from './ExercisePodiumView';
import {
  PROGRESSION_METRICS,
  progressionMetricsFor,
  resolveProgressionMetric,
} from '../workout/progression-metrics';
import {
  extractExerciseProgression,
  ProgressionMetric,
  TimeframeFilter,
} from '../workout/analytics';
import { estimate1RM } from '../utils/calculator';
import { EXERCISE_VISUAL_SIZES } from './ExerciseVisual';
import { ExerciseVisual } from './MemoizedExerciseVisual';
import { openExerciseInstructionLink } from '../utils/exercise-links';
import { getExerciseFormGuideViewModel } from '../utils/exercise-ui';
import { getExerciseVisual, resolveExerciseVisual } from '../utils/exercise-media';
import { useDialog } from '../context/DialogContext';
import { ExercisePickerModal } from './ExercisePickerModal';
import { PinnedNoteModal } from './PinnedNoteModal';
import { GoalModal } from './GoalModal';
import { useI18n } from '../i18n';
import { colors } from '../theme';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { errorMessage } from '../utils/invariant';
import {
  countsLoad,
  DEFAULT_TRACKING_TYPE,
  formatTrackedSet,
  getTrackingType,
  resolveTrackingTypeForExercise,
} from '../workout/tracking';

// PERF-11: the chart stack (react-native-svg path rendering) is code-split so it stays out of the
// initial bundle; it loads the first time a detail modal shows the progression curve.
const ProgressionCurveView = React.lazy(() =>
  import('./ProgressionCurveView').then(module => ({ default: module.ProgressionCurveView })),
);

export interface ExerciseDetailModalProps {
  visible: boolean;
  exercise: Exercise | null;
  onClose: () => void;
  currentGym?: Gym | null;
  onEditCustom?: (exercise: Exercise) => void;
  onEditScope?: (exercise: Exercise) => void;
  onHistoryTransferred?: () => void;
  refreshKey?: number | string;
}

export const ExerciseDetailModal: React.FC<ExerciseDetailModalProps> = ({
  visible,
  exercise,
  onClose,
  currentGym: initialGym,
  onEditCustom,
  onEditScope,
  onHistoryTransferred,
  refreshKey,
}) => {
  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.
  const modalA11yRef = useModalAccessibility(visible);
  const insets = useSafeAreaInsets();
  const {
    unit: appUnit,
    exerciseUnits,
    setExerciseUnit,
    gymTrackingEnabled,
    remoteImagesEnabled,
    stickyNotes,
    setStickyNote,
    favouriteExerciseIds,
    toggleFavouriteExercise,
    oneRmFormula,
    exerciseGoals,
    setExerciseGoal,
    trackingTypesEnabled,
    trackingTypeOverrides,
  } = useSettings();
  const { t } = useI18n();
  const { notify, confirm } = useDialog();

  const [exerciseStats, setExerciseStats] = useState<DualExerciseStats | null>(null);
  const [exerciseScope, setExerciseScope] = useState<ExerciseGymScope | null>(null);
  const [exercisePodium, setExercisePodium] = useState<ExercisePodium | null>(null);
  const [resolvedGym, setResolvedGym] = useState<Gym | null>(initialGym ?? null);
  const [allHistoryWorkouts, setAllHistoryWorkouts] = useState<Workout[]>([]);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [selectedMetric, setSelectedMetric] = useState<ProgressionMetric>('e1rm');
  const [selectedTimeframe, setSelectedTimeframe] = useState<TimeframeFilter>('ALL');
  const [historyGymFilter, setHistoryGymFilter] = useState<string | null>(null);
  const [highlightedWorkoutId, setHighlightedWorkoutId] = useState<string | null>(null);
  const [availableGyms, setAvailableGyms] = useState<Gym[]>([]);
  const [gymNamesMap, setGymNamesMap] = useState<Map<string, string>>(new Map());
  const [showTransferPicker, setShowTransferPicker] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [showPinnedNote, setShowPinnedNote] = useState(false);
  const [showUnitSheet, setShowUnitSheet] = useState(false);
  const [showGoal, setShowGoal] = useState(false);
  const [isPlayingAnimation, setIsPlayingAnimation] = useState(true);
  const [activeFrameIndex, setActiveFrameIndex] = useState<0 | 1>(0);
  const requestCounterRef = useRef(0);

  const handleSelectTransferTarget = async (targetExercise: Exercise) => {
    setShowTransferPicker(false);
    if (!exercise) return;
    if (targetExercise.id === exercise.id) {
      await notify({
        title: 'Invalid Destination',
        message: 'Cannot transfer history to the same exercise.',
      });
      return;
    }

    const confirmed = await confirm({
      title: 'Transfer Exercise History?',
      message: `Move all past workouts and sets from "${exercise.name}" to "${targetExercise.name}"? This action moves all recorded history and cannot be undone.`,
      confirmLabel: 'Transfer',
      cancelLabel: 'Cancel',
      destructive: true,
    });

    if (!confirmed) return;

    setIsTransferring(true);
    try {
      const result = await reassignExerciseHistory(exercise.id, targetExercise.id);
      await notify({
        title: 'History Transferred',
        message: `Successfully transferred ${result.updatedSets} sets across ${result.updatedWorkouts} workouts to "${targetExercise.name}".`,
      });
      if (onHistoryTransferred) {
        onHistoryTransferred();
      }
      onClose();
    } catch (err: unknown) {
      await notify({
        title: 'Transfer Failed',
        message: errorMessage(err) || 'Failed to transfer exercise history.',
      });
    } finally {
      setIsTransferring(false);
    }
  };

  useEffect(() => {
    if (!visible || !exercise) {
      setExerciseStats(null);
      setExerciseScope(null);
      setAllHistoryWorkouts([]);
      setShowAllHistory(false);
      setExercisePodium(null);
      setSelectedTimeframe('ALL');
      setHistoryGymFilter(null);
      setHighlightedWorkoutId(null);
      setIsPlayingAnimation(true);
      setActiveFrameIndex(0);
      return;
    }

    setIsPlayingAnimation(true);
    setActiveFrameIndex(0);
    const requestId = ++requestCounterRef.current;

    async function loadData() {
      try {
        const store = await getStore();
        const data = await loadExerciseDetailData(store, exercise!, initialGym);

        if (requestId !== requestCounterRef.current) return;
        setResolvedGym(data.resolvedGym);
        setAvailableGyms(data.gyms);
        setExerciseStats(data.stats);
        setExerciseScope(data.scope);
        setExercisePodium(data.podium);
        setAllHistoryWorkouts(data.historyWorkouts);
        setGymNamesMap(data.gymNamesMap);
      } catch (err) {
        if (requestId !== requestCounterRef.current) return;
        console.warn('Error loading exercise details modal data:', err);
      }
    }

    void loadData();
    // oneRmFormula: the stats and podium carry estimated 1RMs, so they reload when it changes.
  }, [visible, exercise, initialGym, refreshKey, oneRmFormula]);

  const progressionSeries = React.useMemo(() => {
    if (!exercise || allHistoryWorkouts.length === 0) return null;
    const allowedGymIds = resolvedGym
      ? getAllowedGymIds(exercise, exerciseScope || undefined, resolvedGym.id)
      : undefined;
    return extractExerciseProgression(allHistoryWorkouts, exercise.id, {
      allowedGymIds,
      timeframe: selectedTimeframe,
      gymNamesMap,
    });
    // oneRmFormula: the series' estimated 1RM values depend on it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    exercise,
    allHistoryWorkouts,
    resolvedGym,
    exerciseScope,
    gymNamesMap,
    selectedTimeframe,
    oneRmFormula,
  ]);

  const filteredHistoryWorkouts = React.useMemo(() => {
    if (!historyGymFilter) return allHistoryWorkouts;
    return allHistoryWorkouts.filter(w => w.gymId === historyGymFilter);
  }, [allHistoryWorkouts, historyGymFilter]);

  if (!exercise) {
    return null;
  }

  const isFavourite = favouriteExerciseIds.includes(exercise.id);
  // Everything below belongs to this one exercise, so it follows the exercise's own unit.
  const unit = unitForExercise(exercise.id, exerciseUnits, appUnit);
  // Goals are weights, so they only exist for exercises whose sets carry load.
  const goalsApply = countsLoad(
    resolveTrackingTypeForExercise(exercise, trackingTypesEnabled, trackingTypeOverrides),
  );
  const goal = goalForExercise(exerciseGoals, exercise.id);
  const goalState = goal && exerciseStats ? goalProgress(goal, exerciseStats.global) : null;
  const goalPercent = goalState ? Math.round(goalState.fraction * 100) : 0;
  const goalProgressText =
    goal && goalState
      ? t('goal.progress', {
          current: formatWeight(goalState.currentKg, unit),
          target: formatWeight(goal.targetKg, unit),
          percent: goalPercent,
        })
      : '';
  const visualDescriptor = resolveExerciseVisual(getExerciseVisual(exercise), remoteImagesEnabled);
  const hasTwoFrames =
    visualDescriptor.kind === 'remote-image' &&
    Array.isArray(visualDescriptor.imageUrls) &&
    visualDescriptor.imageUrls.length >= 2;

  const instructionLinkViewModel = getExerciseFormGuideViewModel(exercise);

  const handleOpenInstructionLink = () => {
    void openExerciseInstructionLink(instructionLinkViewModel.link).catch(() => {
      void notify({
        title: 'Unable to open form guide',
        message: 'The external form reference could not be opened. Please try again later.',
      });
    });
  };

  const renderStatsCard = (label: string | null, stats: DualExerciseStats['global']) => (
    <View style={styles.statsCard}>
      {label ? <Text style={styles.statsTierTitle}>{label}</Text> : null}
      <View style={styles.statsGrid}>
        {[
          ['Heaviest lift', stats.maxWeightKg > 0 ? formatWeight(stats.maxWeightKg, unit) : '—'],
          ['Estimated 1RM', stats.estimated1RM > 0 ? formatWeight(stats.estimated1RM, unit) : '—'],
          [
            'Best set volume',
            stats.maxSetVolumeKg > 0 ? formatWeight(stats.maxSetVolumeKg, unit) : '—',
          ],
          ['Sessions', String(stats.sessionCount)],
        ].map(([statLabel, value]) => (
          <View key={statLabel} style={styles.statBox}>
            <Text style={styles.statBoxValue}>{value}</Text>
            <Text style={styles.statBoxLabel}>{statLabel}</Text>
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        ref={modalA11yRef}
        accessibilityViewIsModal
        style={[styles.detailContainer, { paddingTop: Math.max(50, insets.top + 8) }]}
      >
        <View style={styles.detailHeader}>
          <TouchableOpacity
            onPress={onClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Close exercise details"
          >
            <X size={24} color={colors.textSecondary} />
          </TouchableOpacity>
          <Text style={styles.detailHeaderTitle}>Exercise Details</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.favouriteBtn}
              // The settings hook already reported the failure and rolled the star back.
              onPress={() => void toggleFavouriteExercise(exercise.id).catch(() => {})}
              accessibilityRole="button"
              accessibilityLabel={t(
                isFavourite ? 'exercises.removeFavourite' : 'exercises.addFavourite',
              )}
              accessibilityState={{ selected: isFavourite }}
            >
              <Star
                size={22}
                color={isFavourite ? colors.primary : colors.textSecondary}
                fill={isFavourite ? colors.primary : 'none'}
              />
            </TouchableOpacity>
            {exercise.isCustom && onEditCustom ? (
              <TouchableOpacity
                style={styles.headerEditBtn}
                onPress={() => {
                  onClose();
                  onEditCustom(exercise);
                }}
                accessibilityRole="button"
                accessibilityLabel="Edit custom exercise"
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Edit2 size={16} color={colors.primary} />
                <Text style={styles.headerEditBtnText}>Edit</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <ScrollView
          style={styles.detailContent}
          contentContainerStyle={{ paddingBottom: Math.max(40, insets.bottom + 20) }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroVisualSection}>
            <TouchableOpacity
              activeOpacity={hasTwoFrames ? 0.9 : 1}
              onPress={hasTwoFrames ? () => setIsPlayingAnimation(prev => !prev) : undefined}
              accessibilityRole={hasTwoFrames ? 'button' : 'none'}
              accessibilityLabel={
                hasTwoFrames
                  ? `${exercise.name} movement animation. Tap to ${isPlayingAnimation ? 'pause' : 'play'}.`
                  : `${exercise.name} exercise visual`
              }
              style={styles.heroVisualWrap}
            >
              <ExerciseVisual
                exercise={exercise}
                size="hero"
                animated={hasTwoFrames && isPlayingAnimation}
                frameIndex={hasTwoFrames && !isPlayingAnimation ? activeFrameIndex : undefined}
                onFrameChange={setActiveFrameIndex}
                accessibilityLabel={`${exercise.name} exercise visual`}
              />
            </TouchableOpacity>

            {hasTwoFrames && (
              <View style={styles.formGalleryBar}>
                <TouchableOpacity
                  style={[styles.galleryPlayBtn, isPlayingAnimation && styles.galleryPlayBtnActive]}
                  onPress={() => setIsPlayingAnimation(prev => !prev)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isPlayingAnimation ? 'Pause movement animation' : 'Play movement animation'
                  }
                  accessibilityState={{ selected: isPlayingAnimation }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  {isPlayingAnimation ? (
                    <Pause size={13} color={colors.primary} />
                  ) : (
                    <Play size={13} color={colors.textSecondary} />
                  )}
                  <Text
                    style={[
                      styles.galleryPlayBtnText,
                      isPlayingAnimation && styles.galleryPlayBtnTextActive,
                    ]}
                  >
                    {isPlayingAnimation ? 'Pause' : 'Play'}
                  </Text>
                </TouchableOpacity>

                <View style={styles.galleryPillGroup}>
                  <TouchableOpacity
                    style={[styles.galleryPill, activeFrameIndex === 0 && styles.galleryPillActive]}
                    onPress={() => {
                      setIsPlayingAnimation(false);
                      setActiveFrameIndex(0);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="View starting position"
                    accessibilityState={{ selected: activeFrameIndex === 0 }}
                  >
                    <Text
                      style={[
                        styles.galleryPillText,
                        activeFrameIndex === 0 && styles.galleryPillTextActive,
                      ]}
                    >
                      Start
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.galleryPill, activeFrameIndex === 1 && styles.galleryPillActive]}
                    onPress={() => {
                      setIsPlayingAnimation(false);
                      setActiveFrameIndex(1);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="View peak contraction"
                    accessibilityState={{ selected: activeFrameIndex === 1 }}
                  >
                    <Text
                      style={[
                        styles.galleryPillText,
                        activeFrameIndex === 1 && styles.galleryPillTextActive,
                      ]}
                    >
                      Peak
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {exercise.isCustom && (
            <View style={styles.detailCustomBadge}>
              <Text style={styles.detailCustomBadgeText}>Custom exercise</Text>
            </View>
          )}
          <Text style={styles.detailName}>{exercise.name}</Text>

          {/* Badges */}
          <View style={styles.detailBadgeRow}>
            <View style={styles.badgePrimary}>
              <Text style={styles.badgePrimaryText}>
                Primary: {exercise.primaryMuscles.join(', ')}
              </Text>
            </View>
            <View style={styles.badgeSecondary}>
              <Text style={styles.badgeSecondaryText}>Equipment: {exercise.equipment}</Text>
            </View>
          </View>

          {exercise.secondaryMuscles && exercise.secondaryMuscles.length > 0 && (
            <Text style={styles.secondaryMusclesText}>
              Secondary: {exercise.secondaryMuscles.join(', ')}
            </Text>
          )}

          <TouchableOpacity
            style={styles.pinnedNoteRow}
            onPress={() => setShowPinnedNote(true)}
            accessibilityRole="button"
            accessibilityLabel={t('pinned.menuA11y')}
          >
            <Pin size={14} color={colors.primary} />
            <Text style={styles.pinnedNoteText}>
              {stickyNotes[exercise.id] || t('pinned.empty')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.pinnedNoteRow}
            onPress={() => setShowUnitSheet(true)}
            accessibilityRole="button"
            accessibilityLabel={t('weightUnit.menuA11y', { unit })}
          >
            <Scale size={14} color={colors.primary} />
            <Text style={styles.pinnedNoteText}>{t('weightUnit.menu', { unit })}</Text>
          </TouchableOpacity>

          {goalsApply && (
            <>
              <TouchableOpacity
                style={styles.pinnedNoteRow}
                onPress={() => setShowGoal(true)}
                accessibilityRole="button"
                accessibilityLabel={t('goal.rowA11y')}
              >
                <Target size={14} color={colors.primary} />
                <Text style={styles.pinnedNoteText}>
                  {goal
                    ? t('goal.rowValue', {
                        target: formatWeight(goal.targetKg, unit),
                        metric: t(goal.metric === '1rm' ? 'goal.metric1rm' : 'goal.metricWeight'),
                      })
                    : t('goal.set')}
                </Text>
              </TouchableOpacity>
              {goal && goalState && (
                <View style={styles.goalProgress}>
                  <View
                    style={styles.goalTrack}
                    accessible
                    accessibilityRole="progressbar"
                    accessibilityLabel={t('goal.progressA11y', {
                      current: formatWeight(goalState.currentKg, unit),
                      target: formatWeight(goal.targetKg, unit),
                      percent: goalPercent,
                    })}
                    accessibilityValue={{ min: 0, max: 100, now: goalPercent }}
                  >
                    <View
                      style={[
                        styles.goalFill,
                        { width: `${goalPercent}%` },
                        goalState.reached && styles.goalFillReached,
                      ]}
                    />
                  </View>
                  <View style={styles.goalCaptionRow}>
                    <Text style={styles.goalCaption}>{goalProgressText}</Text>
                    {goalState.reached && (
                      <View style={styles.goalReachedMark}>
                        <Trophy size={12} color={colors.gold} />
                        <Text style={styles.goalReachedText}>{t('goal.reached')}</Text>
                      </View>
                    )}
                  </View>
                </View>
              )}
            </>
          )}

          {/* Personal Bests */}
          {exerciseStats && resolvedGym && (
            <>
              <Text style={styles.statsHeaderTitle}>Personal bests</Text>
              {JSON.stringify(exerciseStats.global) === JSON.stringify(exerciseStats.gym) ? (
                renderStatsCard(null, exerciseStats.global)
              ) : (
                <>
                  {renderStatsCard('All gyms', exerciseStats.global)}
                  {renderStatsCard(resolvedGym.name, exerciseStats.gym)}
                </>
              )}
            </>
          )}

          {/* All-Time Podium Showcase */}
          {exercisePodium && (
            <ExercisePodiumView
              podium={exercisePodium}
              unit={unit}
              isBodyweight={Boolean(exercise.equipment?.toLowerCase().includes('body'))}
              gymTrackingEnabled={gymTrackingEnabled}
            />
          )}

          {/* Progression Curve */}
          {progressionSeries &&
            progressionSeries.points.some(
              point =>
                point.maxWeightKg > 0 ||
                point.maxReps > 0 ||
                point.maxDurationSeconds > 0 ||
                point.maxDistanceM > 0,
            ) && (
              <View style={styles.progressionSection}>
                <View style={styles.progressionHeaderRow}>
                  <View style={styles.progressionTitleWrap}>
                    <Text style={styles.progressionTitleText}>Progress</Text>
                  </View>
                  <View style={styles.metricTabsRow}>
                    {progressionMetricsFor(progressionSeries.trackingType).map(m => {
                      const isSelected =
                        resolveProgressionMetric(selectedMetric, progressionSeries.trackingType) ===
                        m;
                      const label = PROGRESSION_METRICS[m].label;
                      return (
                        <TouchableOpacity
                          key={m}
                          style={[styles.metricTab, isSelected && styles.metricTabActive]}
                          hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                          accessibilityRole="button"
                          accessibilityLabel={label}
                          accessibilityState={{ selected: isSelected }}
                          onPress={() => setSelectedMetric(m)}
                        >
                          <Text
                            style={[styles.metricTabText, isSelected && styles.metricTabTextActive]}
                          >
                            {PROGRESSION_METRICS[m].chip}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Timeframe selector row */}
                <View style={styles.timeframeTabsRow}>
                  {(['1M', '3M', '6M', '1Y', 'ALL'] as TimeframeFilter[]).map(tf => {
                    const isSelected = selectedTimeframe === tf;
                    const label = tf === 'ALL' ? 'All time' : `Past ${tf}`;
                    return (
                      <TouchableOpacity
                        key={tf}
                        style={[styles.timeframeChip, isSelected && styles.timeframeChipActive]}
                        hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                        accessibilityRole="button"
                        accessibilityLabel={`Timeframe: ${label}`}
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setSelectedTimeframe(tf)}
                      >
                        <Text
                          style={[
                            styles.timeframeChipText,
                            isSelected && styles.timeframeChipTextActive,
                          ]}
                        >
                          {tf}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Suspense
                  fallback={
                    <View style={styles.chartFallback}>
                      <ActivityIndicator size="small" color={colors.textMuted} />
                    </View>
                  }
                >
                  <ProgressionCurveView
                    series={progressionSeries}
                    metric={resolveProgressionMetric(
                      selectedMetric,
                      progressionSeries.trackingType,
                    )}
                    unit={unit}
                    height={190}
                    gymTrackingEnabled={gymTrackingEnabled}
                    goalValue={goalValueForChart(
                      goalsApply ? goal : undefined,
                      resolveProgressionMetric(selectedMetric, progressionSeries.trackingType),
                      unit,
                    )}
                    onPointPress={p => {
                      setHighlightedWorkoutId(p.workoutId);
                      const isOutsideTop5 = filteredHistoryWorkouts
                        .slice(0, 5)
                        .every(w => w.id !== p.workoutId);
                      if (isOutsideTop5) {
                        setShowAllHistory(true);
                      }
                    }}
                  />
                </Suspense>
              </View>
            )}

          {/* Chronological Workout History */}
          <View style={styles.historySection}>
            <View style={styles.historyHeader}>
              <Text style={styles.historyHeaderTitle}>
                {showAllHistory
                  ? `All sessions (${filteredHistoryWorkouts.length})`
                  : 'Recent sessions'}
              </Text>
            </View>

            {/* Gym filter pills for history */}
            {gymTrackingEnabled && availableGyms.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.historyGymFilterScroll}
              >
                <TouchableOpacity
                  style={[
                    styles.historyGymFilterPill,
                    historyGymFilter === null && styles.historyGymFilterPillActive,
                  ]}
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  accessibilityRole="button"
                  accessibilityLabel="Filter by all gyms"
                  accessibilityState={{ selected: historyGymFilter === null }}
                  onPress={() => setHistoryGymFilter(null)}
                >
                  <Text
                    style={[
                      styles.historyGymFilterPillText,
                      historyGymFilter === null && styles.historyGymFilterPillTextActive,
                    ]}
                  >
                    All Gyms
                  </Text>
                </TouchableOpacity>
                {availableGyms.map(g => (
                  <TouchableOpacity
                    key={g.id}
                    style={[
                      styles.historyGymFilterPill,
                      historyGymFilter === g.id && styles.historyGymFilterPillActive,
                    ]}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel={`Filter by ${g.name}`}
                    accessibilityState={{ selected: historyGymFilter === g.id }}
                    onPress={() => setHistoryGymFilter(g.id)}
                  >
                    <Text
                      style={[
                        styles.historyGymFilterPillText,
                        historyGymFilter === g.id && styles.historyGymFilterPillTextActive,
                      ]}
                    >
                      {g.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            {filteredHistoryWorkouts.length > 0 ? (
              <>
                {(showAllHistory
                  ? filteredHistoryWorkouts
                  : filteredHistoryWorkouts.slice(0, 5)
                ).map(w => {
                  const exerciseOccurrences = w.exercises.filter(e => e.exerciseId === exercise.id);
                  const allSets = exerciseOccurrences
                    .flatMap(e => e.sets)
                    .filter(s => s.isCompleted);
                  if (allSets.length === 0) return null;
                  const setTypes = new Map(
                    exerciseOccurrences.flatMap(o =>
                      o.sets.map(set => [set, getTrackingType(o)] as const),
                    ),
                  );
                  const loadedSets = allSets.filter(set =>
                    countsLoad(setTypes.get(set) ?? DEFAULT_TRACKING_TYPE),
                  );

                  const dateStr = new Date(w.startTime).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  });
                  const gymName = gymNamesMap.get(w.gymId);
                  const firstOccurrenceNotes = exerciseOccurrences.find(o =>
                    Boolean(o.notes),
                  )?.notes;

                  const session1RM = loadedSets.reduce(
                    (max, s) => Math.max(max, estimate1RM(s.weightKg, s.reps)),
                    0,
                  );
                  const sessionVolume = loadedSets.reduce(
                    (sum, s) => sum + (s.weightKg || 0) * (s.reps || 0),
                    0,
                  );
                  const isHighlighted = w.id === highlightedWorkoutId;

                  return (
                    <View
                      key={w.id}
                      style={[styles.historyCard, isHighlighted && styles.historyCardHighlighted]}
                    >
                      <View style={styles.historyCardHeader}>
                        <View style={styles.historyCardMeta}>
                          <Text style={styles.historyDate}>{dateStr}</Text>
                          <Text style={styles.historyWorkoutName}>{w.name}</Text>
                          {(session1RM > 0 || sessionVolume > 0) && (
                            <View style={styles.historyMetaStats}>
                              {session1RM > 0 && (
                                <Text style={styles.historySessionMetaText}>
                                  1RM: {formatWeight(session1RM, unit)}
                                </Text>
                              )}
                              {sessionVolume > 0 && (
                                <Text style={styles.historySessionMetaText}>
                                  Vol: {formatWeight(sessionVolume, unit)}
                                </Text>
                              )}
                            </View>
                          )}
                        </View>
                        {gymTrackingEnabled && gymName && (
                          <View style={styles.historyGymBadge}>
                            <Text style={styles.historyGymBadgeText}>{gymName}</Text>
                          </View>
                        )}
                      </View>
                      {firstOccurrenceNotes ? (
                        <Text style={styles.historyNotesText}>"{firstOccurrenceNotes}"</Text>
                      ) : null}
                      <View style={styles.historySetsRow}>
                        {allSets.map((s, sIdx) => (
                          <View key={s.id || sIdx} style={styles.historySetPill}>
                            {s.type && s.type !== 'normal' ? (
                              <View
                                style={[
                                  styles.historySetTypeTag,
                                  s.type === 'warmup'
                                    ? styles.historySetTypeWarmup
                                    : s.type === 'drop'
                                      ? styles.historySetTypeDrop
                                      : styles.historySetTypeFailure,
                                ]}
                              >
                                <Text style={styles.historySetTypeTagText}>
                                  {s.type === 'warmup' ? 'W' : s.type === 'drop' ? 'D' : 'F'}
                                </Text>
                              </View>
                            ) : (
                              <Text style={styles.historySetNum}>{sIdx + 1}</Text>
                            )}
                            <Text style={styles.historySetMetric}>
                              {(setTypes.get(s) ?? DEFAULT_TRACKING_TYPE) === DEFAULT_TRACKING_TYPE
                                ? `${s.weightKg > 0 ? formatWeight(s.weightKg, unit) : 'BW'} × ${s.reps}`
                                : formatTrackedSet(s, setTypes.get(s)!, unit)}
                            </Text>
                            {s.rpe !== undefined && s.rpe !== null && (
                              <Text style={styles.historySetRpe}>@{s.rpe}</Text>
                            )}
                          </View>
                        ))}
                      </View>
                    </View>
                  );
                })}

                {filteredHistoryWorkouts.length > 5 && (
                  <TouchableOpacity
                    style={styles.expandHistoryBtn}
                    onPress={() => setShowAllHistory(prev => !prev)}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showAllHistory
                        ? 'Show recent 5 sessions'
                        : `View all ${filteredHistoryWorkouts.length} sessions`
                    }
                  >
                    <Text style={styles.expandHistoryBtnText}>
                      {showAllHistory
                        ? 'Show Recent 5 Sessions'
                        : `View All ${filteredHistoryWorkouts.length} Recorded Sessions`}
                    </Text>
                    {showAllHistory ? (
                      <ChevronUp size={16} color={colors.primary} />
                    ) : (
                      <ChevronDown size={16} color={colors.primary} />
                    )}
                  </TouchableOpacity>
                )}
              </>
            ) : (
              <View style={styles.historyEmpty}>
                <Text style={styles.historyEmptyText}>
                  No recorded workout sessions for this exercise yet.
                </Text>
              </View>
            )}
          </View>

          {/* Scope Card */}
          {gymTrackingEnabled && resolvedGym && (
            <View style={styles.scopeCard}>
              <View style={styles.scopeText}>
                <Text style={styles.scopeLabel}>Effective scope</Text>
                <Text style={styles.scopeValue}>
                  {exerciseScope
                    ? exerciseScope.scopeType === 'linked_group'
                      ? `Linked gyms (${exerciseScope.linkedGymIds?.length ?? 0})`
                      : exerciseScope.scopeType === 'gym_specific'
                        ? 'Gym-specific'
                        : 'Global'
                    : `${resolveExerciseScope(exercise, undefined) === 'gym_specific' ? 'Gym-specific' : 'Global'} (equipment default)`}
                </Text>
              </View>
              {onEditScope && (
                <TouchableOpacity
                  style={styles.scopeButton}
                  onPress={() => onEditScope(exercise)}
                  accessibilityRole="button"
                  accessibilityLabel="Edit exercise scope"
                >
                  <Text style={styles.scopeButtonText}>Edit</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Instructions */}
          <View style={styles.instructionsBox}>
            <View style={styles.instructionHeadRow}>
              <Text style={styles.instructionsHeading}>How to perform</Text>
            </View>

            {exercise.instructions && exercise.instructions.length > 0 ? (
              exercise.instructions.map((step, idx) => (
                <View key={idx} style={styles.stepRow}>
                  <View style={styles.stepNum}>
                    <Text style={styles.stepNumText}>{idx + 1}</Text>
                  </View>
                  <Text style={styles.stepText}>{step}</Text>
                </View>
              ))
            ) : (
              <Text style={styles.noInstructionsText}>
                Perform with controlled technique and full range of motion.
              </Text>
            )}

            <TouchableOpacity
              style={styles.instructionLinkButton}
              onPress={handleOpenInstructionLink}
              accessibilityRole="button"
              accessibilityLabel={instructionLinkViewModel.label}
              accessibilityHint="Opens an external form reference"
              activeOpacity={0.75}
            >
              <ExternalLink size={16} color={colors.onPrimary} />
              <Text style={styles.instructionLinkButtonText}>{instructionLinkViewModel.label}</Text>
            </TouchableOpacity>
          </View>

          {/* Exercise History Transfer Tool */}
          <View style={styles.dataToolCard}>
            <View style={styles.dataToolHeader}>
              <View style={styles.dataToolIconCircle}>
                <ArrowRightLeft size={18} color={colors.warning} />
              </View>
              <View style={styles.dataToolText}>
                <Text style={styles.dataToolTitle}>Transfer History & Analytics</Text>
                <Text style={styles.dataToolSubtitle}>
                  Move all recorded workouts and sets from this exercise to another exercise.
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.dataToolButton}
              onPress={() => setShowTransferPicker(true)}
              disabled={isTransferring}
              accessibilityRole="button"
              accessibilityLabel="Transfer exercise history to another exercise"
              activeOpacity={0.75}
            >
              <ArrowRightLeft size={15} color={colors.gold} />
              <Text style={styles.dataToolButtonText}>
                {isTransferring ? 'Transferring...' : 'Transfer History to Another Exercise'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        <PinnedNoteModal
          visible={showPinnedNote}
          exerciseName={exercise.name}
          note={stickyNotes[exercise.id] ?? ''}
          onSave={text => {
            setStickyNote(exercise.id, text).catch(() => {});
          }}
          onClose={() => setShowPinnedNote(false)}
        />

        <GoalModal
          visible={showGoal}
          exerciseName={exercise.name}
          unit={unit}
          goal={goal}
          onSave={next => {
            setExerciseGoal(exercise.id, next).catch(() => {});
          }}
          onClear={() => {
            setExerciseGoal(exercise.id, null).catch(() => {});
          }}
          onClose={() => setShowGoal(false)}
        />

        <ExerciseUnitSheet
          visible={showUnitSheet}
          exerciseId={exercise.id}
          exerciseName={exercise.name}
          exerciseUnits={exerciseUnits}
          appUnit={appUnit}
          onSelect={choice => {
            setExerciseUnit(exercise.id, choice).catch(() => {});
          }}
          onClose={() => setShowUnitSheet(false)}
        />

        <ExercisePickerModal
          visible={showTransferPicker}
          title="Transfer History To..."
          onClose={() => setShowTransferPicker(false)}
          onSelectExercise={handleSelectTransferTarget}
        />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  detailContainer: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  chartFallback: {
    height: 190,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailHeaderTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  favouriteBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerEditBtnText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  detailContent: {
    padding: 20,
  },
  pinnedNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    marginTop: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
  },
  pinnedNoteText: {
    flex: 1,
    color: colors.textSoft,
    fontSize: 13,
  },
  goalProgress: { marginTop: 8, paddingHorizontal: 4 },
  goalTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: colors.border,
  },
  goalFill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  goalFillReached: { backgroundColor: colors.gold },
  goalCaptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  goalCaption: { color: colors.textSecondary, fontSize: 12 },
  goalReachedMark: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  goalReachedText: { color: colors.gold, fontSize: 12, fontWeight: '700' },
  detailCustomBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  detailCustomBadgeText: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  detailName: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 14,
  },
  instructionLinkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 10,
    minHeight: 44,
    paddingHorizontal: 14,
    marginTop: 8,
  },
  instructionLinkButtonText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  detailBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  badgePrimary: {
    backgroundColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  badgePrimaryText: {
    color: colors.primary,
    fontWeight: '600',
    fontSize: 13,
    textTransform: 'capitalize',
  },
  badgeSecondary: {
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  badgeSecondaryText: {
    color: colors.textSecondary,
    fontSize: 13,
    textTransform: 'capitalize',
  },
  secondaryMusclesText: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 20,
    textTransform: 'capitalize',
  },
  statsCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  statsHeaderTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 10,
    marginTop: 6,
  },
  statsTierTitle: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 10,
    marginLeft: 4,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statBox: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: colors.surfaceAlt,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  statBoxLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  statBoxValue: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  scopeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  scopeText: {
    flex: 1,
    marginRight: 12,
  },
  scopeLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  scopeValue: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  scopeButton: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: colors.primary,
  },
  scopeButtonText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  instructionsBox: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 6,
    marginBottom: 20,
  },
  instructionHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 16,
  },
  instructionsHeading: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
    gap: 12,
  },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  stepText: {
    flex: 1,
    color: colors.textSoft,
    fontSize: 14,
    lineHeight: 20,
  },
  noInstructionsText: {
    color: colors.textMuted,
    fontSize: 14,
    fontStyle: 'italic',
  },
  historySection: {
    marginBottom: 16,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  historyHeaderTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  historyCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  historyCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  historyCardMeta: {
    flex: 1,
    marginRight: 8,
  },
  historyDate: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  historyWorkoutName: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  historyGymBadge: {
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  historyGymBadgeText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  historySetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  historySetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSunken,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 5,
  },
  historySetNum: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  historySetMetric: {
    color: colors.textSoft,
    fontSize: 12,
    fontWeight: '600',
  },
  historySetRpe: {
    color: colors.warning,
    fontSize: 10,
    fontWeight: '700',
  },
  historyEmpty: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  historyEmptyText: {
    color: colors.textMuted,
    fontSize: 13,
    fontStyle: 'italic',
  },
  historyNotesText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontStyle: 'italic',
    marginBottom: 8,
    lineHeight: 16,
  },
  expandHistoryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 4,
  },
  expandHistoryBtnText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  progressionSection: {
    marginBottom: 20,
  },
  progressionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    flexWrap: 'wrap',
    gap: 8,
  },
  progressionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  progressionTitleText: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  metricTabsRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 8,
    padding: 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metricTab: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  metricTabActive: {
    backgroundColor: colors.primarySoft,
  },
  metricTabText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  metricTabTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  timeframeTabsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10,
  },
  timeframeChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  timeframeChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  timeframeChipText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  timeframeChipTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  historyGymFilterScroll: {
    marginBottom: 12,
  },
  historyGymFilterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: 6,
  },
  historyGymFilterPillActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  historyGymFilterPillText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  historyGymFilterPillTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  historyCardHighlighted: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  historyMetaStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 3,
  },
  historySessionMetaText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '600',
  },
  historySetTypeTag: {
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historySetTypeWarmup: {
    backgroundColor: colors.warningSoft,
  },
  historySetTypeDrop: {
    backgroundColor: colors.purpleSoft,
  },
  historySetTypeFailure: {
    backgroundColor: colors.dangerSoft,
  },
  historySetTypeTagText: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.textSoft,
  },
  dataToolCard: {
    backgroundColor: colors.surfaceSunken,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginTop: 10,
    marginBottom: 36,
    gap: 14,
  },
  dataToolHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  dataToolIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dataToolText: {
    flex: 1,
  },
  dataToolTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  dataToolSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  dataToolButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.warning,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 16,
  },
  dataToolButtonText: {
    color: colors.gold,
    fontSize: 13,
    fontWeight: '700',
  },
  heroVisualSection: {
    alignItems: 'center',
    marginBottom: 16,
  },
  heroVisualWrap: {
    borderRadius: EXERCISE_VISUAL_SIZES.hero / 7,
    overflow: 'hidden',
  },
  formGalleryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    marginTop: 12,
    padding: 3,
    backgroundColor: colors.surface,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
  },
  galleryPlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surfaceHigh,
  },
  galleryPlayBtnActive: {
    backgroundColor: colors.primarySoft,
  },
  galleryPlayBtnText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  galleryPlayBtnTextActive: {
    color: colors.primaryLight,
    fontWeight: '700',
  },
  galleryPillGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  galleryPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  galleryPillActive: {
    backgroundColor: colors.surfaceHigh,
  },
  galleryPillText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  galleryPillTextActive: {
    color: colors.text,
    fontWeight: '700',
  },
});
