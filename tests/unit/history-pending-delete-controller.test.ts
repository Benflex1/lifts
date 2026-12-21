import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

// Drives the real history controller and the real history hook against an in-memory db boundary.

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = {
    id: filename,
    filename,
    loaded: true,
    exports,
  } as NodeJS.Module;
}

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const iconProxy = new Proxy({}, { get: (_target, name) => name }) as Record<string, unknown>;
mockModule('lucide-react-native', iconProxy);
const appStateListeners: ((status: string) => void)[] = [];
const shareLog = { shared: [] as unknown[], notices: [] as { title: string; message: string }[] };
mockModule('react-native', {
  View: 'View',
  Text: 'Text',
  AppState: {
    addEventListener: (_event: string, listener: (status: string) => void) => {
      appStateListeners.push(listener);
      return {
        remove: () => {
          appStateListeners.splice(appStateListeners.indexOf(listener), 1);
        },
      };
    },
  },
  InteractionManager: {
    runAfterInteractions: (callback: () => void) => {
      callback();
      return { cancel: () => {} };
    },
  },
});
mockModule('expo-crypto', { randomUUID: () => 'uuid' });
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({ gymTrackingEnabled: false, unit: 'kg', weekStart: 'monday' }),
});
mockModule('../../src/context/WorkoutContext', { useWorkoutActions: () => ({}) });
mockModule('../../src/context/DialogContext', {
  useDialog: () => ({
    confirm: async () => true,
    notify: async (notice: { title: string; message: string }) => {
      shareLog.notices.push(notice);
    },
  }),
});

function summary(id: string) {
  return {
    id,
    name: `Workout ${id}`,
    gymId: 'g1',
    startTime: '2026-12-01T10:00:00.000Z',
    durationSeconds: 3600,
    totalVolumeKg: 1000,
    totalSets: 10,
    exerciseNames: ['Bench Press'],
  };
}

const db = {
  rows: [summary('a'), summary('b')],
  deleted: [] as string[],
  details: {} as Record<string, unknown>,
  routines: [] as { folderName?: string }[],
  deleteFails: false,
  /** While true, each history read waits until its gate is opened, then reads the rows. */
  holdHistory: false,
  gates: [] as (() => void)[],
};

function resetDb(rows: string[]) {
  db.rows = rows.map(summary);
  db.deleted = [];
  db.details = {};
  db.routines = [];
  db.deleteFails = false;
  db.holdHistory = false;
  db.gates = [];
  shareLog.notices = [];
}

mockModule('../../src/database/db', {
  getStore: async () => ({
    getDataRevision: async () => null,
    readSnapshot: async () => ({ workouts: [], exerciseGymScopes: [] }),
  }),
  getWorkoutHistory: async () => {
    if (db.holdHistory) await new Promise<void>(resolve => db.gates.push(resolve));
    return [...db.rows];
  },
  getGyms: async () => [],
  getRoutines: async () => db.routines,
  deleteWorkout: async (id: string) => {
    if (db.deleteFails) throw new Error('delete failed');
    db.deleted.push(id);
    db.rows = db.rows.filter(row => row.id !== id);
  },
  getWorkoutDetail: async (id: string) => db.details[id] ?? null,
  getRoutineById: async () => null,
  saveCompletedWorkout: async () => {},
});

async function flush(): Promise<void> {
  await new Promise(resolve => setImmediate(resolve));
}

async function mountController() {
  const { useHistoryController } = await import('../../src/screens/history/useHistoryController');
  const { TabActivationContext, createActivationEmitter } =
    await import('../../src/hooks/useReloadOnActivate');
  const emitter = createActivationEmitter();
  const result = { current: undefined as unknown as ReturnType<typeof useHistoryController> };
  function Probe() {
    result.current = useHistoryController({});
    return null;
  }
  let mounted!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    mounted = TestRenderer.create(
      React.createElement(
        TabActivationContext.Provider,
        { value: emitter },
        React.createElement(Probe),
      ),
    );
    await flush();
  });
  const run = async (fn: () => void) => {
    await act(async () => {
      fn();
      await flush();
    });
  };
  const requestDelete = (index: number) =>
    run(() => {
      result.current.list.onOpenMenu(result.current.list.history[index]);
    }).then(() =>
      run(() => {
        void result.current.actionSheet.actions.find(a => a.key === 'delete')?.onPress();
      }),
    );
  const appStateListener = appStateListeners[appStateListeners.length - 1];
  return { result, mounted, run, requestDelete, emitter, appStateListener };
}

