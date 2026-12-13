import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { ListPlus, Repeat, Share2, Trash2 } from 'lucide-react-native';
import * as Crypto from 'expo-crypto';
import { ActiveExercise, Routine, Workout, WorkoutHistorySummary } from '../../types';
import {
  deleteWorkout,
  getRoutineById,
  getRoutines,
  saveCompletedWorkout,
} from '../../database/db';
import { useWorkoutActions } from '../../context/WorkoutContext';
import { useSettings } from '../../context/SettingsContext';
import { useDialog } from '../../context/DialogContext';
import { useWorkoutHistory } from '../../hooks/useWorkoutHistory';
import { useOnTabBlur, useReloadOnActivate } from '../../hooks/useReloadOnActivate';
import { useI18n } from '../../i18n';
import { reportError } from '../../utils/errorReporting';
import { resolveInitialStartGymId, resolveRepeatSourceGym } from '../../workout/gym-session';
import { formatWeight, WeightUnit } from '../../utils/units';
import { SetPRResult } from '../../workout/pr';
import {
  buildPRDetailsNotification,
  buildRepeatExercises,
  computeHistoryTotals,
  filterHistory,
  historyEmptyCopy,
  resolveHistoryEmptyMessage,
  formatHistoryDate,
} from './historyLogic';
import {
  reducePendingDelete,
  releaseHiddenDeletes,
  withoutPending,
  type HiddenDelete,
  type PendingDeleteAction,
} from './pendingDelete';
import {
  buildRoutineDraftFromWorkout,
  type RoutineDraft,
} from '../../workout/routine-from-workout';
import { formatWorkoutShareText, shareLabels, shareNotice } from '../../workout/share-text';
import { shareText } from '../../utils/shareText';
import {
  buildMonthGrid,
  monthAfterSelectingDay,
  selectionAfterPaging,
  shiftMonth,
  weekdayOrder,
} from './calendarLogic';
import { fromDateKey, toDateKey } from '../../workout/body-weight';
import { existingRoutineFolders } from '../workout/workoutScreenLogic';
import { UserMessageError } from '../../utils/invariant';

export type HistoryViewMode = 'list' | 'calendar';

interface PendingRepeatWorkout {
  routine?: Routine;
  name: string;
  initialExercises: ActiveExercise[];
}

/**
 * ARCH-12: all state, derived data, effects, and handlers for the history screen.
 * The screen is left as composition of the props returned here.
 */
