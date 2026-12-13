import React, { useState, useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Award,
  Check,
  Clock,
  Dumbbell,
  Flame,
  MapPin,
  Trophy,
  Edit2,
  AlertCircle,
  Sparkles,
  Share2,
} from 'lucide-react-native';
import { ExerciseGymScope, Gym, Routine, Workout } from '../types';
import { formatDuration } from '../utils/calculator';
import { useSettings } from '../context/SettingsContext';
import { formatWeight } from '../utils/units';
import { GymPickerModal } from './GymPickerModal';
import { useDialog } from '../context/DialogContext';
import { applyWorkoutEdits, reassignWorkoutGym } from '../workout/workout-edit';
import { reportError } from '../utils/errorReporting';
import {
  getCompletedWorkoutsForExercises,
  getExerciseGymScope,
  getRoutineById,
  saveRoutine,
} from '../database/db';
import { applyWorkoutToRoutine, shouldOfferRoutineUpdate } from '../workout/routine-from-workout';
import { useI18n } from '../i18n';
import { formatWorkoutShareText, shareLabels, shareNotice } from '../workout/share-text';
import { shareText } from '../utils/shareText';
import { formatHistoryDate } from '../screens/history/historyLogic';
import {
  buildActiveWorkoutRecordIndex,
  evaluateWorkoutPRsWithSource,
  formatPRDescription,
  WorkoutPRSummary,
} from '../workout/pr';
import { PRBadge } from './PRBadge';
import { ConfettiCelebration } from './ConfettiCelebration';
import { WorkoutDurationModal } from './WorkoutDurationModal';
import { isExcessiveDuration, estimateWorkoutDuration } from '../workout/duration';
import { colors } from '../theme';
import { PRMark } from './ui';
import {
  countsLoad,
  formatBestTrackedSet,
  formatTrackedSet,
  getTrackingType,
} from '../workout/tracking';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { errorMessage } from '../utils/invariant';
import { sheetChrome } from './sheetChrome';
import { unitForExercise } from '../workout/exercise-prefs';

interface WorkoutSummaryModalProps {
  workout: Workout | null;
  visible: boolean;
  gyms: Gym[];
  onUpdate: (workout: Workout) => Promise<void>;
  onDismiss: () => void;
}