const ids = (c: { current: { list: { history: { id: string }[] } } }) =>
  c.current.list.history.map(row => row.id);

test('a deleted workout is hidden at once and only deleted from the store when the toast expires', async () => {
  db.rows = [summary('a'), summary('b')];
  db.deleted = [];
  const { result, run, requestDelete } = await mountController();
  assert.deepEqual(ids(result), ['a', 'b']);

  await requestDelete(0);
  assert.deepEqual(ids(result), ['b']);
  assert.equal(result.current.undoToast.visible, true);
  assert.deepEqual(db.deleted, []);

  await run(() => result.current.undoToast.onExpire());
  assert.deepEqual(db.deleted, ['a']);
  assert.deepEqual(ids(result), ['b']);
  assert.equal(result.current.undoToast.visible, false);
});

test('undo restores the workout and never touches the store', async () => {
  db.rows = [summary('a'), summary('b')];
  db.deleted = [];
  const { result, run, requestDelete } = await mountController();

  await requestDelete(0);
  await run(() => result.current.undoToast.onUndo());

  assert.deepEqual(ids(result), ['a', 'b']);
  assert.deepEqual(db.deleted, []);
});

test('unmounting flushes the pending delete exactly once', async () => {
  db.rows = [summary('a'), summary('b')];
  db.deleted = [];
  const { mounted, requestDelete } = await mountController();

  await requestDelete(1);
  await act(async () => {
    mounted.unmount();
    await flush();
  });

  assert.deepEqual(db.deleted, ['b']);
});

const saveAsRoutine = (c: {
  current: { actionSheet: { actions: { key: string; onPress: () => unknown }[] } };
}) => c.current.actionSheet.actions.find(a => a.key === 'saveAsRoutine')?.onPress();

test('save as routine sits between perform again and share, and stays closed when the detail cannot load', async () => {
  db.rows = [summary('a')];
  db.details = {};
  const { result, run } = await mountController();
  await run(() => result.current.list.onOpenMenu(result.current.list.history[0]));
  assert.deepEqual(
    result.current.actionSheet.actions.map(a => a.key),
    ['repeat', 'saveAsRoutine', 'share', 'delete'],
  );
  assert.equal(result.current.routineEditor.visible, false);
  await run(() => {
    void saveAsRoutine(result);
  });
  assert.equal(result.current.routineEditor.visible, false);
  assert.equal(result.current.routineEditor.initialDraft, undefined);
});

test('save as routine opens the editor with the workout name and rows, and close clears it', async () => {
  db.rows = [summary('a')];
  db.details = {
    a: {
      ...summary('a'),
      exercises: [
        {
          id: 'ae1',
          exerciseId: 'bench',
          exercise: { id: 'bench', name: 'Bench Press' },
          restTimerSeconds: 75,
          sets: [
            { id: 's1', setNumber: 1, type: 'normal', weightKg: 60, reps: 8, isCompleted: true },
            { id: 's2', setNumber: 2, type: 'normal', weightKg: 60, reps: 8, isCompleted: true },
          ],
        },
      ],
    },
  };
  const { result, run } = await mountController();
  await run(() => result.current.list.onOpenMenu(result.current.list.history[0]));
  await run(() => {
    void saveAsRoutine(result);
  });

  const editor = result.current.routineEditor;
  assert.equal(editor.visible, true);
  assert.equal(editor.initialDraft?.name, 'Workout a');
  assert.deepEqual(
    editor.initialDraft?.exercises.map(r => [
      r.exerciseId,
      r.targetSets,
      r.targetReps,
      r.restTimerSeconds,
    ]),
    [['bench', 2, '8', 75]],
  );

  await run(() => result.current.routineEditor.onClose());
  assert.equal(result.current.routineEditor.visible, false);
  assert.equal(result.current.routineEditor.initialDraft, undefined);
});

