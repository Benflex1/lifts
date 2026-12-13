import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Dimensions, Keyboard, LayoutAnimation, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsRestTimerActive, useWorkout } from '../../context/WorkoutContext';
import { useSettings } from '../../context/SettingsContext';
import { useDialog } from '../../context/DialogContext';
import type { ScrollView } from 'react-native';
import {
  ActiveExercise,
  Exercise,
  ExerciseGymScope,
  SetType,
  TrackingType,
  Workout,
  WorkoutSet,
} from '../../types';
import { computeElapsedSeconds } from '../../utils/timer';
import { bestEffortHaptic } from '../../utils/haptics';
import { displayToKg, kgToDisplay, WeightUnit } from '../../utils/units';
import { unitForExercise } from '../../workout/exercise-prefs';
import { isExcessiveDuration } from '../../workout/duration';
import { applyPreviousSetStats } from '../../workout/gym-session';
import { isOverloadFillTarget, OverloadSuggestion } from '../../workout/overload';
import { countsLoad, getTrackingType, trackingTypeLabel } from '../../workout/tracking';
import { getCompletedWorkoutsForExercises, getExerciseGymScope } from '../../database/db';
import { reportError } from '../../utils/errorReporting';
import { errorMessage } from '../../utils/invariant';
import { buildActiveWorkoutRecordIndex, evaluateActiveWorkoutPRs } from '../../workout/pr';
import { getSupersetMetadata, resolveNextSupersetTarget } from '../../workout/supersets';
import { getDefaultBarWeight, getDefaultIncrement, roundToIncrement } from '../../workout/warmup';
import { useI18n } from '../../i18n';
import { pendingSetUndoAfterDelete, type PendingSetUndo } from '../../workout/set-undo';
import { PRCelebrationEvent } from '../../components/PRCelebrationToast';
import {
  computeLiveSetStats,
  findPreviousWorkingSet,
  floatingBaseOffset,
  getCompletedSetIds,
  resolveDisplayedActiveGym,
  undoToastOffset,
} from './activeWorkoutLogic';
import { stopForCompletion, toggleStopwatch, type SetStopwatch } from '../../workout/set-stopwatch';
import { REST_OVERLAY_GAP, restOverlayHeight } from '../../components/restRing';

/**
 * ARCH-01: all state, derived data, effects, and handlers for the active-workout logger. The
 * screen is left as pure composition of the props returned here.
 */