export function useHistoryController({ workoutUpdate = null }: { workoutUpdate?: Workout | null }) {
  const { startWorkout } = useWorkoutActions();
  const { unit, exerciseUnits, gymTrackingEnabled, weekStart } = useSettings();
  const { notify } = useDialog();
  const { t, tn, formatLocale } = useI18n();
  const {
    history: loadedHistory,
    gyms,
    loading,
    details: workoutDetails,
    prs: workoutPRs,
    loadingDetailId,
    reload: loadHistory,
    loadDetail,
    updateWorkout,
  } = useWorkoutHistory();

  const [selectedGymId, setSelectedGymId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<HistoryViewMode>('list');
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [shownMonth, setShownMonth] = useState(() => {
    const today = new Date();
    return { year: today.getFullYear(), monthIndex: today.getMonth() };
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [menuWorkout, setMenuWorkout] = useState<WorkoutHistorySummary | null>(null);
  const [editingWorkout, setEditingWorkout] = useState<Workout | null>(null);
  const [routineDraft, setRoutineDraft] = useState<RoutineDraft | null>(null);
  const [routineFolders, setRoutineFolders] = useState<string[]>([]);
  // The calendar's "today", refreshed when the tab is activated or the app returns to the
  // foreground, so it does not freeze while the tab stays mounted.
  const [todayKey, setTodayKey] = useState(() => toDateKey(new Date()));
  const refreshToday = () => setTodayKey(toDateKey(new Date()));
  useReloadOnActivate(refreshToday);
  const [pendingRepeat, setPendingRepeat] = useState<PendingRepeatWorkout | null>(null);

  // The ref is the source of truth so the reducer runs exactly once per action; the state mirrors
  // it for rendering. `hiddenDeletes` keeps a workout hidden from the toast's expiry until the
  // loaded history no longer has it (or, when the delete fails, until the delete has failed).
  const pendingDeleteRef = useRef<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [hiddenDeletes, setHiddenDeletes] = useState<HiddenDelete[]>([]);
  const mountedRef = useRef(true);
  const reloadRef = useRef(loadHistory);
  reloadRef.current = loadHistory;
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const failureMessageRef = useRef(t('history.deleteFailed'));
  failureMessageRef.current = t('history.deleteFailed');
  const titleRef = useRef(t('common.error'));
  titleRef.current = t('common.error');

  const commitDelete = useCallback(async (id: string) => {
    if (mountedRef.current) setHiddenDeletes(hidden => [...hidden, { id, deleted: false }]);
    let failed = false;
    try {
      await deleteWorkout(id);
    } catch (e) {
      failed = true;
      reportError(e, { scope: 'history.delete-workout' });
    }
    if (!mountedRef.current) return;
    // On success the row stays hidden until a loaded list no longer has it (see the release
    // effect below); on failure it is shown again.
    setHiddenDeletes(hidden =>
      failed
        ? hidden.filter(entry => entry.id !== id)
        : hidden.map(entry => (entry.id === id ? { id, deleted: true } : entry)),
    );
    await reloadRef.current();
    if (failed && mountedRef.current) {
      await notifyRef.current({ title: titleRef.current, message: failureMessageRef.current });
    }
  }, []);

  const dispatchPendingDelete = useCallback(
    (action: PendingDeleteAction) => {
      const { state, commitId } = reducePendingDelete({ id: pendingDeleteRef.current }, action);
      pendingDeleteRef.current = state.id;
      if (mountedRef.current) setPendingDeleteId(state.id);
      if (commitId) void commitDelete(commitId);
    },
    [commitDelete],
  );

  const flushPendingDelete = () => dispatchPendingDelete({ type: 'flush' });
  const flushRef = useRef(flushPendingDelete);
  flushRef.current = flushPendingDelete;

  useOnTabBlur(() => flushRef.current());
  const refreshTodayRef = useRef(refreshToday);
  refreshTodayRef.current = refreshToday;

  useEffect(() => {
    mountedRef.current = true;
    const subscription = AppState.addEventListener('change', status => {
      if (status === 'active') refreshTodayRef.current();
      else flushRef.current();
    });
    return () => {
      subscription.remove();
      mountedRef.current = false;
      flushRef.current();
    };
  }, []);

  useEffect(() => {
    setHiddenDeletes(hidden => releaseHiddenDeletes(hidden, loadedHistory));
  }, [loadedHistory, hiddenDeletes]);

  const history = useMemo(
    () =>
      hiddenDeletes.reduce(
        (rest, entry) => withoutPending(rest, entry.id),
        withoutPending(loadedHistory, pendingDeleteId),
      ),
    [loadedHistory, pendingDeleteId, hiddenDeletes],
  );

  useEffect(() => {
    if (!gymTrackingEnabled) {
      setSelectedGymId(null);
      return;
    }
    if (selectedGymId && !gyms.some(gym => gym.id === selectedGymId)) {
      setSelectedGymId(null);
    }
  }, [gymTrackingEnabled, gyms, selectedGymId]);

  useEffect(() => {
    if (!workoutUpdate) return;

    void updateWorkout(workoutUpdate);
    // updateWorkout is recreated per render but only refreshes the cache; keying on the incoming
    // workout avoids re-firing the effect on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workoutUpdate]);

  const filteredHistory = useMemo(
    () => filterHistory(history, { gymId: selectedGymId, query, dateKey: selectedDateKey }),
    [history, selectedGymId, query, selectedDateKey],
  );

  // Beads follow the gym and search filters but not the selected day, so other days stay visible.
  const calendarGrid = useMemo(() => {
    if (viewMode !== 'calendar') return [];
    const visible = filterHistory(history, { gymId: selectedGymId, query, dateKey: null });
    return buildMonthGrid(
      shownMonth.year,
      shownMonth.monthIndex,
      visible,
      weekStart,
      fromDateKey(todayKey),
    );
  }, [viewMode, history, selectedGymId, query, shownMonth, todayKey, weekStart]);

  const handleChangeViewMode = (mode: HistoryViewMode) => {
    setViewMode(mode);
    // The date filter is only visible in calendar mode, so leaving it must not leave a hidden filter.
    if (mode === 'list') setSelectedDateKey(null);
  };

  const handleSelectDay = (dateKey: string) => {
    const next = selectedDateKey === dateKey ? null : dateKey;
    setSelectedDateKey(next);
    // A padding day belongs to the neighbouring month, so selecting it turns the page.
    if (next) setShownMonth(current => monthAfterSelectingDay(current, next));
  };

  const handleShiftMonth = (delta: number) => {
    const next = shiftMonth(shownMonth.year, shownMonth.monthIndex, delta);
    setShownMonth(next);
    // A selected day the new grid does not show would be an invisible filter.
    setSelectedDateKey(current =>
      selectionAfterPaging(current, next.year, next.monthIndex, weekStart),
    );
  };

  const gymById = useMemo(() => new Map(gyms.map(gym => [gym.id, gym])), [gyms]);

  const { totalWorkouts, totalVolumeKg } = computeHistoryTotals(filteredHistory);

  const handleToggleExpand = async (workoutId: string) => {
    if (expandedId === workoutId) {
      setExpandedId(null);
      return;
    }

    setExpandedId(workoutId);
    await loadDetail(workoutId);
  };

  const handleDelete = (item: WorkoutHistorySummary) => {
    setExpandedId(null);
    setMenuWorkout(current => (current?.id === item.id ? null : current));
    setEditingWorkout(current => (current?.id === item.id ? null : current));
    dispatchPendingDelete({ type: 'request', id: item.id });
  };

  const handlePerformAgain = async (item: WorkoutHistorySummary) => {
    try {
      const detail = await loadDetail(item.id);
      if (!detail || !detail.exercises || detail.exercises.length === 0) {
        await notify({
          title: t('history.unavailableTitle'),
          message: t('history.performAgainUnavailable'),
        });
        return;
      }

      const sourceGym = resolveRepeatSourceGym(detail, gyms);
      const initialExercises = buildRepeatExercises(detail, sourceGym, Crypto.randomUUID);

      let routine: Routine | undefined;
      if (item.routineId) {
        const found = await getRoutineById(item.routineId);
        if (found) {
          routine = found;
        }
      }

      if (!gymTrackingEnabled) {
        await startWorkout(routine, item.name, initialExercises);
        return;
      }

      const repeat = { routine, name: item.name, initialExercises };
      // With a single gym there is nothing to choose, so start straight away.
      if (gyms.length <= 1) {
        await startWorkout(repeat.routine, repeat.name, repeat.initialExercises, {
          gymId: resolveInitialStartGymId(gyms),
        });
        return;
      }
      setPendingRepeat(repeat);
    } catch (e) {
      await notify({ title: t('common.error'), message: t('history.startFailed') });
    }
  };

  const handleSaveAsRoutine = async (item: WorkoutHistorySummary) => {
    try {
      const [detail, routines] = await Promise.all([
        loadDetail(item.id),
        // The folder list only fills the editor's picker, so a failed read must not block it.
        getRoutines().catch((e: unknown) => {
          reportError(e, { scope: 'history.save-as-routine-folders' });
          return [];
        }),
      ]);
      if (!detail) {
        await notify({ title: t('common.error'), message: t('history.saveAsRoutineFailed') });
        return;
      }
      setRoutineFolders(existingRoutineFolders(routines));
      setRoutineDraft(buildRoutineDraftFromWorkout(detail));
    } catch (e) {
      reportError(e, { scope: 'history.save-as-routine' });
      await notify({ title: t('common.error'), message: t('history.saveAsRoutineFailed') });
    }
  };

  const handleShare = async (item: WorkoutHistorySummary) => {
    try {
      const detail = await loadDetail(item.id);
      if (!detail) {
        await notify({ title: t('common.error'), message: t('history.shareFailed') });
        return;
      }
      const text = formatWorkoutShareText(
        detail,
        unit,
        formatHistoryDate(detail.startTime),
        shareLabels(t),
        t,
      );
      const notice = shareNotice(await shareText(text), t);
      if (notice) await notify(notice);
    } catch (e) {
      reportError(e, { scope: 'history.share' });
      await notify({ title: t('common.error'), message: t('history.shareFailed') });
    }
  };

  const handleStartRepeat = async (gymId: string) => {
    if (!pendingRepeat) return false;

    try {
      const started = await startWorkout(
        pendingRepeat.routine,
        pendingRepeat.name,
        pendingRepeat.initialExercises,
        { gymId },
      );
      if (started) setPendingRepeat(null);
      return started;
    } catch (e) {
      await notify({ title: t('common.error'), message: t('history.startFailed') });
      throw e;
    }
  };

  const handleSaveEditedWorkout = async (updated: Workout) => {
    try {
      if (!gyms.some(gym => gym.id === updated.gymId)) {
        throw new UserMessageError(t('history.unknownGym'));
      }
      await saveCompletedWorkout(updated);
      await updateWorkout(updated);
    } catch (e) {
      await notify({ title: t('common.error'), message: t('history.saveFailed') });
      throw e;
    }
  };

  const handleShowSetPR = (
    exerciseName: string,
    setNumber: number,
    setPR: SetPRResult,
    exerciseUnit: WeightUnit = unit,
  ) => {
    void notify(buildPRDetailsNotification(exerciseName, setNumber, setPR, exerciseUnit, t));
  };

  return {
    header: {
      subtitle:
        totalWorkouts > 0
          ? tn('history.summary', totalWorkouts, { volume: formatWeight(totalVolumeKg, unit) })
          : undefined,
    },
    gymFilter: {
      visible: gymTrackingEnabled && gyms.length > 1,
      gyms,
      selectedGymId,
      onSelectGym: setSelectedGymId,
    },
    search: {
      query,
      onChangeQuery: setQuery,
      onClear: () => setQuery(''),
    },
    viewMode: { value: viewMode, onChange: handleChangeViewMode },
    calendar: {
      visible: viewMode === 'calendar',
      year: shownMonth.year,
      monthIndex: shownMonth.monthIndex,
      grid: calendarGrid,
      weekdays: weekdayOrder(weekStart),
      selectedDateKey,
      onSelectDay: handleSelectDay,
      onPreviousMonth: () => handleShiftMonth(-1),
      onNextMonth: () => handleShiftMonth(1),
    },
    undoToast: {
      visible: pendingDeleteId !== null,
      toastKey: pendingDeleteId ?? 'none',
      message: t('history.workoutDeleted'),
      actionLabel: t('common.undo'),
      onUndo: () => dispatchPendingDelete({ type: 'undo' }),
      onExpire: () => dispatchPendingDelete({ type: 'expire' }),
    },
    list: {
      emptyCopy: historyEmptyCopy(
        resolveHistoryEmptyMessage({
          gymId: selectedGymId,
          query,
          dateKey: selectedDateKey,
        }),
      ),
      loading,
      history: filteredHistory,
      details: workoutDetails,
      prs: workoutPRs,
      expandedId,
      loadingDetailId,
      gymTrackingEnabled,
      gymById,
      unit,
      exerciseUnits,
      onToggleExpand: handleToggleExpand,
      onOpenMenu: setMenuWorkout,
      onEditWorkout: setEditingWorkout,
      onShowSetPR: handleShowSetPR,
    },
    actionSheet: {
      visible: menuWorkout !== null,
      title: menuWorkout?.name,
      subtitle: menuWorkout ? formatHistoryDate(menuWorkout.startTime, formatLocale) : undefined,
      onClose: () => setMenuWorkout(null),
      actions: menuWorkout
        ? [
            {
              key: 'repeat',
              label: t('history.performAgain'),
              icon: Repeat,
              onPress: () => handlePerformAgain(menuWorkout),
            },
            {
              key: 'saveAsRoutine',
              label: t('history.saveAsRoutine'),
              icon: ListPlus,
              onPress: () => handleSaveAsRoutine(menuWorkout),
            },
            {
              key: 'share',
              label: t('share.action'),
              icon: Share2,
              onPress: () => handleShare(menuWorkout),
            },
            {
              key: 'delete',
              label: t('history.deleteWorkout'),
              icon: Trash2,
              destructive: true,
              onPress: () => handleDelete(menuWorkout),
            },
          ]
        : [],
    },
    editModal: {
      visible: editingWorkout !== null,
      workout: editingWorkout,
      gyms,
      gymTrackingEnabled,
      unit,
      exerciseUnits,
      onClose: () => setEditingWorkout(null),
      onSave: handleSaveEditedWorkout,
    },
    routineEditor: {
      visible: routineDraft !== null,
      initialDraft: routineDraft ?? undefined,
      existingFolders: routineFolders,
      onClose: () => setRoutineDraft(null),
      onSaved: () => setRoutineDraft(null),
    },
    startModal: {
      visible: pendingRepeat !== null,
      workoutName: pendingRepeat?.name || t('history.workoutFallback'),
      gyms,
      selectedGymId: resolveInitialStartGymId(gyms),
      onStart: handleStartRepeat,
      onClose: () => setPendingRepeat(null),
    },
  };
}