const shareAction = (c: {
  current: { actionSheet: { actions: { key: string; onPress: () => unknown }[] } };
}) => c.current.actionSheet.actions.find(a => a.key === 'share')?.onPress();

test('share sends the workout text, and shows a translated notice when the detail cannot load', async t => {
  db.rows = [summary('a'), summary('b')];
  db.details = {
    a: {
      ...summary('a'),
      exercises: [
        {
          id: 'ae1',
          exerciseId: 'bench',
          exercise: { id: 'bench', name: 'Bench Press' },
          restTimerSeconds: 75,
          sets: [
            { id: 's1', setNumber: 1, type: 'normal', weightKg: 60, reps: 8, isCompleted: true },
          ],
        },
      ],
    },
  };
  shareLog.shared = [];
  shareLog.notices = [];
  // The Node entry point of shareText is the web variant, so the browser share API is stubbed.
  const realNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', {
    value: { share: async (content: unknown) => void shareLog.shared.push(content) },
    configurable: true,
    writable: true,
  });
  t.after(() => {
    if (realNavigator) Object.defineProperty(globalThis, 'navigator', realNavigator);
    else delete (globalThis as { navigator?: unknown }).navigator;
  });
  const { result, run } = await mountController();
  await run(() => result.current.list.onOpenMenu(result.current.list.history[0]));
  await run(() => {
    void shareAction(result);
  });
  const message = (shareLog.shared[0] as { text: string }).text;
  assert.match(message, /^Workout a · /);
  assert.match(message, /Bench Press\n {2}60 kg × 8/);
  assert.deepEqual(shareLog.notices, []);

  // Workout b has no stored detail.
  await run(() => result.current.list.onOpenMenu(result.current.list.history[1]));
  await run(() => {
    void shareAction(result);
  });
  assert.equal(shareLog.shared.length, 1);
  assert.deepEqual(shareLog.notices, [
    { title: 'Error', message: 'Could not load details for this workout.' },
  ]);
});

test('leaving the tab commits the pending delete', async () => {
  resetDb(['a', 'b']);
  const { result, run, requestDelete, emitter, mounted } = await mountController();
  await requestDelete(0);
  await run(() => emitter.emitBlur());
  assert.deepEqual(db.deleted, ['a']);
  assert.deepEqual(ids(result), ['b']);
  assert.equal(result.current.undoToast.visible, false);
  await act(async () => mounted.unmount());
});

test('the app leaving the foreground commits the pending delete', async () => {
  resetDb(['a', 'b']);
  const { result, run, requestDelete, appStateListener, mounted } = await mountController();
  await requestDelete(1);
  await run(() => appStateListener('background'));
  assert.deepEqual(db.deleted, ['b']);
  assert.deepEqual(ids(result), ['a']);
  await act(async () => mounted.unmount());
});

test('a second delete commits the first and leaves the second pending', async () => {
  resetDb(['a', 'b', 'c']);
  const { result, requestDelete, mounted } = await mountController();
  await requestDelete(0);
  await requestDelete(0);
  assert.deepEqual(db.deleted, ['a']);
  assert.deepEqual(ids(result), ['c']);
  assert.equal(result.current.undoToast.visible, true);
  assert.equal(result.current.undoToast.toastKey, 'b');
  await act(async () => mounted.unmount());
});

test('a failed delete brings the row back and shows the failure notice', async () => {
  resetDb(['a', 'b']);
  db.deleteFails = true;
  const { result, run, requestDelete, mounted } = await mountController();
  await requestDelete(0);
  await run(() => result.current.undoToast.onExpire());
  assert.deepEqual(ids(result), ['a', 'b']);
  assert.deepEqual(shareLog.notices, [{ title: 'Error', message: 'Failed to delete workout.' }]);
  db.deleteFails = false;
  await act(async () => mounted.unmount());
});

