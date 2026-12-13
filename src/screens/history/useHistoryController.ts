import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { WeekStart } from '../../workout/preferences';
import { ListPlus, Repeat, Share2, Trash2 } from 'lucide-react-native';
import * as Crypto from 'expo-crypto';
import { ActiveExercise, Routine, Workout, WorkoutHistorySummary } from '../../types';
import { deleteWorkout, getRoutineById, saveCompletedWorkout } from '../../database/db';
import { useWorkoutActions } from '../../context/WorkoutContext';
import { useSettings } from '../../context/SettingsContext';
import { useDialog } from '../../context/DialogContext';
import { useWorkoutHistory } from '../../hooks/useWorkoutHistory';
import { useOnTabBlur } from '../../hooks/useReloadOnActivate';
import { useI18n } from '../../i18n';
import { reportError } from '../../utils/errorReporting';
import { resolveInitialStartGymId, resolveRepeatSourceGym } from '../../workout/gym-session';
import { formatWeight } from '../../utils/units';
import { SetPRResult } from '../../workout/pr';
import {
  buildPRDetailsNotification,
  buildRepeatExercises,
  computeHistoryTotals,
  filterHistory,
  resolveHistoryEmptyMessage,
  formatHistoryDate,
} from './historyLogic';
import { reducePendingDelete, withoutPending, type PendingDeleteAction } from './pendingDelete';
import {
  buildRoutineDraftFromWorkout,
  type RoutineDraft,
} from '../../workout/routine-from-workout';
import { formatWorkoutShareText, shareLabels, shareNotice } from '../../workout/share-text';
import { shareText } from '../../utils/shareText';
import { buildMonthGrid, shiftMonth, weekdayOrder } from './calendarLogic';

export type HistoryViewMode = 'list' | 'calendar';

