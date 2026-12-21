import assert from 'node:assert/strict';
import test, { afterEach, mock } from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { ActiveExercise, Exercise, Routine, Workout, WorkoutSet } from '../../src/types';
import type { WorkoutDraft } from '../../src/database/contract';
import { installReactNativeMock, mockModule } from '../helpers/rntlHarness';
import {
  createDialogRecorder,
  installDialogMock,
  installHapticsMock,
} from '../helpers/testDoubles';
import { DELOAD_WORKOUTS_KEY } from '../../src/workout/programs';

// Drives the real useWorkoutMutations hook against a real session controller. Only native
// modules, dialogs, settings and the persistence layer are replaced, so the assertions are on the
// workout the controller ends up holding and on what the store was asked to save.

let uuidCounter = 0;
installReactNativeMock();
installHapticsMock();
mockModule('expo-crypto', { randomUUID: () => `uuid-${String(++uuidCounter).padStart(6, '0')}` });

const dialogs = createDialogRecorder();
installDialogMock(dialogs);

const settings = {
  trackingTypesEnabled: false,
  trackingTypeOverrides: {} as Record<string, string>,
  defaultRestSeconds: 75,
};
mockModule('../../src/context/SettingsContext', { useSettings: () => settings });

const gym = { id: 'gym-1', name: 'Home', isDefault: true, color: '#fff', createdAt: '' };
const otherGym = { id: 'gym-2', name: 'Club', isDefault: false, color: '#000', createdAt: '' };
const storeCalls = {
  savedDrafts: [] as WorkoutDraft[],
  finished: [] as Workout[],
  discarded: [] as string[],
  suggestionRequests: [] as Array<[string, number, string]>,
  settingWrites: [] as Array<[string, string]>,
  failFinish: false,
};
const storedSettings = new Map<string, string>();
const suggestionsByExercise: Record<
  string,
  Array<{ weightKg: number; reps: number; sourceGymId?: string; sourceGymName?: string }>
> = {};
const store = {
  getGyms: async () => [gym, otherGym],
  getDefaultGym: async () => gym,
  getExerciseGymScope: async () => null,
  getPreviousSetsForExercise: async (exerciseId: string, occ: number, gymId: string) => {
    storeCalls.suggestionRequests.push([exerciseId, occ, gymId]);
    return suggestionsByExercise[exerciseId] ?? [];
  },
  saveDraft: async (draft: WorkoutDraft) => {
    storeCalls.savedDrafts.push(draft);
  },
  finishWorkout: async (workout: Workout) => {
    if (storeCalls.failFinish) throw new Error('disk full');
    storeCalls.finished.push(workout);
  },
  discardDraft: async (id: string) => {
    storeCalls.discarded.push(id);
  },
};
mockModule('../../src/database/db', {
  getStore: async () => store,
  getSetting: async (key: string) => storedSettings.get(key) ?? null,
  setSetting: async (key: string, value: string) => {
    storeCalls.settingWrites.push([key, value]);
    storedSettings.set(key, value);
  },
});
const reminderSyncs: Array<{ trainedTodayKey?: string }> = [];
mockModule('../../src/utils/workoutReminderSyncer', {
  workoutReminderSyncer: {
    run: async (request: { trainedTodayKey?: string }) => {
      reminderSyncs.push(request);
      return 'scheduled';
    },
  },
});
const backups: number[] = [];
mockModule('../../src/utils/automaticBackup', {
  runAutomaticBackup: async () => {
    backups.push(1);
  },
});

const squat: Exercise = {
  id: 'squat',
  name: 'Squat',
  category: 'strength',
  equipment: 'barbell',
  primaryMuscles: ['quads'],
};
const plank: Exercise = {
  id: 'plank',
  name: 'Plank',
  category: 'stretching',
  equipment: 'body only',
  primaryMuscles: ['abs'],
};
const curl: Exercise = {
  id: 'curl',
  name: 'Curl',
  category: 'strength',
  equipment: 'dumbbell',
  primaryMuscles: ['biceps'],
};

function makeSet(id: string, n: number, extra: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id,
    setNumber: n,
    type: 'normal',
    weightKg: 0,
    reps: 0,
    isCompleted: false,
    ...extra,
  };
}

function makeExercise(id: string, exercise: Exercise, sets: WorkoutSet[]): ActiveExercise {
  return { id, exerciseId: exercise.id, exercise, sets, restTimerSeconds: 60, targetReps: '8' };
}

function baseWorkout(exercises: ActiveExercise[]): Workout {
  return {
    id: 'wo-test',
    name: 'Test',
    gymId: gym.id,
    startTime: new Date(Date.now() - 60_000).toISOString(),
    durationSeconds: 0,
    totalVolumeKg: 0,
    exercises,
  };
}

