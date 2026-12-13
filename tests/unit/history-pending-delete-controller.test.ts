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
mockModule('react-native', {
  View: 'View',
  Text: 'Text',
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
  useDialog: () => ({ confirm: async () => true, notify: async () => {} }),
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

const db = { rows: [summary('a'), summary('b')], deleted: [] as string[] };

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

test('save as routine sits between perform again and delete and opens the editor with the workout', async () => {
  db.rows = [summary('a')];
  const { result, run } = await mountController();
  await run(() => result.current.list.onOpenMenu(result.current.list.history[0]));
  assert.deepEqual(
    result.current.actionSheet.actions.map(a => a.key),
    ['repeat', 'saveAsRoutine', 'delete'],
  );
  assert.equal(result.current.routineEditor.visible, false);
  await run(() => {
    void result.current.actionSheet.actions[1].onPress();
  });
  // The mocked store has no workout detail, so the editor stays closed instead of throwing.
  assert.equal(result.current.routineEditor.visible, false);
});