// Task 25 replaces this literal with the week-start setting.
const CALENDAR_WEEK_START: WeekStart = 'monday';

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
  const { unit, gymTrackingEnabled } = useSettings();
  const { notify } = useDialog();
  const { t } = useI18n();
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
  const [pendingRepeat, setPendingRepeat] = useState<PendingRepeatWorkout | null>(null);

  // The ref is the source of truth so the reducer runs exactly once per action; the state mirrors
  // it for rendering. `committingIds` keeps a workout hidden from the toast's expiry until its
  // delete has resolved and the list has been refreshed.
  const pendingDeleteRef = useRef<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [committingIds, setCommittingIds] = useState<string[]>([]);
  const mountedRef = useRef(true);
  const reloadRef = useRef(loadHistory);
  reloadRef.current = loadHistory;
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const failureMessageRef = useRef(t('history.deleteFailed'));
  failureMessageRef.current = t('history.deleteFailed');

  const commitDelete = useCallback(async (id: string) => {
    if (mountedRef.current) setCommittingIds(ids => [...ids, id]);
    let failed = false;
    try {
      await deleteWorkout(id);
    } catch (e) {
      failed = true;
      reportError(e, { scope: 'history.delete-workout' });
    }
    // Reload either way: on success the row is gone, on failure it reappears.
    if (mountedRef.current) await reloadRef.current();
    if (mountedRef.current) setCommittingIds(ids => ids.filter(other => other !== id));
    if (failed && mountedRef.current) {
      await notifyRef.current({ title: 'Error', message: failureMessageRef.current });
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

  useEffect(() => {
    mountedRef.current = true;
    const subscription = AppState.addEventListener('change', status => {
      if (status !== 'active') flushRef.current();
    });
    return () => {
      subscription.remove();
      mountedRef.current = false;
      flushRef.current();
    };
  }, []);

  const history = useMemo(
    () =>
      committingIds.reduce(
        (rest, id) => withoutPending(rest, id),
        withoutPending(loadedHistory, pendingDeleteId),
      ),
    [loadedHistory, pendingDeleteId, committingIds],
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
      CALENDAR_WEEK_START,
      new Date(),
    );
  }, [viewMode, history, selectedGymId, query, shownMonth]);

  const handleChangeViewMode = (mode: HistoryViewMode) => {
    setViewMode(mode);
    // The date filter is only visible in calendar mode, so leaving it must not leave a hidden filter.
    if (mode === 'list') setSelectedDateKey(null);
  };

  const handleSelectDay = (dateKey: string) =>
    setSelectedDateKey(current => (current === dateKey ? null : dateKey));

  const handleShiftMonth = (delta: number) =>
    setShownMonth(current => shiftMonth(current.year, current.monthIndex, delta));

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
          title: 'Workout Unavailable',
          message: 'Could not load details for this workout.',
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
      await notify({ title: 'Error', message: 'Failed to start workout.' });
    }
  };

  const handleSaveAsRoutine = async (item: WorkoutHistorySummary) => {
    try {
      const detail = await loadDetail(item.id);
      if (!detail) {
        await notify({ title: 'Error', message: t('history.saveAsRoutineFailed') });
        return;
      }
      setRoutineDraft(buildRoutineDraftFromWorkout(detail));
    } catch (e) {
      reportError(e, { scope: 'history.save-as-routine' });
      await notify({ title: 'Error', message: t('history.saveAsRoutineFailed') });
    }
  };

  const handleShare = async (item: WorkoutHistorySummary) => {
    try {
      const detail = await loadDetail(item.id);
      if (!detail) {
        await notify({ title: 'Error', message: t('history.shareFailed') });
        return;
      }
      const text = formatWorkoutShareText(
        detail,
        unit,
        formatHistoryDate(detail.startTime),
        shareLabels(t),
      );
      const notice = shareNotice(await shareText(text), t);
      if (notice) await notify(notice);
    } catch (e) {
      reportError(e, { scope: 'history.share' });
      await notify({ title: 'Error', message: t('history.shareFailed') });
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
      await notify({ title: 'Error', message: 'Failed to start workout.' });
      throw e;
    }
  };

  const handleSaveEditedWorkout = async (updated: Workout) => {
    try {
      if (!gyms.some(gym => gym.id === updated.gymId)) {
        throw new Error('Unknown gym selected for workout.');
      }
      await saveCompletedWorkout(updated);
      await updateWorkout(updated);
    } catch (e) {
      await notify({ title: 'Error', message: 'Failed to save workout changes.' });
      throw e;
    }
  };

  const handleShowSetPR = (exerciseName: string, setNumber: number, setPR: SetPRResult) => {
    void notify(buildPRDetailsNotification(exerciseName, setNumber, setPR, unit));
  };

  return {
    header: {
      subtitle:
        totalWorkouts > 0
          ? `${totalWorkouts} ${totalWorkouts === 1 ? 'workout' : 'workouts'} · ${formatWeight(totalVolumeKg, unit)} lifted`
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
      weekdays: weekdayOrder(CALENDAR_WEEK_START),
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
      emptyMessage: resolveHistoryEmptyMessage({
        gymId: selectedGymId,
        query,
        dateKey: selectedDateKey,
      }),
      loading,
      history: filteredHistory,
      details: workoutDetails,
      prs: workoutPRs,
      expandedId,
      loadingDetailId,
      gymTrackingEnabled,
      gymById,
      unit,
      onToggleExpand: handleToggleExpand,
      onOpenMenu: setMenuWorkout,
      onEditWorkout: setEditingWorkout,
      onShowSetPR: handleShowSetPR,
    },
    actionSheet: {
      visible: menuWorkout !== null,
      title: menuWorkout?.name,
      subtitle: menuWorkout ? formatHistoryDate(menuWorkout.startTime) : undefined,
      onClose: () => setMenuWorkout(null),
      actions: menuWorkout
        ? [
            {
              key: 'repeat',
              label: 'Perform Again',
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
              label: 'Delete Workout',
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
      onClose: () => setEditingWorkout(null),
      onSave: handleSaveEditedWorkout,
    },
    routineEditor: {
      visible: routineDraft !== null,
      initialDraft: routineDraft ?? undefined,
      onClose: () => setRoutineDraft(null),
      onSaved: () => setRoutineDraft(null),
    },
    startModal: {
      visible: pendingRepeat !== null,
      workoutName: pendingRepeat?.name || 'Workout',
      gyms,
      selectedGymId: resolveInitialStartGymId(gyms),
      onStart: handleStartRepeat,
      onClose: () => setPendingRepeat(null),
    },
  };
}