interface Rig {
  m: import('../../src/context/workout/useWorkoutMutations').WorkoutMutations;
  ctrl: import('../../src/workout/session').SessionController;
  workout: () => Workout;
  accordion: {
    removed: string[];
    expanded: string[][];
    initial: ActiveExercise[][];
    resets: number;
  };
  rest: { started: Array<[number, string | undefined]>; stops: number };
  drafts: {
    refreshes: number;
    resumed: unknown[];
    modalOpens: number;
    available: WorkoutDraft[];
    discards: number;
  };
  gyms: unknown[];
  minimized: boolean[];
  health: Workout[];
  restTimer: { isActive: boolean; endsAt: number | null; totalSeconds: number };
  cleanup: () => Promise<void>;
}

let current: Rig | null = null;
// Runs after a failing test too, so its autosave timer and renderer never leak into the next one.
afterEach(async () => {
  await current?.cleanup();
  current = null;
});

async function setup(initial: Workout | null): Promise<Rig> {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const { useWorkoutMutations } = await import('../../src/context/workout/useWorkoutMutations');
  const { createSessionController } = await import('../../src/workout/session');
  const ctrl = createSessionController(store as never);
  if (initial) {
    ctrl.resume({ version: 1, workout: initial, savedAt: '', revision: 1, restTimer: null });
  }
  const rig = {
    accordion: { removed: [], expanded: [], initial: [], resets: 0 },
    rest: { started: [], stops: 0 },
    drafts: { refreshes: 0, resumed: [], modalOpens: 0, available: [], discards: 0 },
    gyms: [],
    minimized: [],
    health: [],
    restTimer: { isActive: false, endsAt: null, totalSeconds: 0 },
  } as unknown as Rig;
  const controllerRef = { current: ctrl };
  function Harness() {
    rig.m = useWorkoutMutations({
      controllerRef,
      sessionState: ctrl.getState(),
      restTimerEngine: {
        restTimer: rig.restTimer,
        startRestTimer: (seconds: number, name?: string) => rig.rest.started.push([seconds, name]),
        stopRestTimer: () => {
          rig.rest.stops++;
        },
      } as never,
      drafts: {
        get availableDrafts() {
          return rig.drafts.available;
        },
        refreshDrafts: async () => {
          rig.drafts.refreshes++;
        },
        resumeDraft: (d: unknown) => rig.drafts.resumed.push(d),
        openDraftModal: () => {
          rig.drafts.modalOpens++;
        },
        discardDraft: async () => {
          rig.drafts.discards++;
        },
      } as never,
      gymSwitcher: { adoptGyms: (...args: unknown[]) => rig.gyms.push(args) } as never,
      accordion: {
        removeExercise: (id: string) => rig.accordion.removed.push(id),
        expandExercises: (ids: string[]) => rig.accordion.expanded.push(ids),
        applyInitialState: (ex: ActiveExercise[]) => rig.accordion.initial.push(ex),
        reset: () => {
          rig.accordion.resets++;
        },
      } as never,
      health: { enqueueCompleted: (w: Workout) => rig.health.push(w) } as never,
      setMinimized: (v: boolean) => rig.minimized.push(v),
    });
    return null;
  }
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(React.createElement(Harness));
  });
  rig.ctrl = ctrl;
  rig.workout = () => ctrl.getState().workout as Workout;
  let cleaned = false;
  rig.cleanup = async () => {
    if (cleaned) return;
    cleaned = true;
    // flush() cancels the controller's autosave timer so no real timer outlives the test
    await ctrl.flush();
    act(() => renderer.unmount());
  };
  current = rig;
  return rig;
}

function reset(): void {
  uuidCounter = 0;
  dialogs.reset();
  storeCalls.savedDrafts.length = 0;
  storeCalls.finished.length = 0;
  storeCalls.discarded.length = 0;
  storeCalls.suggestionRequests.length = 0;
  storeCalls.settingWrites.length = 0;
  storeCalls.failFinish = false;
  storedSettings.clear();
  for (const key of Object.keys(suggestionsByExercise)) delete suggestionsByExercise[key];
  settings.trackingTypesEnabled = false;
  settings.trackingTypeOverrides = {};
  backups.length = 0;
}

function threeSets(prefix: string): WorkoutSet[] {
  return [makeSet(`${prefix}1`, 1), makeSet(`${prefix}2`, 2), makeSet(`${prefix}3`, 3)];
}

