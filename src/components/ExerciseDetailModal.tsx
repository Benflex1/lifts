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
  goalDisplay,
  goalTexts,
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
import { useI18n, type MessageKey } from '../i18n';
import { equipmentLabel, muscleLabel } from '../workout/exercise-options';
import { formatDate } from '../utils/dates';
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

const TIMEFRAME_LABEL_KEYS: Record<TimeframeFilter, MessageKey> = {
  '1M': 'exercises.timeframePast1m',
  '3M': 'exercises.timeframePast3m',
  '6M': 'exercises.timeframePast6m',
  '1Y': 'exercises.timeframePast1y',
  ALL: 'exercises.timeframeAll',
};

const TIMEFRAME_CHIP_KEYS: Record<TimeframeFilter, MessageKey> = {
  '1M': 'exercises.timeframeChip1m',
  '3M': 'exercises.timeframeChip3m',
  '6M': 'exercises.timeframeChip6m',
  '1Y': 'exercises.timeframeChip1y',
  ALL: 'exercises.timeframeChipAll',
};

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
  const { t, formatLocale } = useI18n();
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
        title: t('exercises.transferInvalidTitle'),
        message: t('exercises.transferInvalidMessage'),
      });
      return;
    }

    const confirmed = await confirm({
      title: t('exercises.transferConfirmTitle'),
      message: t('exercises.transferConfirmMessage', {
        from: exercise.name,
        to: targetExercise.name,
      }),
      confirmLabel: t('exercises.transferConfirmLabel'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });

    if (!confirmed) return;

    setIsTransferring(true);
    try {
      const result = await reassignExerciseHistory(exercise.id, targetExercise.id);
      await notify({
        title: t('exercises.transferDoneTitle'),
        message: t('exercises.transferDoneMessage', {
          sets: result.updatedSets,
          workouts: result.updatedWorkouts,
          name: targetExercise.name,
        }),
      });
      if (onHistoryTransferred) {
        onHistoryTransferred();
      }
      onClose();
    } catch (err: unknown) {
      await notify({
        title: t('exercises.transferFailedTitle'),
        message: errorMessage(err) || t('exercises.transferFailedMessage'),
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
    // The points carry formatted date labels.
    formatLocale,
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
  const goal = goalForExercise(exerciseGoals, exercise.id);
  const goalState = goalDisplay(
    resolveTrackingTypeForExercise(exercise, trackingTypesEnabled, trackingTypeOverrides),
    goal,
    exerciseStats?.global,
  );
  const goalsApply = goalState.applies;
  const goalText = goalTexts(goal, goalState, unit, t);
  const visualDescriptor = resolveExerciseVisual(
    getExerciseVisual(exercise, t),
    remoteImagesEnabled,
  );
  const hasTwoFrames =
    visualDescriptor.kind === 'remote-image' &&
    Array.isArray(visualDescriptor.imageUrls) &&
    visualDescriptor.imageUrls.length >= 2;

  const instructionLinkViewModel = getExerciseFormGuideViewModel(exercise, t);

  const handleOpenInstructionLink = () => {
    void openExerciseInstructionLink(instructionLinkViewModel.link).catch(() => {
      void notify({
        title: t('exercises.guideFailedTitle'),
        message: t('exercises.guideFailedMessage'),
      });
    });
  };

  const renderStatsCard = (label: string | null, stats: DualExerciseStats['global']) => (
    <View style={styles.statsCard}>
      {label ? <Text style={styles.statsTierTitle}>{label}</Text> : null}
      <View style={styles.statsGrid}>
        {[
          [
            t('exercises.statHeaviest'),
            stats.maxWeightKg > 0 ? formatWeight(stats.maxWeightKg, unit) : '—',
          ],
          [
            t('exercises.statEstimated1rm'),
            stats.estimated1RM > 0 ? formatWeight(stats.estimated1RM, unit) : '—',
          ],
          [
            t('exercises.statBestVolume'),
            stats.maxSetVolumeKg > 0 ? formatWeight(stats.maxSetVolumeKg, unit) : '—',
          ],
          [t('exercises.statSessions'), String(stats.sessionCount)],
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
            accessibilityLabel={t('exercises.detailClose')}
          >
            <X size={24} color={colors.textSecondary} />
          </TouchableOpacity>
          <Text style={styles.detailHeaderTitle}>{t('exercises.detailTitle')}</Text>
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
                accessibilityLabel={t('exercises.detailEditCustom')}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Edit2 size={16} color={colors.primary} />
                <Text style={styles.headerEditBtnText}>{t('common.edit')}</Text>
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
                  ? t(
                      isPlayingAnimation
                        ? 'exercises.animationA11yPlaying'
                        : 'exercises.animationA11yPaused',
                      { name: exercise.name },
                    )
                  : t('exercises.visualA11y', { name: exercise.name })
              }
              style={styles.heroVisualWrap}
            >
              <ExerciseVisual
                exercise={exercise}
                size="hero"
                animated={hasTwoFrames && isPlayingAnimation}
                frameIndex={hasTwoFrames && !isPlayingAnimation ? activeFrameIndex : undefined}
                onFrameChange={setActiveFrameIndex}
                accessibilityLabel={t('exercises.visualA11y', { name: exercise.name })}
              />
            </TouchableOpacity>

            {hasTwoFrames && (
              <View style={styles.formGalleryBar}>
                <TouchableOpacity
                  style={[styles.galleryPlayBtn, isPlayingAnimation && styles.galleryPlayBtnActive]}
                  onPress={() => setIsPlayingAnimation(prev => !prev)}
                  accessibilityRole="button"
                  accessibilityLabel={t(
                    isPlayingAnimation ? 'exercises.pauseA11y' : 'exercises.playA11y',
                  )}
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
                    {isPlayingAnimation ? t('exercises.pause') : t('exercises.play')}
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
                    accessibilityLabel={t('exercises.viewStartA11y')}
                    accessibilityState={{ selected: activeFrameIndex === 0 }}
                  >
                    <Text
                      style={[
                        styles.galleryPillText,
                        activeFrameIndex === 0 && styles.galleryPillTextActive,
                      ]}
                    >
                      {t('exercises.frameStartTab')}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.galleryPill, activeFrameIndex === 1 && styles.galleryPillActive]}
                    onPress={() => {
                      setIsPlayingAnimation(false);
                      setActiveFrameIndex(1);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={t('exercises.viewPeakA11y')}
                    accessibilityState={{ selected: activeFrameIndex === 1 }}
                  >
                    <Text
                      style={[
                        styles.galleryPillText,
                        activeFrameIndex === 1 && styles.galleryPillTextActive,
                      ]}
                    >
                      {t('exercises.framePeakTab')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {exercise.isCustom && (
            <View style={styles.detailCustomBadge}>
              <Text style={styles.detailCustomBadgeText}>{t('exercises.customExerciseBadge')}</Text>
            </View>
          )}
          <Text style={styles.detailName}>{exercise.name}</Text>

          {/* Badges */}
          <View style={styles.detailBadgeRow}>
            <View style={styles.badgePrimary}>
              <Text style={styles.badgePrimaryText}>
                {t('exercises.detailPrimary', {
                  muscles: exercise.primaryMuscles.map(muscle => muscleLabel(muscle, t)).join(', '),
                })}
              </Text>
            </View>
            <View style={styles.badgeSecondary}>
              <Text style={styles.badgeSecondaryText}>
                {t('exercises.detailEquipment', {
                  equipment: equipmentLabel(exercise.equipment, t),
                })}
              </Text>
            </View>
          </View>

          {exercise.secondaryMuscles && exercise.secondaryMuscles.length > 0 && (
            <Text style={styles.secondaryMusclesText}>
              {t('exercises.detailSecondary', {
                muscles: exercise.secondaryMuscles.map(muscle => muscleLabel(muscle, t)).join(', '),
              })}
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
                accessibilityLabel={goalText.rowA11y}
              >
                <Target size={14} color={colors.primary} />
                <Text style={styles.pinnedNoteText}>{goalText.row}</Text>
              </TouchableOpacity>
              {goal && exerciseStats && (
                <View style={styles.goalProgress}>
                  <View
                    style={styles.goalTrack}
                    accessible
                    accessibilityRole="progressbar"
                    accessibilityLabel={goalText.progressA11y}
                    accessibilityValue={{ min: 0, max: 100, now: goalState.percent }}
                  >
                    <View
                      style={[
                        styles.goalFill,
                        { width: `${goalState.percent}%` },
                        goalState.reached && styles.goalFillReached,
                      ]}
                    />
                  </View>
                  <View style={styles.goalCaptionRow}>
                    <Text style={styles.goalCaption}>{goalText.progress}</Text>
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
              <Text style={styles.statsHeaderTitle}>{t('exercises.personalBests')}</Text>
              {JSON.stringify(exerciseStats.global) === JSON.stringify(exerciseStats.gym) ? (
                renderStatsCard(null, exerciseStats.global)
              ) : (
                <>
                  {renderStatsCard(t('exercises.allGyms'), exerciseStats.global)}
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
                    <Text style={styles.progressionTitleText}>{t('exercises.progressTitle')}</Text>
                  </View>
                  <View style={styles.metricTabsRow}>
                    {progressionMetricsFor(progressionSeries.trackingType).map(m => {
                      const isSelected =
                        resolveProgressionMetric(selectedMetric, progressionSeries.trackingType) ===
                        m;
                      const metricText = PROGRESSION_METRICS[m].text(t);
                      const label = metricText.label;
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
                            {metricText.chip}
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
                    const label = t(TIMEFRAME_LABEL_KEYS[tf]);
                    return (
                      <TouchableOpacity
                        key={tf}
                        style={[styles.timeframeChip, isSelected && styles.timeframeChipActive]}
                        hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                        accessibilityRole="button"
                        accessibilityLabel={t('exercises.timeframeA11y', { label })}
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setSelectedTimeframe(tf)}
                      >
                        <Text
                          style={[
                            styles.timeframeChipText,
                            isSelected && styles.timeframeChipTextActive,
                          ]}
                        >
                          {t(TIMEFRAME_CHIP_KEYS[tf])}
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
                  ? t('exercises.allSessions', { count: filteredHistoryWorkouts.length })
                  : t('exercises.recentSessions')}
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
                  accessibilityLabel={t('exercises.filterAllGymsA11y')}
                  accessibilityState={{ selected: historyGymFilter === null }}
                  onPress={() => setHistoryGymFilter(null)}
                >
                  <Text
                    style={[
                      styles.historyGymFilterPillText,
                      historyGymFilter === null && styles.historyGymFilterPillTextActive,
                    ]}
                  >
                    {t('exercises.allGymsChip')}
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
                    accessibilityLabel={t('exercises.filterGymA11y', { name: g.name })}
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

                  const dateStr = formatDate(w.startTime, 'shortDateYear', formatLocale);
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
                                  {t('exercises.session1rm', {
                                    value: formatWeight(session1RM, unit),
                                  })}
                                </Text>
                              )}
                              {sessionVolume > 0 && (
                                <Text style={styles.historySessionMetaText}>
                                  {t('exercises.sessionVolume', {
                                    value: formatWeight(sessionVolume, unit),
                                  })}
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
                                  {t(
                                    s.type === 'warmup'
                                      ? 'exercises.setTagWarmup'
                                      : s.type === 'drop'
                                        ? 'exercises.setTagDrop'
                                        : 'exercises.setTagFailure',
                                  )}
                                </Text>
                              </View>
                            ) : (
                              <Text style={styles.historySetNum}>{sIdx + 1}</Text>
                            )}
                            <Text style={styles.historySetMetric}>
                              {(setTypes.get(s) ?? DEFAULT_TRACKING_TYPE) === DEFAULT_TRACKING_TYPE
                                ? `${s.weightKg > 0 ? formatWeight(s.weightKg, unit) : t('exercises.bodyweightAbbr')} × ${s.reps}`
                                : formatTrackedSet(s, setTypes.get(s)!, unit, t)}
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
                        ? t('exercises.showRecentA11y')
                        : t('exercises.viewAllA11y', { count: filteredHistoryWorkouts.length })
                    }
                  >
                    <Text style={styles.expandHistoryBtnText}>
                      {showAllHistory
                        ? t('exercises.showRecent')
                        : t('exercises.viewAll', { count: filteredHistoryWorkouts.length })}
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
                <Text style={styles.historyEmptyText}>{t('exercises.noSessions')}</Text>
              </View>
            )}
          </View>

          {/* Scope Card */}
          {gymTrackingEnabled && resolvedGym && (
            <View style={styles.scopeCard}>
              <View style={styles.scopeText}>
                <Text style={styles.scopeLabel}>{t('exercises.effectiveScope')}</Text>
                <Text style={styles.scopeValue}>
                  {exerciseScope
                    ? exerciseScope.scopeType === 'linked_group'
                      ? t('exercises.scopeLinkedCount', {
                          count: exerciseScope.linkedGymIds?.length ?? 0,
                        })
                      : exerciseScope.scopeType === 'gym_specific'
                        ? t('exercises.scopeGym')
                        : t('exercises.scopeGlobal')
                    : t('exercises.scopeEquipmentDefault', {
                        scope: t(
                          resolveExerciseScope(exercise, undefined) === 'gym_specific'
                            ? 'exercises.scopeGym'
                            : 'exercises.scopeGlobal',
                        ),
                      })}
                </Text>
              </View>
              {onEditScope && (
                <TouchableOpacity
                  style={styles.scopeButton}
                  onPress={() => onEditScope(exercise)}
                  accessibilityRole="button"
                  accessibilityLabel={t('exercises.scopeEditA11y')}
                >
                  <Text style={styles.scopeButtonText}>{t('common.edit')}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Instructions */}
          <View style={styles.instructionsBox}>
            <View style={styles.instructionHeadRow}>
              <Text style={styles.instructionsHeading}>{t('exercises.howTo')}</Text>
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
              <Text style={styles.noInstructionsText}>{t('exercises.noInstructions')}</Text>
            )}

            <TouchableOpacity
              style={styles.instructionLinkButton}
              onPress={handleOpenInstructionLink}
              accessibilityRole="button"
              accessibilityLabel={instructionLinkViewModel.label}
              accessibilityHint={t('exercises.guideHint')}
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
                <Text style={styles.dataToolTitle}>{t('exercises.transferTitle')}</Text>
                <Text style={styles.dataToolSubtitle}>{t('exercises.transferSubtitle')}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.dataToolButton}
              onPress={() => setShowTransferPicker(true)}
              disabled={isTransferring}
              accessibilityRole="button"
              accessibilityLabel={t('exercises.transferA11y')}
              activeOpacity={0.75}
            >
              <ArrowRightLeft size={15} color={colors.gold} />
              <Text style={styles.dataToolButtonText}>
                {isTransferring ? t('exercises.transferring') : t('exercises.transferButton')}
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
          title={t('exercises.transferPickerTitle')}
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