export function WorkoutSummaryModal({
  workout,
  visible,
  gyms,
  onUpdate,
  onDismiss,
}: WorkoutSummaryModalProps) {
  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.
  const modalA11yRef = useModalAccessibility(visible);
  const { unit, gymTrackingEnabled, exerciseUnits, oneRmFormula } = useSettings();
  const { notify } = useDialog();
  const { t, tn } = useI18n();
  const [routine, setRoutine] = useState<Routine | null>(null);
  const [routineUpdated, setRoutineUpdated] = useState(false);
  const routineSaving = useRef(false);
  const [showGymPicker, setShowGymPicker] = useState(false);
  const [showDurationModal, setShowDurationModal] = useState(false);
  const [prSummary, setPrSummary] = useState<WorkoutPRSummary | null>(null);

  const handleDurationSave = async (newDurationSeconds: number) => {
    if (!workout) return;
    try {
      const updated = applyWorkoutEdits(workout, {
        durationSeconds: newDurationSeconds,
        sets: [],
      });
      await onUpdate(updated);
      setShowDurationModal(false);
    } catch (e: unknown) {
      await notify({
        title: t('summary.durationError'),
        message: errorMessage(e) || t('summary.durationErrorMessage'),
      });
    }
  };

  useEffect(() => {
    if (!workout) {
      setPrSummary(null);
      return;
    }

    let mounted = true;
    const distinctExerciseIds = Array.from(new Set(workout.exercises.map(ex => ex.exerciseId)));

    if (distinctExerciseIds.length === 0) {
      setPrSummary(null);
      return;
    }

    Promise.all([
      getCompletedWorkoutsForExercises(distinctExerciseIds),
      Promise.all(distinctExerciseIds.map(id => getExerciseGymScope(id))),
    ])
      .then(([workoutsByEx, scopes]) => {
        if (!mounted) return;
        const scopesByEx: Record<string, ExerciseGymScope | undefined> = {};
        distinctExerciseIds.forEach((id, idx) => {
          scopesByEx[id] = scopes[idx] || undefined;
        });

        // Same baseline the live logger used: every other saved workout, whatever its start time.
        const summary = evaluateWorkoutPRsWithSource(
          workout,
          buildActiveWorkoutRecordIndex(workoutsByEx, workout.id),
          gyms,
          gymTrackingEnabled,
          scopesByEx,
        );
        setPrSummary(summary);
      })
      .catch(error => {
        reportError(error, { scope: 'summary.pr' });
      });

    return () => {
      mounted = false;
    };
  }, [workout, gyms, gymTrackingEnabled, oneRmFormula]);

  const workoutId = workout?.id;
  const routineId = workout?.routineId;
  useEffect(() => {
    // A reused modal must not carry the previous workout's routine or "updated" state.
    setRoutine(null);
    setRoutineUpdated(false);
    routineSaving.current = false;
    if (!visible || !routineId) return;
    let mounted = true;
    getRoutineById(routineId)
      .then(found => {
        if (mounted) setRoutine(found);
      })
      .catch(error => {
        reportError(error, { scope: 'summary.routine' });
      });
    return () => {
      mounted = false;
    };
  }, [visible, workoutId, routineId]);

  const handleUpdateRoutine = async () => {
    if (!workout || !routine || routineSaving.current) return;
    routineSaving.current = true;
    try {
      await saveRoutine(
        routine.name,
        routine.folderName ?? '',
        applyWorkoutToRoutine(routine, workout),
        routine.notes,
        routine.id,
      );
      setRoutineUpdated(true);
      // The live region covers Android; iOS needs an explicit announcement.
      AccessibilityInfo.announceForAccessibility(t('summary.routineUpdated'));
    } catch (error: unknown) {
      reportError(error, { scope: 'summary.routineUpdate' });
      routineSaving.current = false;
      await notify({
        title: t('summary.updateRoutine'),
        message: t('summary.updateRoutineFailed'),
      });
    }
  };

  const currentGym = workout ? gyms.find(gym => gym.id === workout.gymId) : null;

  const handleGymSelect = async (gymId: string) => {
    if (!workout) return;

    try {
      await onUpdate(reassignWorkoutGym(workout, gymId));
    } catch (error: unknown) {
      await notify({
        title: t('summary.gymError'),
        message: errorMessage(error) || t('summary.gymErrorMessage'),
      });
      throw error;
    }
  };

  if (!visible || !workout) return null;

  const handleShare = async () => {
    const text = formatWorkoutShareText(
      workout,
      unit,
      formatHistoryDate(workout.startTime),
      shareLabels(t),
      t,
    );
    const notice = shareNotice(await shareText(text), t);
    if (notice) await notify(notice);
  };

  const totalCompletedSets = workout.exercises.reduce(
    (acc, ex) => acc + ex.sets.filter(s => s.isCompleted).length,
    0,
  );

  const totalCompletedReps = workout.exercises.reduce(
    (acc, ex) => acc + ex.sets.filter(s => s.isCompleted).reduce((sAcc, s) => sAcc + s.reps, 0),
    0,
  );

  return (
    <>
      <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onDismiss}>
        <SafeAreaView ref={modalA11yRef} accessibilityViewIsModal style={styles.overlay}>
          {prSummary && prSummary.goldCount > 0 && <ConfettiCelebration />}
          <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
              <TouchableOpacity
                style={styles.shareButton}
                onPress={handleShare}
                accessibilityRole="button"
                accessibilityLabel={t('share.a11y')}
              >
                <Share2 size={20} color={colors.textSecondary} />
              </TouchableOpacity>
              <View style={styles.iconCircle}>
                <Award size={36} color={colors.primary} />
              </View>
              <Text style={styles.title}>{t('summary.title')}</Text>
              <Text style={styles.workoutName}>{workout.name}</Text>
            </View>

            {/* Excessive Duration Warning Card */}
            {isExcessiveDuration(workout.durationSeconds) && (
              <View style={styles.longDurationCard}>
                <View style={styles.longDurationHeader}>
                  <View style={styles.warningIconBadge}>
                    <AlertCircle size={20} color={colors.warning} />
                  </View>
                  <View style={styles.longDurationTextWrap}>
                    <Text style={styles.longDurationTitle}>
                      {t('summary.longDurationTitle', {
                        duration: formatDuration(workout.durationSeconds, t),
                      })}
                    </Text>
                    <Text style={styles.longDurationSubtitle}>
                      {t('summary.longDurationSubtitle')}
                    </Text>
                  </View>
                </View>

                <View style={styles.longDurationActionsRow}>
                  <TouchableOpacity
                    style={styles.autoEstimateButton}
                    onPress={() => {
                      const est = estimateWorkoutDuration(workout);
                      handleDurationSave(est);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={t('summary.autoEstimateA11y')}
                  >
                    <Sparkles size={16} color={colors.black} />
                    <Text style={styles.autoEstimateButtonText}>
                      {t('summary.autoEstimate', {
                        duration: formatDuration(estimateWorkoutDuration(workout), t),
                      })}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.changeTimeButton}
                    onPress={() => setShowDurationModal(true)}
                    accessibilityRole="button"
                    accessibilityLabel={t('summary.changeTimeA11y')}
                  >
                    <Clock size={16} color={colors.primary} />
                    <Text style={styles.changeTimeButtonText}>{t('summary.changeTime')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {routineUpdated && (
              <View style={styles.routineCard}>
                <Check size={16} color={colors.primary} />
                <Text style={styles.routineCardTitle} accessibilityLiveRegion="polite">
                  {t('summary.routineUpdated')}
                </Text>
              </View>
            )}
            {shouldOfferRoutineUpdate(workout, routine, routineUpdated) && (
              <View style={styles.routineCard}>
                <Text style={styles.routineCardTitle}>{t('summary.routineChanged')}</Text>
                <TouchableOpacity
                  style={styles.routineUpdateButton}
                  onPress={handleUpdateRoutine}
                  accessibilityRole="button"
                  accessibilityLabel={t('summary.updateRoutine')}
                >
                  <Text style={styles.changeGymText}>{t('summary.updateRoutine')}</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Key Metrics Grid */}
            <View style={styles.metricsGrid}>
              <TouchableOpacity
                style={styles.metricCard}
                onPress={() => setShowDurationModal(true)}
                accessibilityRole="button"
                accessibilityLabel={t('summary.editDurationA11y', {
                  duration: formatDuration(workout.durationSeconds, t),
                })}
              >
                <View style={styles.metricCardHeader}>
                  <Clock size={18} color={colors.textSecondary} />
                  <Edit2 size={11} color={colors.textMuted} />
                </View>
                <Text style={styles.metricValue}>{formatDuration(workout.durationSeconds, t)}</Text>
                <Text style={styles.metricLabel}>{t('logger.duration')}</Text>
              </TouchableOpacity>

              <View style={styles.metricCard}>
                <Dumbbell size={18} color={colors.textSecondary} />
                <Text style={styles.metricValue}>{formatWeight(workout.totalVolumeKg, unit)}</Text>
                <Text style={styles.metricLabel}>{t('logger.volume')}</Text>
              </View>

              <View style={styles.metricCard}>
                <Flame size={18} color={colors.textSecondary} />
                <Text style={styles.metricValue}>{totalCompletedSets}</Text>
                <Text style={styles.metricLabel}>
                  {t('summary.setsMetric', {
                    reps: t('common.repsCount', { count: totalCompletedReps }),
                  })}
                </Text>
              </View>
            </View>

            {gymTrackingEnabled && currentGym && (
              <View style={styles.gymRow}>
                <View style={styles.gymRowInfo}>
                  <View style={[styles.gymIcon, { backgroundColor: `${currentGym.color}22` }]}>
                    <MapPin size={16} color={currentGym.color} />
                  </View>
                  <View style={styles.gymCopy}>
                    <Text style={styles.gymLabel}>{t('summary.gym')}</Text>
                    <Text style={styles.gymName} numberOfLines={1}>
                      {currentGym.name}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.changeGymButton}
                  onPress={() => setShowGymPicker(true)}
                  accessibilityRole="button"
                  accessibilityLabel={t('summary.changeGymA11y', { gym: currentGym.name })}
                >
                  <Text style={styles.changeGymText}>{t('summary.change')}</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Personal Records Section */}
            {prSummary && prSummary.totalCount > 0 && (
              <View style={styles.prSection}>
                <View style={styles.prSectionHeader}>
                  <Trophy size={18} color={colors.gold} />
                  <Text style={styles.prSectionTitle}>
                    {prSummary.goldCount > 0
                      ? tn('summary.newPRs', prSummary.goldCount)
                      : t('summary.top3')}
                  </Text>
                </View>
                <ScrollView
                  style={styles.prList}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={false}
                >
                  {prSummary.achievements.map((item, idx) => {
                    const exerciseUnit = unitForExercise(item.exerciseId, exerciseUnits, unit);
                    return (
                      <View key={idx} style={styles.prCard}>
                        <PRMark rank={item.achievement.rank} size={34} />
                        <View style={styles.prCardContent}>
                          <Text style={styles.prCardExercise}>{item.exerciseName}</Text>
                          <Text style={styles.prCardMetric}>
                            {item.trackingType
                              ? `${formatTrackedSet(item, item.trackingType, exerciseUnit, t)} · `
                              : item.weightKg > 0
                                ? `${formatWeight(item.weightKg, exerciseUnit)} × ${item.reps} · `
                                : `${t('common.repsCount', { count: item.reps })} · `}
                            {formatPRDescription(item.achievement, exerciseUnit, t)}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Exercise Breakdown */}
            <Text style={styles.breakdownTitle}>{t('summary.exerciseSummary')}</Text>
            <ScrollView style={styles.exerciseList} showsVerticalScrollIndicator={false}>
              {workout.exercises.map((ex, idx) => {
                const completedSets = ex.sets.filter(s => s.isCompleted);
                if (completedSets.length === 0) return null;
                const trackingType = getTrackingType(ex);
                const exerciseUnit = unitForExercise(ex.exerciseId, exerciseUnits, unit);
                const maxWeight = countsLoad(trackingType)
                  ? completedSets.reduce((max, s) => (s.weightKg > max ? s.weightKg : max), 0)
                  : 0;
                const bestTracked = formatBestTrackedSet(
                  completedSets,
                  trackingType,
                  exerciseUnit,
                  t,
                );
                const exercisePRs = prSummary?.achievements.filter(
                  a => a.exerciseId === ex.exerciseId,
                );

                return (
                  <View key={ex.id || idx} style={styles.exerciseItem}>
                    <View style={styles.exerciseInfo}>
                      <View style={styles.exerciseNameRow}>
                        <Text style={styles.exerciseNameText}>{ex.exercise.name}</Text>
                        {exercisePRs && exercisePRs.length > 0 && (
                          <PRBadge
                            compact
                            achievement={
                              exercisePRs.reduce((best, a) =>
                                a.achievement.rank < best.achievement.rank ? a : best,
                              ).achievement
                            }
                          />
                        )}
                      </View>
                      <Text style={styles.exerciseMetaText}>
                        {[
                          tn('history.card.sets', completedSets.length),
                          maxWeight > 0 &&
                            t('summary.top', { value: formatWeight(maxWeight, exerciseUnit) }),
                          bestTracked && t('summary.top', { value: bestTracked }),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    {completedSets.length > 0 && (
                      <View style={styles.checkIcon}>
                        <Check size={16} color={colors.primary} />
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>

            {/* Done Button */}
            <TouchableOpacity
              style={styles.doneButton}
              onPress={onDismiss}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={t('common.done')}
            >
              <Text style={styles.doneButtonText}>{t('common.done')}</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      <GymPickerModal
        visible={gymTrackingEnabled && showGymPicker}
        gyms={gyms}
        selectedGymId={workout.gymId}
        title={t('logger.gymPicker.title')}
        description={t('summary.gymPickerDescription')}
        onSelect={handleGymSelect}
        onClose={() => setShowGymPicker(false)}
      />

      <WorkoutDurationModal
        visible={showDurationModal}
        initialDurationSeconds={workout.durationSeconds}
        workout={workout}
        title={t('summary.editDurationTitle')}
        subtitle={t('summary.editDurationSubtitle')}
        onSave={handleDurationSave}
        onClose={() => setShowDurationModal(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...sheetChrome.scrim,
    justifyContent: 'flex-end',
  },
  container: {
    ...sheetChrome.sheet,
    maxHeight: '90%',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 32,
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
  },
  shareButton: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.control,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    ...sheetChrome.title,
    marginBottom: 4,
  },
  workoutName: {
    fontSize: 15,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  metricCard: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  metricCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    marginTop: 4,
  },
  metricLabel: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  gymRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
  },
  gymRowInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 12,
  },
  gymIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    borderRadius: 9,
  },
  gymCopy: {
    flex: 1,
  },
  gymLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  gymName: {
    marginTop: 3,
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  changeGymButton: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 9,
    backgroundColor: colors.primarySoft,
  },
  changeGymText: {
    color: colors.primaryLight,
    fontSize: 13,
    fontWeight: '700',
  },
  routineCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
  },
  routineCardTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  routineUpdateButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: colors.primarySoft,
  },
  prSection: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.goldBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    maxHeight: 180,
  },
  prSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  prSectionTitle: {
    color: colors.gold,
    fontSize: 15,
    fontWeight: '800',
  },
  prList: {
    maxHeight: 130,
  },
  prCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.warningSoft,
  },
  prCardContent: {
    flex: 1,
  },
  prCardExercise: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  prCardMetric: {
    color: colors.textSoft,
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  exerciseNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  breakdownTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSoft,
    marginBottom: 10,
  },
  exerciseList: {
    maxHeight: 220,
    marginBottom: 20,
  },
  exerciseItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  exerciseInfo: {
    flex: 1,
  },
  exerciseNameText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  exerciseMetaText: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  checkIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  doneButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  longDurationCard: {
    backgroundColor: colors.warningSoft,
    borderColor: colors.warning,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  longDurationHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 12,
  },
  warningIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: colors.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  longDurationTextWrap: {
    flex: 1,
  },
  longDurationTitle: {
    color: colors.warning,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  longDurationSubtitle: {
    color: colors.textSoft,
    fontSize: 12,
    lineHeight: 17,
  },
  longDurationActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  autoEstimateButton: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.warning,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
    gap: 6,
  },
  autoEstimateButtonText: {
    color: colors.black,
    fontSize: 13,
    fontWeight: '800',
  },
  changeTimeButton: {
    flex: 0.8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
    gap: 6,
  },
  changeTimeButtonText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
});
