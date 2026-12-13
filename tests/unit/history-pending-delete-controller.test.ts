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
const shareLog = { shared: [] as unknown[], notices: [] as { title: string; message: string }[] };
mockModule('react-native', {
  View: 'View',
  Text: 'Text',
  Share: {
    share: async (content: unknown) => {
      shareLog.shared.push(content);
    },
  },
  AppState: { addEventListener: () => ({ remove: () => {} }) },
  InteractionManager: {
    runAfterInteractions: (callback: () => void) => {
      callback();
      return { cancel: () => {} };
    },
  },
});
mockModule('expo-crypto', { randomUUID: () => 'uuid' });
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({ gymTrackingEnabled: false, unit: 'kg' }),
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
};

mockModule('../../src/database/db', {
  getStore: async () => ({
    getDataRevision: async () => null,
    readSnapshot: async () => ({ workouts: [], exerciseGymScopes: [] }),
  }),
  getWorkoutHistory: async () => [...db.rows],
  getGyms: async () => [],
  deleteWorkout: async (id: string) => {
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
  const result = { current: undefined as unknown as ReturnType<typeof useHistoryController> };
  function Probe() {
    result.current = useHistoryController({});
    return null;
  }
  let mounted!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    mounted = TestRenderer.create(React.createElement(Probe));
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
  return { result, mounted, run, requestDelete };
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

test('share sends the workout text, and shows a translated notice when the detail cannot load', async () => {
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
  const { result, run } = await mountController();
  await run(() => result.current.list.onOpenMenu(result.current.list.history[0]));
  await run(() => {
    void shareAction(result);
  });
  const message = (shareLog.shared[0] as { message: string }).message;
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