test('starting from a routine builds sets from the target and last session, and saves a draft', async () => {
  reset();
  suggestionsByExercise.squat = [
    { weightKg: 100, reps: 5, sourceGymId: 'gym-2', sourceGymName: 'Club' },
  ];
  const rig = await setup(null);
  const routine: Routine = {
    id: 'r1',
    name: 'Legs',
    createdAt: '',
    exercises: [
      {
        id: 'ri1',
        exerciseId: 'squat',
        exercise: squat,
        orderIndex: 0,
        targetSets: 2,
        targetReps: '5',
        restTimerSeconds: 120,
      },
      {
        id: 'ri2',
        exerciseId: 'squat',
        exercise: squat,
        orderIndex: 1,
        targetSets: 0,
        targetReps: '8',
        restTimerSeconds: 90,
      },
    ],
  };
  let started: boolean | undefined;
  await act(async () => {
    started = await rig.m.startWorkout(routine);
  });
  assert.equal(started, true);
  const workout = rig.workout();
  assert.equal(workout.name, 'Legs');
  assert.equal(workout.routineId, 'r1');
  assert.equal(workout.gymId, 'gym-1');
  assert.equal(workout.exercises.length, 2);
  assert.equal(workout.exercises[0].sets.length, 2);
  assert.equal(workout.exercises[1].sets.length, 3, 'a routine item without targetSets gets 3');
  assert.equal(workout.exercises[0].restTimerSeconds, 120);
  assert.equal(workout.exercises[0].sets[0].previousWeightKg, 100);
  assert.equal(workout.exercises[0].sets[0].previousGymName, 'Club');
  assert.deepEqual(storeCalls.suggestionRequests, [
    ['squat', 0, 'gym-1'],
    ['squat', 1, 'gym-1'],
  ]);
  assert.equal(storeCalls.savedDrafts.length, 1);
  assert.equal(storeCalls.savedDrafts[0].workout.id, workout.id);
  assert.equal(rig.accordion.initial[0].length, 2);
  assert.equal((rig.gyms[0] as unknown[])[1], gym);
  assert.deepEqual(rig.minimized, [false]);
  assert.equal(rig.drafts.refreshes, 1);
});

test('starting from given exercises keeps them and clears provenance of the current gym', async () => {
  reset();
  const rig = await setup(null);
  const own = makeSet('s1', 1, { previousGymId: 'gym-1', previousGymName: 'Home' });
  const foreign = makeSet('s2', 2, { previousGymId: 'gym-2' });
  await act(async () => {
    await rig.m.startWorkout(undefined, 'Custom', [makeExercise('ae1', squat, [own, foreign])], {
      gymId: 'gym-1',
    } as never);
  });
  const sets = rig.workout().exercises[0].sets;
  assert.equal(rig.workout().name, 'Custom');
  assert.equal(sets[0].previousGymId, undefined, 'same-gym provenance is dropped');
  assert.equal(sets[1].previousGymName, 'Club', 'foreign gym name is filled in');
});

test('repeating a workout at another gym takes machine numbers from that gym', async () => {
  reset();
  const rig = await setup(null);
  const legPress: Exercise = { ...squat, id: 'leg-press', name: 'Leg Press', equipment: 'machine' };
  suggestionsByExercise['leg-press'] = [{ weightKg: 150, reps: 12 }];
  const repeated = makeSet('s1', 1, {
    weightKg: 213,
    reps: 15,
    previousWeightKg: 213,
    previousReps: 15,
    previousGymId: 'gym-2',
  });
  await act(async () => {
    await rig.m.startWorkout(undefined, 'Leg A', [makeExercise('ae1', legPress, [repeated])], {
      gymId: 'gym-1',
    } as never);
  });
  const [set] = rig.workout().exercises[0].sets;
  assert.deepEqual(
    [set.weightKg, set.previousWeightKg, set.previousReps, set.previousGymId],
    [0, 150, 12, undefined],
  );
  assert.deepEqual(storeCalls.suggestionRequests.at(-1), ['leg-press', 0, 'gym-1']);
  delete suggestionsByExercise['leg-press'];
});

test('starting for an unknown gym throws and saves nothing', async () => {
  reset();
  const rig = await setup(null);
  await assert.rejects(async () => {
    await act(async () => {
      await rig.m.startWorkout(undefined, undefined, undefined, { gymId: 'nope' } as never);
    });
  }, /unknown gym nope/);
  assert.equal(storeCalls.savedDrafts.length, 0);
});

test('starting while a workout is active asks to resume and does not start a second one', async () => {
  reset();
  const rig = await setup(baseWorkout([]));
  dialogs.defaultAnswer = true;
  let first: boolean | undefined;
  await act(async () => {
    first = await rig.m.startWorkout();
  });
  assert.equal(first, true);
  assert.deepEqual(rig.minimized, [false]);
  assert.equal(dialogs.confirms[0].title, 'Workout In Progress');
  dialogs.defaultAnswer = false;
  let second: boolean | undefined;
  await act(async () => {
    second = await rig.m.startWorkout();
  });
  assert.equal(second, false);
  assert.equal(rig.workout().id, 'wo-test');
  assert.equal(storeCalls.savedDrafts.length, 0);
});