test('a superseded reload does not bring a deleted row back', async () => {
  resetDb(['a', 'b']);
  const { result, run, requestDelete, emitter, mounted } = await mountController();
  await requestDelete(0);
  db.holdHistory = true;
  await run(() => result.current.undoToast.onExpire());
  assert.deepEqual(db.deleted, ['a']);
  assert.equal(db.gates.length, 1, 'the delete is waiting for its reload');

  // A tab activation starts a newer reload, so the delete's reload is superseded.
  await run(() => emitter.emit());
  assert.equal(db.gates.length, 2);
  const [deleteReload, newerReload] = db.gates;
  await run(() => deleteReload());
  assert.deepEqual(ids(result), ['b']);

  await run(() => newerReload());
  assert.deepEqual(ids(result), ['b']);
  db.holdHistory = false;
  await act(async () => mounted.unmount());
});

const todayCell = (c: {
  current: { calendar: { grid: { dateKey: string; isToday: boolean }[][] } };
}) =>
  c.current.calendar.grid
    .flat()
    .filter(day => day.isToday)
    .map(day => day.dateKey);

test('the calendar today moves on when the tab is activated or the app returns', async t => {
  resetDb(['a']);
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 13, 23, 50).getTime() });
  const { result, run, emitter, appStateListener, mounted } = await mountController();
  await run(() => result.current.viewMode.onChange('calendar'));
  assert.deepEqual(todayCell(result), ['2026-12-13']);

  t.mock.timers.setTime(new Date(2026, 11, 14, 0, 10).getTime());
  await run(() => emitter.emit());
  assert.deepEqual(todayCell(result), ['2026-12-14']);

  t.mock.timers.setTime(new Date(2026, 11, 15, 8, 0).getTime());
  await run(() => appStateListener('active'));
  assert.deepEqual(todayCell(result), ['2026-12-15']);
  t.mock.timers.reset();
  await act(async () => mounted.unmount());
});

test('selecting a padding day shows its month, and paging away clears a day the grid lacks', async t => {
  resetDb(['a']);
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 13, 12).getTime() });
  const { result, run, mounted } = await mountController();
  t.mock.timers.reset();
  await run(() => result.current.viewMode.onChange('calendar'));
  await run(() => result.current.calendar.onSelectDay('2027-01-02'));
  assert.deepEqual(
    [
      result.current.calendar.year,
      result.current.calendar.monthIndex,
      result.current.calendar.selectedDateKey,
    ],
    [2027, 0, '2027-01-02'],
  );
  // February 2027 starts on a Monday, so its grid has no January days.
  await run(() => result.current.calendar.onNextMonth());
  assert.equal(result.current.calendar.monthIndex, 1);
  assert.equal(result.current.calendar.selectedDateKey, null);

  await run(() => result.current.calendar.onSelectDay('2027-02-01'));
  await run(() => result.current.calendar.onPreviousMonth());
  // January's grid (Monday first) ends on 31 January, so 1 February is cleared too.
  assert.equal(result.current.calendar.selectedDateKey, null);
  await act(async () => mounted.unmount());
});

test('save as routine gives the editor the folders of existing routines', async () => {
  resetDb(['a']);
  db.details = {
    a: {
      ...summary('a'),
      exercises: [
        {
          id: 'ae1',
          exerciseId: 'bench',
          exercise: { id: 'bench', name: 'Bench Press' },
          restTimerSeconds: 75,
          sets: [
            { id: 's1', setNumber: 1, type: 'normal', weightKg: 60, reps: 8, isCompleted: true },
          ],
        },
      ],
    },
  };
  db.routines = [{ folderName: 'Upper' }, {}, { folderName: 'Legs' }, { folderName: 'Upper' }];
  const { result, run, mounted } = await mountController();
  await run(() => result.current.list.onOpenMenu(result.current.list.history[0]));
  await run(() => {
    void saveAsRoutine(result);
  });
  assert.equal(result.current.routineEditor.visible, true);
  assert.deepEqual(result.current.routineEditor.existingFolders, ['Upper', 'Legs']);
  await act(async () => mounted.unmount());
});