export function useActiveWorkoutController({ onFinish }: { onFinish: (workout: Workout) => void }) {
  useKeepAwake();
  const insets = useSafeAreaInsets();

  const {
    activeWorkout,
    minimizeWorkout,
    addExerciseToWorkout,
    addExercisesToWorkout,
    removeExerciseFromWorkout,
    moveExercise,
    moveExerciseToIndex,
    swapExercise,
    addSet,
    insertWarmupSets,
    unlinkSuperset,
    setSupersetGroup,
    removeSet,
    restoreSet,
    moveSet,
    updateSet,
    updateExerciseNotes,
    updateExerciseRestTimer,
    setExerciseTrackingType,
    updateWorkoutDuration,
    toggleSetComplete,
    finishWorkout,
    cancelWorkout,
    expandedExercises,
    toggleExerciseExpanded,
    setExerciseExpanded,
    expandAllExercises,
    collapseAllExercises,
    gyms,
    activeGym,
    setActiveGym,
    activeStopwatch,
    setActiveStopwatch,
  } = useWorkout();
  const isRestTimerActive = useIsRestTimerActive();
  const {
    unit,
    gymTrackingEnabled,
    trackingTypesEnabled,
    overloadEnabled,
    showRpeColumn,
    setShowRpeColumn: saveShowRpeColumn,
    setExerciseTrackingType: saveExerciseTrackingType,
    stickyNotes,
    setStickyNote,
    exerciseUnits,
    setExerciseUnit,
    oneRmFormula,
  } = useSettings();
  const { confirm, notify } = useDialog();

  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [showGymPicker, setShowGymPicker] = useState(false);
  const [swapExerciseId, setSwapExerciseId] = useState<string | null>(null);
  const [restWheelActiveExercise, setRestWheelActiveExercise] = useState<ActiveExercise | null>(
    null,
  );
  const [trackingTypeExercise, setTrackingTypeExercise] = useState<ActiveExercise | null>(null);
  const [unitSheetExercise, setUnitSheetExercise] = useState<ActiveExercise | null>(null);
  const [pinnedNoteExercise, setPinnedNoteExercise] = useState<ActiveExercise | null>(null);
  const [plateCalcWeight, setPlateCalcWeight] = useState<number | null>(null);
  const [activeSetForPlateCalc, setActiveSetForPlateCalc] = useState<{
    exerciseId: string;
    setId: string;
  } | null>(null);

  const [isFinishing, setIsFinishing] = useState(false);
  const [showWorkoutMenu, setShowWorkoutMenu] = useState(false);
  const [showReorderModal, setShowReorderModal] = useState(false);
  const [showDurationModal, setShowDurationModal] = useState(false);
  const [durationModalSafetyMode, setDurationModalSafetyMode] = useState(false);
  const [menuActiveExercise, setMenuActiveExercise] = useState<ActiveExercise | null>(null);
  const [editingNoteExId, setEditingNoteExId] = useState<string | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [selectedDetailExercise, setSelectedDetailExercise] = useState<Exercise | null>(null);
  const [warmupModalExercise, setWarmupModalExercise] = useState<ActiveExercise | null>(null);
  const [supersetModalExerciseId, setSupersetModalExerciseId] = useState<string | null>(null);
  const [supersetNextUpCue, setSupersetNextUpCue] = useState<string | null>(null);

  // Set Options / Fast 1-Tap RPE Modal
  const [setOptionsModal, setSetOptionsModal] = useState<{
    activeExerciseId: string;
    exerciseName: string;
    set: WorkoutSet;
  } | null>(null);

  // PR Tracking & Historical baseline cache
  const [exerciseWorkouts, setExerciseWorkouts] = useState<Record<string, Workout[]>>({});
  const [exerciseScopes, setExerciseScopes] = useState<
    Record<string, ExerciseGymScope | undefined>
  >({});
  const [prCelebrationEvent, setPrCelebrationEvent] = useState<PRCelebrationEvent | null>(null);
  const { t } = useI18n();
  const [pendingSetUndo, setPendingSetUndo] = useState<PendingSetUndo | null>(null);

  const supersetMetaMap = useMemo(() => {
    return getSupersetMetadata(activeWorkout?.exercises || [], t);
  }, [activeWorkout?.exercises, t]);

  // Latest workout data for callbacks that must keep a stable identity so the
  // memoized exercise cards only re-render when their own data changes.
  const activeWorkoutRef = useRef(activeWorkout);
  const supersetMetaMapRef = useRef(supersetMetaMap);
  useEffect(() => {
    activeWorkoutRef.current = activeWorkout;
    supersetMetaMapRef.current = supersetMetaMap;
  }, [activeWorkout, supersetMetaMap]);

  const supersetModalExercises = useMemo(() => {
    return (activeWorkout?.exercises || []).map(e => ({
      id: e.id,
      name: e.exercise?.name || t('logger.exerciseFallback'),
      category: e.exercise?.category,
      equipment: e.exercise?.equipment,
      supersetId: e.supersetId,
      setsCount: e.sets.length,
    }));
  }, [activeWorkout?.exercises, t]);

  // Ids whose history is being fetched. A request must survive later edits to the workout, or a
  // slow load (e.g. right after a large import) is cancelled by every set change and never lands.
  const historyInFlightRef = useRef<Set<string>>(new Set());
  const isUnmountedRef = useRef(false);
  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (!activeWorkout) return;
    const missingIds = Array.from(new Set(activeWorkout.exercises.map(ex => ex.exerciseId))).filter(
      id => !(id in exerciseWorkouts) && !historyInFlightRef.current.has(id),
    );

    if (missingIds.length === 0) return;

    missingIds.forEach(id => historyInFlightRef.current.add(id));
    Promise.all([
      getCompletedWorkoutsForExercises(missingIds),
      Promise.all(missingIds.map(id => getExerciseGymScope(id))),
    ])
      .then(([workoutsByEx, scopes]) => {
        if (isUnmountedRef.current) return;
        setExerciseWorkouts(prev => ({
          ...prev,
          ...workoutsByEx,
        }));
        setExerciseScopes(prev => {
          const next = { ...prev };
          missingIds.forEach((id, idx) => {
            next[id] = scopes[idx] || undefined;
          });
          return next;
        });
      })
      .catch(error => {
        // Leave the ids unloaded so the next change to the workout retries; ranking stays off
        // for them meanwhile instead of treating a failed load as an empty history.
        reportError(error, { scope: 'activeWorkout.pr-history' });
      })
      .finally(() => {
        missingIds.forEach(id => historyInFlightRef.current.delete(id));
      });
    // Keyed to the exercise list identity; scopes are merged incrementally and must not reload per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkout?.exercises]);

  // Prior records are indexed once per loaded history, so re-ranking after each set change only
  // looks at this workout's sets instead of rescanning every past workout.
  const activeWorkoutId = activeWorkout?.id;
  const priorRecordIndex = useMemo(
    () => buildActiveWorkoutRecordIndex(exerciseWorkouts, activeWorkoutId),
    // oneRmFormula: the index stores prior 1RM estimates, which must use the formula the sets are ranked with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [exerciseWorkouts, activeWorkoutId, oneRmFormula],
  );

  const prSummary = useMemo(() => {
    if (!activeWorkout) return null;
    return evaluateActiveWorkoutPRs(
      activeWorkout,
      exerciseWorkouts,
      priorRecordIndex,
      gyms,
      gymTrackingEnabled,
      exerciseScopes,
    );
    // oneRmFormula: this workout's own sets are estimated here, so it must re-rank on a change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeWorkout,
    exerciseWorkouts,
    priorRecordIndex,
    gyms,
    gymTrackingEnabled,
    exerciseScopes,
    oneRmFormula,
  ]);

  const previousCompletedSetIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!activeWorkout) {
      previousCompletedSetIdsRef.current = null;
      return;
    }

    const currentCompleted = getCompletedSetIds(activeWorkout.exercises);

    if (previousCompletedSetIdsRef.current === null) {
      // Seed initial set IDs without firing haptics (e.g. initial mount or resume)
      previousCompletedSetIdsRef.current = currentCompleted;
      return;
    }

    for (const setId of currentCompleted) {
      if (!previousCompletedSetIdsRef.current.has(setId)) {
        const pr = prSummary?.setPRs.get(setId);
        // Only a new best celebrates; 2nd and 3rd place keep their badge quietly.
        if (pr?.primary?.rank === 1) {
          bestEffortHaptic(() =>
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
          );
          for (const ex of activeWorkout.exercises) {
            const foundSet = ex.sets.find(s => s.id === setId);
            if (foundSet) {
              setPrCelebrationEvent({
                exerciseName: ex.exercise?.name || t('logger.exerciseFallback'),
                exerciseId: ex.exerciseId,
                weightKg: foundSet.weightKg,
                reps: foundSet.reps,
                achievement: pr.primary,
                secondaryCount: Math.max(0, pr.achievements.length - 1),
              });
              break;
            }
          }
        }
      }
    }

    previousCompletedSetIdsRef.current = currentCompleted;
  }, [activeWorkout, prSummary, t]);

  // One stopwatch at a time, held by the workout provider so it survives minimizing the logger.
  // The ref lets two quick presses in one frame see each other's result.
  const activeStopwatchRef = useRef<SetStopwatch | null>(activeStopwatch);
  activeStopwatchRef.current = activeStopwatch;

  const handleToggleStopwatch = useCallback(
    (exerciseId: string, setId: string) => {
      const result = toggleStopwatch(
        activeStopwatchRef.current,
        { exerciseId, setId },
        Date.now(),
        activeWorkoutRef.current?.exercises ?? [],
      );
      activeStopwatchRef.current = result.stopwatch;
      setActiveStopwatch(result.stopwatch);
      if (result.write) {
        updateSet(result.write.exerciseId, result.write.setId, {
          durationSeconds: result.write.durationSeconds,
        });
      }
    },
    [updateSet, setActiveStopwatch],
  );

  const handleToggleSetWithHaptics = useCallback(
    (exerciseId: string, setId: string) => {
      const workout = activeWorkoutRef.current;
      const currentEx = workout?.exercises.find(e => e.id === exerciseId);
      const targetSet = currentEx?.sets.find(s => s.id === setId);
      const isBecomingCompleted = targetSet ? !targetSet.isCompleted : false;

      const stopped = stopForCompletion(activeStopwatchRef.current, exerciseId, setId, Date.now());
      if (stopped.stopwatch !== activeStopwatchRef.current) {
        activeStopwatchRef.current = stopped.stopwatch;
        setActiveStopwatch(stopped.stopwatch);
      }
      if (stopped.write) {
        updateSet(stopped.write.exerciseId, stopped.write.setId, {
          durationSeconds: stopped.write.durationSeconds,
        });
      }
      toggleSetComplete(exerciseId, setId);

      if (isBecomingCompleted && currentEx?.supersetId && workout) {
        const nextTarget = resolveNextSupersetTarget(workout, exerciseId, setId, t);
        if (nextTarget && !nextTarget.isRoundComplete) {
          setExerciseExpanded(nextTarget.nextExerciseId, true);
          const meta = supersetMetaMapRef.current.get(exerciseId);
          const groupLabel = meta?.label || t('logger.superset.fallback');
          setSupersetNextUpCue(
            t('logger.nextUpCue', {
              group: groupLabel,
              name: nextTarget.nextExerciseName,
              n: nextTarget.nextSetNumber,
            }),
          );
        } else {
          setSupersetNextUpCue(null);
        }
      } else if (!isBecomingCompleted) {
        setSupersetNextUpCue(null);
      }
    },
    [toggleSetComplete, setExerciseExpanded, updateSet, setActiveStopwatch, t],
  );

  const handleApplyPreviousStats = useCallback(
    (exerciseId: string, set: WorkoutSet, targetReps?: string) => {
      if (set.isCompleted) return;
      if (set.previousWeightKg === undefined && set.previousReps === undefined) return;
      if (Platform.OS !== 'web') {
        bestEffortHaptic(() => Haptics.selectionAsync());
      }
      const fallbackReps = parseInt(targetReps || '10', 10) || 10;
      const applied = applyPreviousSetStats(set, fallbackReps);
      updateSet(exerciseId, set.id, {
        weightKg: applied.weightKg,
        reps: applied.reps,
        isWeightEdited: true,
      });
    },
    [updateSet],
  );

  // Handle hardware back press on Android to minimize instead of exiting
  useEffect(() => {
    const onBackPress = () => {
      minimizeWorkout();
      return true;
    };
    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [minimizeWorkout]);

  useEffect(() => {
    if (!gymTrackingEnabled) {
      setShowGymPicker(false);
    }
  }, [gymTrackingEnabled]);

  const keyboardHeightRef = useRef(0);
  const activeInputRef = useRef<any>(null);
  const currentScrollY = useRef(0);
  const scrollRef = useRef<ScrollView>(null);

  const ensureInputVisible = useCallback(() => {
    const node = activeInputRef.current;
    if (!node || !scrollRef.current) return;

    if (typeof node.measureInWindow === 'function') {
      node.measureInWindow((_x: number, y: number, _width: number, height: number) => {
        if (typeof y !== 'number' || isNaN(y)) return;
        const windowHeight = Dimensions.get('window').height;
        const kbH = keyboardHeightRef.current > 0 ? keyboardHeightRef.current : 280;
        // Visible bottom boundary of the view above the keyboard
        const safeBottom = windowHeight - kbH - 24;
        const inputBottom = y + height;

        // ONLY scroll if the input is actually obscured by or colliding with the keyboard
        if (inputBottom > safeBottom) {
          const distanceNeeded = inputBottom - safeBottom + 36;
          const nextY = Math.max(0, currentScrollY.current + distanceNeeded);
          scrollRef.current?.scrollTo({ y: nextY, animated: true });
        }
      });
    }
  }, []);

  const handleInputFocus = useCallback(
    (event: any, inputRef?: React.RefObject<any>) => {
      activeInputRef.current = inputRef?.current || event?.target;
      setTimeout(ensureInputVisible, 120);
    },
    [ensureInputVisible],
  );

  useEffect(() => {
    const onShow = (e: any) => {
      const h = e.endCoordinates ? e.endCoordinates.height : 0;
      setKeyboardHeight(h);
      keyboardHeightRef.current = h;
      ensureInputVisible();
    };

    const onHide = () => {
      setKeyboardHeight(0);
      keyboardHeightRef.current = 0;
    };

    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      onShow,
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      onHide,
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [ensureInputVisible]);

  // Memoize live volume and completed sets counts to prevent recomputation on 1-second clock ticks
  const { liveVolume, completedSetsCount, totalSetsCount } = useMemo(
    () => computeLiveSetStats(activeWorkout?.exercises ?? []),
    [activeWorkout?.exercises],
  );

  /** The unit one library exercise is logged in: its override, else the app unit. */
  const unitOf = (libraryExerciseId: string) =>
    unitForExercise(libraryExerciseId, exerciseUnits, unit);
  const unitOfActive = (activeExerciseId: string | undefined) => {
    const target = (activeWorkout?.exercises ?? []).find(e => e.id === activeExerciseId);
    return target ? unitOf(target.exerciseId) : unit;
  };

  const displayedActiveGym = resolveDisplayedActiveGym(activeGym, gyms, activeWorkout?.gymId);

  const menuExerciseIndex = menuActiveExercise
    ? (activeWorkout?.exercises ?? []).findIndex(exercise => exercise.id === menuActiveExercise.id)
    : -1;

  const handleAddQuickWarmup = (activeEx: ActiveExercise) => {
    const unit = unitOf(activeEx.exerciseId);
    const defaultBar = getDefaultBarWeight(
      activeEx.exercise?.equipment,
      activeEx.exercise?.category,
      unit,
    );

    let targetWorkingWeight: number;
    const workingSet = activeEx.sets.find(s => s.type !== 'warmup' && s.weightKg > 0);
    if (workingSet) {
      targetWorkingWeight = workingSet.weightKg;
    } else {
      const ghostSet = activeEx.sets.find(s => (s.previousWeightKg || 0) > 0);
      targetWorkingWeight =
        ghostSet?.previousWeightKg ||
        (defaultBar > 0 ? (unit === 'lb' ? displayToKg(135, 'lb') : 60) : 0);
    }

    const inc = getDefaultIncrement(unit);
    const displayWorking = kgToDisplay(targetWorkingWeight, unit);
    const displayWarmup = Math.max(roundToIncrement(displayWorking * 0.5, inc), defaultBar);
    const warmupWeightKg = displayToKg(displayWarmup, unit);

    insertWarmupSets(activeEx.id, [{ weightKg: warmupWeightKg, reps: 8 }], false);

    if (Platform.OS !== 'web') {
      bestEffortHaptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
    }
  };

  const handleMoveExercise = (activeExerciseId: string, direction: -1 | 1) => {
    if (Platform.OS !== 'web') {
      bestEffortHaptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    moveExercise(activeExerciseId, direction);
  };

  const handleMoveExerciseToIndex = (activeExerciseId: string, targetIndex: number) => {
    if (Platform.OS !== 'web') {
      bestEffortHaptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    moveExerciseToIndex(activeExerciseId, targetIndex);
  };

  const handleExpandAll = () => {
    expandAllExercises();
    setShowWorkoutMenu(false);
  };

  const handleCollapseAll = () => {
    collapseAllExercises();
    setShowWorkoutMenu(false);
  };

  const handleFinish = async () => {
    if (isFinishing || !activeWorkout) return;

    if (completedSetsCount === 0) {
      const shouldFinish = await confirm({
        title: t('logger.finishConfirm.title'),
        message: t('logger.finishConfirm.message'),
        confirmLabel: t('logger.finish'),
        cancelLabel: t('logger.keepLifting'),
      });
      if (!shouldFinish) return;
    }

    if (isExcessiveDuration(computeElapsedSeconds(activeWorkout.startTime, Date.now()))) {
      setDurationModalSafetyMode(true);
      setShowDurationModal(true);
      return;
    }

    await handleExecuteFinish();
  };

  const handleExecuteFinish = async (durationOverride?: number) => {
    setIsFinishing(true);
    try {
      const summary = await finishWorkout(durationOverride);
      if (summary) {
        onFinish(summary);
      } else {
        await notify({
          title: t('logger.saveFailed.title'),
          message: t('logger.saveFailed.message'),
        });
      }
    } catch (e: unknown) {
      await notify({
        title: t('logger.saveError.title'),
        message: errorMessage(e) || t('logger.saveError.message'),
      });
    } finally {
      setIsFinishing(false);
    }
  };

  const handleDiscard = async () => {
    setShowWorkoutMenu(false);
    if (isFinishing) return;
    const shouldDiscard = await confirm({
      title: t('logger.discardConfirm.title'),
      message: t('logger.discardConfirm.message'),
      confirmLabel: t('logger.discardConfirm.confirm'),
      cancelLabel: t('logger.keepLifting'),
      destructive: true,
    });
    if (shouldDiscard) {
      cancelWorkout();
    }
  };

  const handleGymSelect = async (gymId: string) => {
    try {
      await setActiveGym(gymId);
    } catch (error: unknown) {
      await notify({
        title: t('logger.gymError.title'),
        message: errorMessage(error) || t('logger.gymError.message'),
      });
      throw error;
    }
  };

  // Open the instant Set Options / 1-Tap RPE modal
  const openSetOptions = useCallback(
    (activeExerciseId: string, exerciseName: string, set: WorkoutSet) => {
      setSetOptionsModal({
        activeExerciseId,
        exerciseName,
        set,
      });
    },
    [],
  );

  const handleSelectSetType = (type: SetType) => {
    if (!setOptionsModal) return;
    const modalEx = activeWorkout?.exercises.find(e => e.id === setOptionsModal.activeExerciseId);
    const setIdx = modalEx?.sets.findIndex(s => s.id === setOptionsModal.set.id) ?? -1;
    // Find the previous working set (ignoring warmups and unweighted sets)
    const prevWorkingSet = findPreviousWorkingSet(modalEx?.sets ?? [], setIdx);

    let updatedWeightKg = setOptionsModal.set.weightKg;
    let isWeightEdited = setOptionsModal.set.isWeightEdited;

    const unit = unitOfActive(setOptionsModal.activeExerciseId);
    if (
      type === 'drop' &&
      (!updatedWeightKg || !isWeightEdited) &&
      prevWorkingSet &&
      prevWorkingSet.weightKg > 0
    ) {
      const inc = getDefaultIncrement(unit);
      const prevDisp = kgToDisplay(prevWorkingSet.weightKg, unit);
      updatedWeightKg = displayToKg(roundToIncrement(prevDisp * 0.8, inc), unit);
      isWeightEdited = true;
    }

    updateSet(setOptionsModal.activeExerciseId, setOptionsModal.set.id, {
      type,
      ...(type === 'drop' && updatedWeightKg !== setOptionsModal.set.weightKg
        ? { weightKg: updatedWeightKg, isWeightEdited: true }
        : {}),
    });
    setSetOptionsModal(prev =>
      prev
        ? {
            ...prev,
            set: {
              ...prev.set,
              type,
              weightKg: updatedWeightKg,
              isWeightEdited,
            },
          }
        : null,
    );
  };

  const handleSelectRpe = (rpe: number | null) => {
    if (!setOptionsModal) return;
    const updatedRpe = rpe ?? undefined;
    updateSet(setOptionsModal.activeExerciseId, setOptionsModal.set.id, { rpe: updatedRpe });
    setSetOptionsModal(prev => (prev ? { ...prev, set: { ...prev.set, rpe: updatedRpe } } : null));
  };

  const handleSetOptionsMoveSet = (direction: -1 | 1) => {
    if (!setOptionsModal) return;
    if (Platform.OS !== 'web') {
      bestEffortHaptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
    }
    moveSet(setOptionsModal.activeExerciseId, setOptionsModal.set.id, direction);
  };

  const handleSetOptionsDropWeight = (weightKg: number) => {
    if (!setOptionsModal) return;
    updateSet(setOptionsModal.activeExerciseId, setOptionsModal.set.id, {
      weightKg,
      isWeightEdited: true,
    });
    setSetOptionsModal(prev =>
      prev
        ? {
            ...prev,
            set: { ...prev.set, weightKg, isWeightEdited: true },
          }
        : null,
    );
  };

  // Both the swipe and the set menu delete through here; a newer delete replaces the pending undo.
  const handleRemoveSet = useCallback(
    (exerciseId: string, setId: string) => {
      const removed = removeSet(exerciseId, setId);
      setPendingSetUndo(prev => pendingSetUndoAfterDelete(prev, removed));
    },
    [removeSet],
  );

  const handleUndoRemoveSet = () => {
    if (pendingSetUndo) {
      const { removed } = pendingSetUndo;
      // A set that was completed before its delete is not newly completed: no second celebration.
      if (removed.set.isCompleted) previousCompletedSetIdsRef.current?.add(removed.set.id);
      restoreSet(removed);
    }
    setPendingSetUndo(null);
  };

  const handleSetOptionsPlateCalculator = () => {
    if (!setOptionsModal) return;
    setPlateCalcWeight(setOptionsModal.set.weightKg || 60);
    setActiveSetForPlateCalc({
      exerciseId: setOptionsModal.activeExerciseId,
      setId: setOptionsModal.set.id,
    });
    setSetOptionsModal(null);
  };

  const handleSetOptionsDelete = () => {
    if (!setOptionsModal) return;
    handleRemoveSet(setOptionsModal.activeExerciseId, setOptionsModal.set.id);
    setSetOptionsModal(null);
  };

  const handleMenuViewDetails = () => {
    if (menuActiveExercise?.exercise) {
      setSelectedDetailExercise(menuActiveExercise.exercise);
    }
    setMenuActiveExercise(null);
  };

  const handleMenuMoveUp = () => {
    if (!menuActiveExercise) return;
    if (Platform.OS !== 'web') {
      bestEffortHaptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    moveExercise(menuActiveExercise.id, -1);
    setMenuActiveExercise(null);
  };

  const handleMenuMoveDown = () => {
    if (!menuActiveExercise) return;
    if (Platform.OS !== 'web') {
      bestEffortHaptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    moveExercise(menuActiveExercise.id, 1);
    setMenuActiveExercise(null);
  };

  const handleMenuReorderAll = () => {
    setMenuActiveExercise(null);
    setShowReorderModal(true);
  };

  const handleMenuSwap = () => {
    if (!menuActiveExercise) return;
    setSwapExerciseId(menuActiveExercise.id);
    setMenuActiveExercise(null);
    setShowExercisePicker(true);
  };

  const handleMenuSetRestTimer = () => {
    if (!menuActiveExercise) return;
    const ex = menuActiveExercise;
    setMenuActiveExercise(null);
    setRestWheelActiveExercise(ex);
  };

  const handleMenuChangeTrackingType = () => {
    if (!menuActiveExercise) return;
    const ex = menuActiveExercise;
    setMenuActiveExercise(null);
    setTrackingTypeExercise(ex);
  };

  const handleMenuChangeWeightUnit = () => {
    if (!menuActiveExercise) return;
    const ex = menuActiveExercise;
    setMenuActiveExercise(null);
    setUnitSheetExercise(ex);
  };

  const handleApplyOverload = useCallback(
    (activeEx: ActiveExercise, suggestion: OverloadSuggestion) => {
      if (Platform.OS !== 'web') {
        bestEffortHaptic(() => Haptics.selectionAsync());
      }
      for (const set of activeEx.sets) {
        if (!isOverloadFillTarget(set)) continue;
        updateSet(activeEx.id, set.id, {
          weightKg: suggestion.weightKg,
          reps: suggestion.reps,
          isWeightEdited: true,
        });
      }
    },
    [updateSet],
  );

  const handleExplainOverload = useCallback(
    (label: string, suggestion: OverloadSuggestion) =>
      void notify({
        title: t('logger.overload.nextTarget', { label }),
        message: suggestion.reason,
      }),
    [notify, t],
  );

  const handleMenuPlateCalculator = () => {
    if (!menuActiveExercise) return;
    const firstSet = menuActiveExercise.sets[0];
    setPlateCalcWeight(firstSet?.weightKg || 60);
    setActiveSetForPlateCalc({
      exerciseId: menuActiveExercise.id,
      setId: firstSet?.id || '',
    });
    setMenuActiveExercise(null);
  };

  const handleMenuQuickWarmup = () => {
    if (!menuActiveExercise) return;
    const ex = menuActiveExercise;
    setMenuActiveExercise(null);
    handleAddQuickWarmup(ex);
  };

  const handleMenuWarmupCalculator = () => {
    if (!menuActiveExercise) return;
    const ex = menuActiveExercise;
    setMenuActiveExercise(null);
    setWarmupModalExercise(ex);
  };

  const handleMenuEditSuperset = () => {
    if (!menuActiveExercise) return;
    const exId = menuActiveExercise.id;
    setMenuActiveExercise(null);
    setSupersetModalExerciseId(exId);
  };

  const handleMenuUngroupSuperset = () => {
    if (!menuActiveExercise) return;
    unlinkSuperset(menuActiveExercise.id);
    setMenuActiveExercise(null);
  };

  const handleMenuEditNote = () => {
    if (!menuActiveExercise) return;
    setEditingNoteExId(menuActiveExercise.id);
    setExerciseExpanded(menuActiveExercise.id, true);
    setMenuActiveExercise(null);
  };

  const handleMenuEditPinnedNote = () => {
    if (!menuActiveExercise) return;
    setPinnedNoteExercise(menuActiveExercise);
    setMenuActiveExercise(null);
  };

  const handleMenuRemoveExercise = async () => {
    if (!menuActiveExercise) return;
    const targetId = menuActiveExercise.id;
    setMenuActiveExercise(null);
    const shouldRemove = await confirm({
      title: t('logger.removeExercise.title'),
      message: t('logger.removeExercise.message'),
      confirmLabel: t('logger.removeExercise.confirm'),
      cancelLabel: t('logger.removeExercise.keep'),
      destructive: true,
    });
    if (shouldRemove) {
      removeExerciseFromWorkout(targetId);
    }
  };

  const floatingOffset = floatingBaseOffset(keyboardHeight);

  return {
    activeWorkout,
    header: {
      workoutName: activeWorkout?.name ?? '',
      gymName: displayedActiveGym?.name ?? null,
      showGym: gymTrackingEnabled && !!displayedActiveGym,
      isDeload: activeWorkout?.isDeload === true,
      isFinishing,
      unit,
      liveVolume,
      completedSetsCount,
      totalSetsCount,
      topInset: insets.top,
      onMinimize: minimizeWorkout,
      onOpenMenu: () => setShowWorkoutMenu(true),
      onFinish: handleFinish,
      onOpenDuration: () => {
        setDurationModalSafetyMode(false);
        setShowDurationModal(true);
      },
    },
    stream: {
      exercises: activeWorkout?.exercises ?? [],
      supersetMetaMap,
      expandedExercises,
      editingNoteExId,
      unit,
      exerciseUnits,
      showRpeColumn,
      gymTrackingEnabled,
      prSummary,
      keyboardHeight,
      scrollRef,
      overloadEnabled,
      isDeload: activeWorkout?.isDeload === true,
      stickyNotes,
      activeStopwatch,
      onApplyOverload: handleApplyOverload,
      onExplainOverload: handleExplainOverload,
      onScroll: (event: any) => {
        currentScrollY.current = event.nativeEvent.contentOffset.y;
      },
      onAddExercise: () => {
        setSwapExerciseId(null);
        setShowExercisePicker(true);
      },
      onOpenSupersetEditor: setSupersetModalExerciseId,
      cardHandlers: {
        onToggleExpanded: toggleExerciseExpanded,
        onCommitNotes: updateExerciseNotes,
        onOpenDetail: setSelectedDetailExercise,
        onOpenMenu: setMenuActiveExercise,
        onOpenRestWheel: setRestWheelActiveExercise,
        onStartEditingNote: setEditingNoteExId,
        onUpdateSet: updateSet,
        onRemoveSet: handleRemoveSet,
        onAddSet: addSet,
        onToggleSet: handleToggleSetWithHaptics,
        onApplyPrevious: handleApplyPreviousStats,
        onOpenSetOptions: openSetOptions,
        onInputFocus: handleInputFocus,
        onToggleStopwatch: handleToggleStopwatch,
      },
    },
    overlays: {
      isRestTimerActive,
      nextUpCue: supersetNextUpCue,
      bottomOffset: floatingOffset,
      prCelebrationEvent,
      unit: prCelebrationEvent?.exerciseId ? unitOf(prCelebrationEvent.exerciseId) : unit,
      onDismissNextUpCue: () => setSupersetNextUpCue(null),
      onDismissPR: () => setPrCelebrationEvent(null),
      setUndo: {
        visible: pendingSetUndo !== null,
        toastKey: pendingSetUndo?.key ?? 0,
        message: t('logger.setDeleted', { n: pendingSetUndo?.setNumber ?? 0 }),
        actionLabel: t('common.undo'),
        // Above the rest overlay (which sits at `bottomOffset`) only while it is on screen.
        bottomOffset: undoToastOffset(floatingOffset, {
          visible: isRestTimerActive,
          height: restOverlayHeight(!!supersetNextUpCue),
          gap: REST_OVERLAY_GAP,
        }),
        onUndo: handleUndoRemoveSet,
        onExpire: () => setPendingSetUndo(null),
      },
    },
    modals: {
      warmup: {
        visible: warmupModalExercise !== null,
        activeExercise: warmupModalExercise,
        unit: warmupModalExercise ? unitOf(warmupModalExercise.exerciseId) : unit,
        onClose: () => setWarmupModalExercise(null),
        onApplyWarmupSets: (
          warmupSets: { weightKg: number; reps: number }[],
          replaceExisting: boolean,
        ) => {
          if (warmupModalExercise) {
            insertWarmupSets(warmupModalExercise.id, warmupSets, replaceExisting);
            setWarmupModalExercise(null);
          }
        },
      },
      superset: {
        visible: supersetModalExerciseId !== null,
        currentExerciseId: supersetModalExerciseId,
        exercises: supersetModalExercises,
        onClose: () => setSupersetModalExerciseId(null),
        onSaveSuperset: (selectedIds: string[]) => {
          setSupersetGroup(selectedIds);
          setSupersetModalExerciseId(null);
        },
        onUngroupSuperset: (exId: string) => {
          unlinkSuperset(exId);
          setSupersetModalExerciseId(null);
        },
      },
      exercisePicker: {
        visible: showExercisePicker,
        title: swapExerciseId ? t('logger.exerciseMenu.swap') : undefined,
        multiSelect: swapExerciseId === null,
        onClose: () => {
          setShowExercisePicker(false);
          setSwapExerciseId(null);
        },
        onSelectExercise: (ex: Exercise) => {
          if (swapExerciseId) {
            swapExercise(swapExerciseId, ex);
            setSwapExerciseId(null);
          } else {
            addExerciseToWorkout(ex);
          }
        },
        onSelectMultiple: (exs: Exercise[]) => {
          if (swapExerciseId === null) {
            addExercisesToWorkout(exs);
          }
        },
      },
      detail: {
        visible: selectedDetailExercise !== null,
        exercise: selectedDetailExercise,
        currentGym: displayedActiveGym,
        onClose: () => setSelectedDetailExercise(null),
      },
      gymPicker: {
        visible: gymTrackingEnabled && showGymPicker,
        gyms,
        selectedGymId: displayedActiveGym?.id,
        title: t('logger.gymPicker.title'),
        description: t('logger.gymPicker.description'),
        onSelect: handleGymSelect,
        onClose: () => setShowGymPicker(false),
      },
      plateCalculator: {
        visible: plateCalcWeight !== null,
        initialWeight: plateCalcWeight || 60,
        unit: unitOfActive(activeSetForPlateCalc?.exerciseId),
        onClose: () => {
          setPlateCalcWeight(null);
          setActiveSetForPlateCalc(null);
        },
        onApply: (w: number) => {
          if (activeSetForPlateCalc) {
            updateSet(activeSetForPlateCalc.exerciseId, activeSetForPlateCalc.setId, {
              weightKg: w,
              isWeightEdited: true,
            });
          }
        },
      },
      restWheel: {
        visible: restWheelActiveExercise !== null,
        initialSeconds: restWheelActiveExercise?.restTimerSeconds ?? 0,
        exerciseName: restWheelActiveExercise?.exercise?.name,
        onClose: () => setRestWheelActiveExercise(null),
        onSave: (seconds: number) => {
          if (restWheelActiveExercise) {
            updateExerciseRestTimer(restWheelActiveExercise.id, seconds);
          }
        },
      },
      trackingType: {
        visible: trackingTypeExercise !== null,
        exerciseName: trackingTypeExercise?.exercise?.name,
        selectedType: getTrackingType(trackingTypeExercise ?? undefined),
        onSelect: (type: TrackingType) => {
          if (!trackingTypeExercise) return;
          setExerciseTrackingType(trackingTypeExercise.id, type);
          saveExerciseTrackingType(trackingTypeExercise.exerciseId, type).catch(() => {});
        },
        onClose: () => setTrackingTypeExercise(null),
      },
      exerciseUnit: {
        visible: unitSheetExercise !== null,
        exerciseId: unitSheetExercise?.exerciseId ?? '',
        exerciseName: unitSheetExercise?.exercise?.name,
        exerciseUnits,
        appUnit: unit,
        onSelect: (choice: WeightUnit | null) => {
          if (!unitSheetExercise) return;
          setExerciseUnit(unitSheetExercise.exerciseId, choice).catch(() => {});
        },
        onClose: () => setUnitSheetExercise(null),
      },
      pinnedNote: {
        visible: pinnedNoteExercise !== null,
        exerciseName: pinnedNoteExercise?.exercise?.name,
        note: pinnedNoteExercise ? (stickyNotes[pinnedNoteExercise.exerciseId] ?? '') : '',
        onSave: (text: string) => {
          if (!pinnedNoteExercise) return;
          setStickyNote(pinnedNoteExercise.exerciseId, text).catch(() => {});
        },
        onClose: () => setPinnedNoteExercise(null),
      },
      setOptions: {
        target: setOptionsModal,
        exercises: activeWorkout?.exercises ?? [],
        prSummary,
        unit: unitOfActive(setOptionsModal?.activeExerciseId),
        bottomInset: insets.bottom,
        onClose: () => setSetOptionsModal(null),
        onSelectType: handleSelectSetType,
        onSelectRpe: handleSelectRpe,
        onMoveSet: handleSetOptionsMoveSet,
        onSetDropWeight: handleSetOptionsDropWeight,
        onOpenPlateCalculator: handleSetOptionsPlateCalculator,
        onDeleteSet: handleSetOptionsDelete,
      },
      exerciseMenu: {
        exercise: menuActiveExercise,
        exerciseIndex: menuExerciseIndex,
        exerciseCount: activeWorkout?.exercises.length ?? 0,
        bottomInset: insets.bottom,
        trackingTypesEnabled,
        trackingTypeLabel: trackingTypeLabel(getTrackingType(menuActiveExercise ?? undefined), t),
        hasLoad: countsLoad(getTrackingType(menuActiveExercise ?? undefined)),
        weightUnit: menuActiveExercise ? unitOf(menuActiveExercise.exerciseId) : unit,
        onClose: () => setMenuActiveExercise(null),
        onViewDetails: handleMenuViewDetails,
        onMoveUp: handleMenuMoveUp,
        onMoveDown: handleMenuMoveDown,
        onReorderAll: handleMenuReorderAll,
        onSwap: handleMenuSwap,
        onSetRestTimer: handleMenuSetRestTimer,
        onChangeTrackingType: handleMenuChangeTrackingType,
        onChangeWeightUnit: handleMenuChangeWeightUnit,
        onOpenPlateCalculator: handleMenuPlateCalculator,
        onQuickWarmup: handleMenuQuickWarmup,
        onWarmupCalculator: handleMenuWarmupCalculator,
        onEditSuperset: handleMenuEditSuperset,
        onUngroupSuperset: handleMenuUngroupSuperset,
        onEditNote: handleMenuEditNote,
        onEditPinnedNote: handleMenuEditPinnedNote,
        onRemoveExercise: handleMenuRemoveExercise,
      },
      workoutMenu: {
        visible: showWorkoutMenu,
        workoutName: activeWorkout?.name ?? '',
        gymTrackingEnabled,
        activeGymName: displayedActiveGym?.name ?? null,
        showRpeColumn,
        bottomInset: insets.bottom,
        onClose: () => setShowWorkoutMenu(false),
        onExpandAll: handleExpandAll,
        onCollapseAll: handleCollapseAll,
        onReorder: () => {
          setShowWorkoutMenu(false);
          setShowReorderModal(true);
        },
        onChangeGym: () => {
          setShowWorkoutMenu(false);
          setShowGymPicker(true);
        },
        onAdjustDuration: () => {
          setShowWorkoutMenu(false);
          setDurationModalSafetyMode(false);
          setShowDurationModal(true);
        },
        onToggleRpeColumn: () => {
          // The provider already notifies on a failed save; swallow the rethrow so the menu keeps working.
          saveShowRpeColumn(!showRpeColumn).catch(() => {});
          setShowWorkoutMenu(false);
        },
        onDiscard: handleDiscard,
      },
      duration: {
        visible: showDurationModal,
        initialDurationSeconds:
          showDurationModal && activeWorkout
            ? computeElapsedSeconds(activeWorkout.startTime, Date.now())
            : 0,
        workout: activeWorkout,
        showSafetyPrompt: durationModalSafetyMode,
        onSave: (newSeconds: number) => {
          setShowDurationModal(false);
          if (durationModalSafetyMode) {
            setDurationModalSafetyMode(false);
            void handleExecuteFinish(newSeconds);
          } else {
            updateWorkoutDuration(newSeconds);
          }
        },
        onClose: () => {
          setShowDurationModal(false);
          setDurationModalSafetyMode(false);
        },
      },
      reorder: {
        visible: showReorderModal,
        exercises: activeWorkout?.exercises ?? [],
        onMoveExercise: handleMoveExercise,
        onMoveExerciseToIndex: handleMoveExerciseToIndex,
        onClose: () => setShowReorderModal(false),
      },
    },
  };
}