test('starting with a paused draft offers to resume it, or opens the picker for several', async () => {
  reset();
  const rig = await setup(null);
  const draft = (id: string) =>
    ({ version: 1, workout: { ...baseWorkout([]), id }, savedAt: '', revision: 1 }) as WorkoutDraft;
  rig.drafts.available = [draft('a')];
  dialogs.defaultAnswer = true;
  await act(async () => {
    assert.equal(await rig.m.startWorkout(), true);
  });
  assert.deepEqual(rig.drafts.resumed, [rig.drafts.available[0]]);
  assert.equal(rig.drafts.modalOpens, 0);

  rig.drafts.available = [draft('a'), draft('b')];
  await act(async () => {
    assert.equal(await rig.m.startWorkout(), true);
  });
  assert.equal(rig.drafts.modalOpens, 1);

  dialogs.defaultAnswer = false;
  await act(async () => {
    assert.equal(await rig.m.startWorkout(), false);
  });
  assert.equal(rig.ctrl.getState().phase, 'idle');
  assert.equal(storeCalls.savedDrafts.length, 0);
});

test('adding exercises appends them with default sets, rest time and tracking type', async () => {
  reset();
  settings.trackingTypesEnabled = true;
  suggestionsByExercise.curl = [{ weightKg: 12, reps: 10 }];
  const rig = await setup(baseWorkout([makeExercise('ae-curl-0', curl, threeSets('c'))]));
  await act(async () => {
    await rig.m.addExercisesToWorkout([plank, curl]);
  });
  const exercises = rig.workout().exercises;
  assert.equal(exercises.length, 3);
  assert.equal(exercises[1].exerciseId, 'plank');
  assert.equal(exercises[1].trackingType, 'duration', 'bodyweight exercise tracks time');
  assert.equal(exercises[1].restTimerSeconds, 75, 'default rest from settings');
  assert.equal(exercises[1].sets.length, 3);
  assert.equal(exercises[2].exerciseId, 'curl');
  assert.equal(exercises[2].sets[0].previousWeightKg, 12);
  assert.deepEqual(
    storeCalls.suggestionRequests.map(r => r[1]),
    [0, 1],
    'the second curl counts as occurrence 1',
  );
  assert.deepEqual(rig.accordion.expanded, [[exercises[1].id, exercises[2].id]]);
});

test('adding an exercise does nothing when no workout is active or the list is empty', async () => {
  reset();
  const rig = await setup(null);
  await act(async () => {
    await rig.m.addExerciseToWorkout(squat);
    await rig.m.addExercisesToWorkout([]);
  });
  assert.equal(rig.ctrl.getState().workout, null);
  assert.equal(storeCalls.suggestionRequests.length, 0);
});

test('removing an exercise drops it, collapses it in the accordion and updates the volume', async () => {
  reset();
  const done = makeSet('d1', 1, { weightKg: 50, reps: 10, isCompleted: true });
  const rig = await setup(
    baseWorkout([makeExercise('a', squat, [done]), makeExercise('b', curl, threeSets('b'))]),
  );
  act(() => rig.m.removeExerciseFromWorkout('a'));
  assert.deepEqual(
    rig.workout().exercises.map(e => e.id),
    ['b'],
  );
  assert.equal(rig.workout().totalVolumeKg, 0);
  assert.deepEqual(rig.accordion.removed, ['a']);
});

test('moving exercises by direction and to an index reorders; out-of-range moves change nothing', async () => {
  reset();
  const rig = await setup(
    baseWorkout([
      makeExercise('a', squat, []),
      makeExercise('b', curl, []),
      makeExercise('c', plank, []),
    ]),
  );
  const ids = () => rig.workout().exercises.map(e => e.id);
  act(() => rig.m.moveExercise('a', 1));
  assert.deepEqual(ids(), ['b', 'a', 'c']);
  const revision = rig.ctrl.getState().revision;
  act(() => rig.m.moveExercise('b', -1));
  assert.deepEqual(ids(), ['b', 'a', 'c']);
  assert.equal(rig.ctrl.getState().revision, revision, 'no update was issued');
  act(() => rig.m.moveExerciseToIndex('c', 0));
  assert.deepEqual(ids(), ['c', 'b', 'a']);
  act(() => rig.m.moveExerciseToIndex('c', 9));
  assert.deepEqual(ids(), ['c', 'b', 'a']);
});

test('swapping an exercise replaces it using the history of the new exercise', async () => {
  reset();
  suggestionsByExercise.plank = [{ weightKg: 0, reps: 30 }];
  const rig = await setup(
    baseWorkout([makeExercise('a', squat, threeSets('a')), makeExercise('b', plank, [])]),
  );
  await act(async () => {
    await rig.m.swapExercise('a', plank);
  });
  const swapped = rig.workout().exercises[0];
  assert.equal(swapped.exerciseId, 'plank');
  assert.equal(swapped.exercise.name, 'Plank');
  assert.deepEqual(storeCalls.suggestionRequests, [['plank', 1, 'gym-1']]);
  assert.equal(rig.workout().exercises.length, 2);
});

test('addSet appends a numbered set of the given type that copies ghost values from the last set', async () => {
  reset();
  const last = makeSet('s2', 2, { weightKg: 80, reps: 6, isCompleted: true });
  const rig = await setup(baseWorkout([makeExercise('a', squat, [makeSet('s1', 1), last])]));
  act(() => rig.m.addSet('a'));
  act(() => rig.m.addSet('a', 'drop'));
  const sets = rig.workout().exercises[0].sets;
  assert.equal(sets.length, 4);
  assert.deepEqual(
    sets.map(s => [s.setNumber, s.type]),
    [
      [1, 'normal'],
      [2, 'normal'],
      [3, 'normal'],
      [4, 'drop'],
    ],
  );
  assert.equal(sets[2].isCompleted, false);
  assert.equal(sets[2].targetReps, '8');
  assert.equal(sets[2].previousWeightKg, 80);
  assert.equal(sets[2].previousReps, 6);
});

test('inserting warm-ups replaces unfinished warm-ups by default, or prepends when asked', async () => {
  reset();
  const done = makeSet('w0', 1, { type: 'warmup', weightKg: 20, reps: 10, isCompleted: true });
  const pending = makeSet('w1', 2, { type: 'warmup', weightKg: 30, reps: 8 });
  const work = makeSet('s1', 3, { weightKg: 100, reps: 5 });
  const rig = await setup(baseWorkout([makeExercise('a', squat, [done, pending, work])]));
  const warmups = [
    { weightKg: 40, reps: 8 },
    { weightKg: 60, reps: 5 },
  ];
  act(() => rig.m.insertWarmupSets('a', warmups));
  let sets = rig.workout().exercises[0].sets;
  assert.deepEqual(
    sets.map(s => [s.setNumber, s.type, s.weightKg]),
    [
      [1, 'warmup', 20],
      [2, 'warmup', 40],
      [3, 'warmup', 60],
      [4, 'normal', 100],
    ],
  );
  assert.equal(sets[1].targetReps, '8');
  assert.equal(sets[1].isWeightEdited, true);
  act(() => rig.m.insertWarmupSets('a', [{ weightKg: 10, reps: 12 }], false));
  sets = rig.workout().exercises[0].sets;
  assert.equal(sets.length, 5);
  assert.equal(sets[0].weightKg, 10);
  assert.deepEqual(
    sets.map(s => s.setNumber),
    [1, 2, 3, 4, 5],
  );
});

test('superset link, group and unlink assign and clear a shared superset id', async () => {
  reset();
  const rig = await setup(
    baseWorkout([
      makeExercise('a', squat, []),
      makeExercise('b', curl, []),
      makeExercise('c', plank, []),
    ]),
  );
  const groups = () => rig.workout().exercises.map(e => e.supersetId);
  act(() => rig.m.linkSuperset('a', 'b'));
  assert.ok(groups()[0]);
  assert.equal(groups()[0], groups()[1]);
  assert.equal(groups()[2], undefined);
  act(() => rig.m.linkSuperset('a', 'missing'));
  assert.equal(groups()[2], undefined);
  act(() => rig.m.unlinkSuperset('b'));
  assert.equal(groups()[1], undefined);
  act(() => rig.m.unlinkSuperset('missing'));
  act(() => rig.m.setSupersetGroup(['b', 'c']));
  assert.ok(groups()[1]);
  assert.equal(groups()[1], groups()[2]);
});

test('removing a set renumbers the rest and restoring it puts it back where it was', async () => {
  reset();
  const rig = await setup(baseWorkout([makeExercise('a', squat, threeSets('s'))]));
  let removed: ReturnType<typeof rig.m.removeSet> = null;
  act(() => {
    removed = rig.m.removeSet('a', 's2');
  });
  assert.equal(removed!.index, 1);
  assert.equal(removed!.set.id, 's2');
  assert.deepEqual(
    rig.workout().exercises[0].sets.map(s => [s.id, s.setNumber]),
    [
      ['s1', 1],
      ['s3', 2],
    ],
  );
  act(() => rig.m.restoreSet(removed!));
  assert.deepEqual(
    rig.workout().exercises[0].sets.map(s => [s.id, s.setNumber]),
    [
      ['s1', 1],
      ['s2', 2],
      ['s3', 3],
    ],
  );
  const revision = rig.ctrl.getState().revision;
  act(() => rig.m.restoreSet(removed!));
  assert.equal(rig.ctrl.getState().revision, revision, 'restoring twice is a no-op');
  act(() => {
    assert.equal(rig.m.removeSet('a', 'nope'), null);
  });
});

test('moveSet swaps neighbours and renumbers', async () => {
  reset();
  const rig = await setup(baseWorkout([makeExercise('a', squat, threeSets('s'))]));
  act(() => rig.m.moveSet('a', 's1', 1));
  assert.deepEqual(
    rig.workout().exercises[0].sets.map(s => [s.id, s.setNumber]),
    [
      ['s2', 1],
      ['s1', 2],
      ['s3', 3],
    ],
  );
});

test('updateSet changes one set and recomputes the volume; notes and rest timer are per exercise', async () => {
  reset();
  const rig = await setup(
    baseWorkout([
      makeExercise('a', squat, [makeSet('s1', 1, { weightKg: 50, reps: 10, isCompleted: true })]),
      makeExercise('b', curl, threeSets('b')),
    ]),
  );
  act(() => rig.m.updateSet('a', 's1', { weightKg: 60 }));
  assert.equal(rig.workout().exercises[0].sets[0].weightKg, 60);
  assert.equal(rig.workout().totalVolumeKg, 600);
  assert.equal(rig.workout().exercises[1].sets[0].weightKg, 0);
  act(() => rig.m.updateExerciseNotes('b', 'slow negatives'));
  act(() => rig.m.updateExerciseRestTimer('b', 150));
  assert.equal(rig.workout().exercises[1].notes, 'slow negatives');
  assert.equal(rig.workout().exercises[1].restTimerSeconds, 150);
  assert.equal(rig.workout().exercises[0].notes, undefined);
  assert.equal(rig.workout().exercises[0].restTimerSeconds, 60);
});

test('changing the tracking type un-completes sets that no longer validate', async () => {
  reset();
  const timed = makeSet('s1', 1, { weightKg: 50, reps: 10, isCompleted: true, completedAt: 'x' });
  const rig = await setup(baseWorkout([makeExercise('a', plank, [timed])]));
  act(() => rig.m.setExerciseTrackingType('a', 'duration'));
  const ex = rig.workout().exercises[0];
  assert.equal(ex.trackingType, 'duration');
  assert.equal(ex.sets[0].isCompleted, false);
  assert.equal(ex.sets[0].completedAt, undefined);
  act(() => rig.m.setExerciseTrackingType('a', 'weight_reps'));
  assert.equal(rig.workout().exercises[0].trackingType, undefined, 'default type is not stored');
});

test('updating the duration rewrites the start time and ignores negatives', async () => {
  reset();
  const rig = await setup(baseWorkout([]));
  act(() => rig.m.updateWorkoutDuration(600.9));
  assert.equal(rig.workout().durationSeconds, 600);
  const elapsed = Date.now() - new Date(rig.workout().startTime).getTime();
  assert.ok(Math.abs(elapsed - 600_000) < 5_000);
  act(() => rig.m.updateWorkoutDuration(-5));
  assert.equal(rig.workout().durationSeconds, 0);
});

test('completing a set fills empty values from the last session and target, starts the rest timer and flushes', async () => {
  reset();
  const rig = await setup(
    baseWorkout([
      makeExercise('a', squat, [
        makeSet('s1', 1, { previousWeightKg: 90, previousReps: 7 }),
        makeSet('s2', 2),
      ]),
    ]),
  );
  act(() => rig.m.toggleSetComplete('a', 's1'));
  const set = rig.workout().exercises[0].sets[0];
  assert.equal(set.isCompleted, true);
  assert.equal(set.weightKg, 90, 'weight comes from the last session');
  assert.equal(set.reps, 8, 'reps come from the routine target');
  assert.equal(set.isWeightEdited, true);
  assert.ok(set.completedAt);
  assert.deepEqual(rig.rest.started, [[60, 'Squat']]);
  assert.equal(rig.workout().totalVolumeKg, 720);
  assert.equal(rig.ctrl.getState().restTimer?.totalSeconds, 60);
  await new Promise(resolve => setImmediate(resolve));
  const lastDraft = storeCalls.savedDrafts.at(-1)!;
  assert.equal(lastDraft.workout.exercises[0].sets[0].isCompleted, true);
});

test('un-completing a set keeps its numbers, clears the time and starts no timer', async () => {
  reset();
  const rig = await setup(
    baseWorkout([
      makeExercise('a', squat, [
        makeSet('s1', 1, { weightKg: 50, reps: 10, isCompleted: true, completedAt: 'x' }),
      ]),
    ]),
  );
  act(() => rig.m.toggleSetComplete('a', 's1'));
  const set = rig.workout().exercises[0].sets[0];
  assert.equal(set.isCompleted, false);
  assert.equal(set.completedAt, undefined);
  assert.equal(set.weightKg, 50);
  assert.deepEqual(rig.rest.started, []);
});

test('completing a set that cannot validate raises the invalid-set dialog and changes nothing', async () => {
  reset();
  const rig = await setup(
    baseWorkout([makeExercise('a', plank, [makeSet('s1', 1, { weightKg: 5, reps: 1 })])]),
  );
  act(() => rig.m.setExerciseTrackingType('a', 'duration'));
  const revision = rig.ctrl.getState().revision;
  act(() => rig.m.toggleSetComplete('a', 's1'));
  assert.equal(dialogs.notices.length, 1);
  assert.equal(dialogs.notices[0].title, 'Invalid Set');
  assert.equal(dialogs.notices[0].message, 'Time must be greater than 0');
  assert.equal(rig.ctrl.getState().revision, revision);
  assert.equal(rig.workout().exercises[0].sets[0].isCompleted, false);
  act(() => rig.m.toggleSetComplete('a', 'missing'));
  assert.equal(dialogs.notices.length, 1);
});

function timedRig(type: 'duration' | 'distance_duration', over: Partial<WorkoutSet>) {
  return setup(
    baseWorkout([{ ...makeExercise('a', plank, [makeSet('s1', 1, over)]), trackingType: type }]),
  );
}

test('completing a timed set saves the time taken from the previous session', async () => {
  reset();
  const rig = await timedRig('duration', { previousDurationSeconds: 45 });
  act(() => rig.m.toggleSetComplete('a', 's1'));
  const set = rig.workout().exercises[0].sets[0];
  assert.equal(set.isCompleted, true);
  assert.equal(set.durationSeconds, 45);
  assert.equal(dialogs.notices.length, 0);
});

test('completing a distance set saves the previous distance when no time is known', async () => {
  reset();
  const rig = await timedRig('distance_duration', { previousDistanceM: 1500 });
  act(() => rig.m.toggleSetComplete('a', 's1'));
  const set = rig.workout().exercises[0].sets[0];
  assert.equal(set.isCompleted, true);
  assert.equal(set.distanceM, 1500);
  assert.equal(set.durationSeconds, undefined);
});

test('completing a distance set saves the previous time and distance together', async () => {
  reset();
  const rig = await timedRig('distance_duration', {
    previousDistanceM: 5000,
    previousDurationSeconds: 1500,
  });
  act(() => rig.m.toggleSetComplete('a', 's1'));
  const set = rig.workout().exercises[0].sets[0];
  assert.equal(set.durationSeconds, 1500);
  assert.equal(set.distanceM, 5000);
});

test('a typed distance is saved without last session time', async () => {
  reset();
  const rig = await timedRig('distance_duration', {
    distanceM: 5000,
    previousDistanceM: 2000,
    previousDurationSeconds: 600,
  });
  act(() => rig.m.toggleSetComplete('a', 's1'));
  const set = rig.workout().exercises[0].sets[0];
  assert.equal(set.isCompleted, true);
  assert.equal(set.distanceM, 5000);
  assert.equal(set.durationSeconds, undefined);
  assert.equal(dialogs.notices.length, 0);
});

test('a typed time is saved without last session distance', async () => {
  reset();
  const rig = await timedRig('distance_duration', {
    durationSeconds: 900,
    previousDistanceM: 2000,
    previousDurationSeconds: 600,
  });
  act(() => rig.m.toggleSetComplete('a', 's1'));
  const set = rig.workout().exercises[0].sets[0];
  assert.equal(set.isCompleted, true);
  assert.equal(set.durationSeconds, 900);
  assert.equal(set.distanceM, undefined);
});

test('a time the user typed is kept instead of the previous one', async () => {
  reset();
  const rig = await timedRig('duration', { durationSeconds: 60, previousDurationSeconds: 45 });
  act(() => rig.m.toggleSetComplete('a', 's1'));
  assert.equal(rig.workout().exercises[0].sets[0].durationSeconds, 60);
  assert.equal(rig.workout().exercises[0].sets[0].isCompleted, true);
});

test('a timed set with no time and no previous value is blocked with the validation message', async () => {
  reset();
  const rig = await timedRig('duration', {});
  act(() => rig.m.toggleSetComplete('a', 's1'));
  assert.equal(rig.workout().exercises[0].sets[0].isCompleted, false);
  assert.deepEqual(dialogs.notices, [
    { title: 'Invalid Set', message: 'Time must be greater than 0' },
  ]);
});

test('un-completing a set that took its time from the previous session keeps that time', async () => {
  reset();
  const rig = await timedRig('duration', { previousDurationSeconds: 45 });
  act(() => rig.m.toggleSetComplete('a', 's1'));
  act(() => rig.m.toggleSetComplete('a', 's1'));
  const set = rig.workout().exercises[0].sets[0];
  assert.equal(set.isCompleted, false);
  assert.equal(set.durationSeconds, 45, 'like prefilled weight and reps, the value stays');
});

test('finishing saves the workout, resets the UI and records a deload workout', async () => {
  reset();
  const rig = await setup({
    ...baseWorkout([
      makeExercise('a', squat, [makeSet('s1', 1, { weightKg: 50, reps: 10, isCompleted: true })]),
    ]),
    isDeload: true,
  });
  let finished: Workout | null = null;
  await act(async () => {
    finished = await rig.m.finishWorkout(1800);
  });
  assert.equal(finished!.durationSeconds, 1800);
  assert.equal(storeCalls.finished.length, 1);
  assert.equal(storeCalls.finished[0].id, 'wo-test');
  assert.equal(rig.ctrl.getState().phase, 'idle');
  assert.deepEqual(rig.health, [finished]);
  assert.equal(rig.accordion.resets, 1);
  assert.equal(rig.rest.stops, 1);
  assert.deepEqual(rig.minimized, [false]);
  assert.equal(rig.drafts.refreshes, 1);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(backups.length, 1);
  assert.equal(storeCalls.settingWrites.length, 1);
  assert.deepEqual(storeCalls.settingWrites, [[DELOAD_WORKOUTS_KEY, '["wo-test"]']]);
});

test('finishing a workout re-syncs the reminders with today as already trained', async t => {
  // A frozen clock just before midnight: the key cannot come from a different day than the check.
  mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 14, 23, 59, 59, 999).getTime() });
  t.after(() => mock.timers.reset());
  reset();
  reminderSyncs.length = 0;
  const rig = await setup(baseWorkout([]));
  await act(async () => {
    await rig.m.finishWorkout();
  });
  assert.equal(reminderSyncs.length, 1);
  assert.equal(reminderSyncs[0].trainedTodayKey, '2026-12-14');
});

test('a failed finish does not touch the reminders', async () => {
  reset();
  reminderSyncs.length = 0;
  const rig = await setup(baseWorkout([]));
  storeCalls.failFinish = true;
  const originalError = console.error;
  console.error = () => {};
  try {
    await act(async () => {
      await rig.m.finishWorkout();
    });
  } finally {
    console.error = originalError;
  }
  assert.equal(reminderSyncs.length, 0);
});

test('finishing a normal workout does not record a deload id', async () => {
  reset();
  const rig = await setup(baseWorkout([]));
  await act(async () => {
    await rig.m.finishWorkout();
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(storeCalls.settingWrites, []);
});

test('a failed finish raises the save error dialog, keeps the workout and returns null', async () => {
  reset();
  const rig = await setup(baseWorkout([]));
  storeCalls.failFinish = true;
  let result: Workout | null | undefined;
  const originalError = console.error;
  console.error = () => {};
  try {
    await act(async () => {
      result = await rig.m.finishWorkout();
    });
  } finally {
    console.error = originalError;
  }
  assert.equal(result, null);
  assert.equal(dialogs.notices[0].title, 'Save Error');
  assert.equal(rig.ctrl.getState().phase, 'active');
  assert.equal(rig.health.length, 0);
});

test('finishing without an active workout returns null', async () => {
  reset();
  const rig = await setup(null);
  let result: Workout | null | undefined;
  await act(async () => {
    result = await rig.m.finishWorkout();
  });
  assert.equal(result, null);
  assert.equal(storeCalls.finished.length, 0);
});

test('cancelWorkout discards the draft and retryPersistence rewrites it', async () => {
  reset();
  const rig = await setup(baseWorkout([]));
  act(() => rig.m.cancelWorkout());
  assert.equal(rig.drafts.discards, 1);
  await act(async () => {
    await rig.m.retryPersistence();
  });
  assert.equal(storeCalls.savedDrafts.length, 1);
  assert.equal(storeCalls.savedDrafts[0].workout.id, 'wo-test');
});

test('every mutation is a no-op while no workout is active', async () => {
  reset();
  const rig = await setup(null);
  act(() => {
    rig.m.removeExerciseFromWorkout('a');
    rig.m.moveExercise('a', 1);
    rig.m.moveExerciseToIndex('a', 0);
    rig.m.addSet('a');
    rig.m.insertWarmupSets('a', []);
    rig.m.linkSuperset('a', 'b');
    rig.m.unlinkSuperset('a');
    rig.m.setSupersetGroup(['a', 'b']);
    assert.equal(rig.m.removeSet('a', 's'), null);
    rig.m.moveSet('a', 's', 1);
    rig.m.updateSet('a', 's', {});
    rig.m.updateExerciseNotes('a', 'n');
    rig.m.updateExerciseRestTimer('a', 5);
    rig.m.setExerciseTrackingType('a', 'duration');
    rig.m.toggleSetComplete('a', 's');
    rig.m.updateWorkoutDuration(5);
  });
  await act(async () => {
    await rig.m.swapExercise('a', squat);
  });
  assert.equal(rig.ctrl.getState().phase, 'idle');
  assert.equal(rig.ctrl.getState().revision, 0);
  assert.equal(storeCalls.savedDrafts.length, 0);
});

test('an active rest timer is carried into the saved workout state when a set is edited', async () => {
  reset();
  const rig = await setup(baseWorkout([makeExercise('a', squat, threeSets('s'))]));
  Object.assign(rig.restTimer, { isActive: true, endsAt: Date.now() + 30_000, totalSeconds: 60 });
  act(() => rig.m.addSet('a'));
  assert.deepEqual(rig.ctrl.getState().restTimer, {
    endsAt: rig.restTimer.endsAt,
    totalSeconds: 60,
  });
});
