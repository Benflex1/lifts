import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { translate } from '../../src/i18n';
import type { ActiveExercise, Exercise, Workout, WorkoutSet } from '../../src/types';
import { installReactNativeMock, mockModule } from '../helpers/rntlHarness';
import {
  createDialogRecorder,
  en,
  installDialogMock,
  installHapticsMock,
} from '../helpers/testDoubles';

// Drives the logger's real controller hook. WorkoutContext, settings and dialogs are replaced by
// recorders, so the assertions are about which mutation the handler asked for, which dialog it
// raised, and what state (modals, undo toast, cues) the hook handed back to the screen.

const noop = () => {};
const platform = { OS: 'web' };
const keyboardListeners: Record<string, (event: unknown) => void> = {};
let hardwareBack: (() => boolean) | null = null;
installReactNativeMock({
  Platform: platform,
  LayoutAnimation: { configureNext: noop, Presets: { easeInEaseOut: {} } },
  BackHandler: {
    addEventListener: (_event: string, handler: () => boolean) => {
      hardwareBack = handler;
      return { remove: noop };
    },
  },
  Keyboard: {
    addListener: (event: string, handler: (event: unknown) => void) => {
      keyboardListeners[event] = handler;
      return { remove: noop };
    },
  },
});
installHapticsMock();
mockModule('expo-keep-awake', { useKeepAwake: noop });
mockModule('react-native-safe-area-context', {
  useSafeAreaInsets: () => ({ top: 11, bottom: 22, left: 0, right: 0 }),
});
mockModule('../../src/database/db', {
  getCompletedWorkoutsForExercises: async () => ({}),
  getExerciseGymScope: async () => undefined,
});

type Call = [string, ...unknown[]];
const calls: Call[] = [];
const rec =
  (name: string, result?: () => unknown) =>
  (...args: unknown[]) => {
    calls.push([name, ...args]);
    return result?.();
  };
const callsOf = (name: string) => calls.filter(c => c[0] === name).map(c => c.slice(1));

const WORKOUT_FNS = [
  'minimizeWorkout',
  'addExerciseToWorkout',
  'addExercisesToWorkout',
  'removeExerciseFromWorkout',
  'moveExercise',
  'moveExerciseToIndex',
  'swapExercise',
  'addSet',
  'insertWarmupSets',
  'unlinkSuperset',
  'setSupersetGroup',
  'restoreSet',
  'moveSet',
  'updateSet',
  'updateExerciseNotes',
  'updateExerciseRestTimer',
  'setExerciseTrackingType',
  'updateWorkoutDuration',
  'toggleSetComplete',
  'cancelWorkout',
  'toggleExerciseExpanded',
  'setExerciseExpanded',
  'expandAllExercises',
  'collapseAllExercises',
  'setActiveStopwatch',
];
const SETTINGS_FNS = [
  'setShowRpeColumn',
  'setExerciseTrackingType',
  'setStickyNote',
  'setExerciseUnit',
];

let removeSetResult: unknown = null;
let finishResult: () => Promise<Workout | null> = async () => null;
let setActiveGymImpl: (id: string) => Promise<void> = async () => {};
const ctx: Record<string, any> = {};
const settings: Record<string, any> = {};
const dialogs = createDialogRecorder();
installDialogMock(dialogs);

mockModule('../../src/context/WorkoutContext', {
  useWorkout: () => ctx,
  useIsRestTimerActive: () => false,
});
mockModule('../../src/context/SettingsContext', { useSettings: () => settings });

const NOW = Date.parse('2026-12-13T12:00:00.000Z');
const realNow = Date.now;

function exercise(id: string, over: Partial<Exercise> = {}): Exercise {
  return {
    id,
    name: `Exercise ${id}`,
    category: 'strength',
    equipment: 'barbell',
    primaryMuscles: ['chest'],
    ...over,
  };
}
function set(id: string, n: number, over: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id,
    setNumber: n,
    type: 'normal',
    weightKg: 0,
    reps: 0,
    isCompleted: false,
    ...over,
  };
}
function active(
  id: string,
  sets: WorkoutSet[],
  over: Partial<ActiveExercise> = {},
): ActiveExercise {
  return {
    id: `we-${id}`,
    exerciseId: id,
    exercise: exercise(id),
    restTimerSeconds: 90,
    sets,
    ...over,
  };
}
function workout(exercises: ActiveExercise[], over: Partial<Workout> = {}): Workout {
  return {
    id: 'wo',
    name: 'Push',
    gymId: 'g1',
    startTime: new Date(NOW - 30 * 60_000).toISOString(),
    durationSeconds: 0,
    totalVolumeKg: 0,
    exercises,
    ...over,
  };
}
const bench = () =>
  active('bench', [
    set('b1', 1, { weightKg: 100, reps: 5, isCompleted: true, isWeightEdited: true }),
    set('b2', 2, { previousWeightKg: 95, previousReps: 6 }),
  ]);
const squat = () => active('squat', [set('s1', 1)]);

type Controller = ReturnType<
  typeof import('../../src/screens/activeWorkout/useActiveWorkoutController').useActiveWorkoutController
>;

interface Rig {
  ctl: Controller;
  finished: Workout[];
  rerender: () => void;
  unmount: () => void;
}

async function setup(
  w: Workout | null = workout([bench(), squat()]),
  settingsOver: Record<string, any> = {},
  locale?: 'de',
): Promise<Rig> {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Date.now = () => NOW;
  platform.OS = 'web';
  calls.length = 0;
  dialogs.reset();
  removeSetResult = null;
  finishResult = async () => null;
  setActiveGymImpl = async () => {};
  hardwareBack = null;
  for (const key of Object.keys(keyboardListeners)) delete keyboardListeners[key];
  for (const name of WORKOUT_FNS) ctx[name] = rec(name);
  ctx.removeSet = rec('removeSet', () => removeSetResult);
  ctx.finishWorkout = (...args: unknown[]) => {
    calls.push(['finishWorkout', ...args]);
    return finishResult();
  };
  ctx.setActiveGym = (id: string) => {
    calls.push(['setActiveGym', id]);
    return setActiveGymImpl(id);
  };
  Object.assign(ctx, {
    activeWorkout: w,
    expandedExercises: {},
    gyms: [
      { id: 'g1', name: 'Home', isDefault: true, color: '#fff', createdAt: '' },
      { id: 'g2', name: 'Club', isDefault: false, color: '#000', createdAt: '' },
    ],
    activeGym: undefined,
    activeStopwatch: null,
  });
  for (const name of SETTINGS_FNS)
    settings[name] = rec(`settings.${name}`, () => Promise.resolve());
  Object.assign(settings, {
    unit: 'kg',
    gymTrackingEnabled: true,
    trackingTypesEnabled: false,
    overloadEnabled: true,
    showRpeColumn: false,
    stickyNotes: { bench: 'seat 4' },
    exerciseUnits: {},
    oneRmFormula: 'average',
    ...settingsOver,
  });
  const { useActiveWorkoutController } =
    await import('../../src/screens/activeWorkout/useActiveWorkoutController');
  const finished: Workout[] = [];
  const rig = { finished } as Rig;
  function Logger(_props: { tick: number }) {
    rig.ctl = useActiveWorkoutController({ onFinish: summary => finished.push(summary) });
    return null;
  }
  let renderer!: TestRenderer.ReactTestRenderer;
  const { I18nProvider } = await import('../../src/i18n');
  const element = (tick: number) => {
    const logger = React.createElement(Logger, { key: 'logger', tick });
    return locale
      ? React.createElement(I18nProvider, { initialLocale: locale, children: logger })
      : logger;
  };
  let tick = 0;
  await act(async () => {
    renderer = TestRenderer.create(element(tick));
  });
  rig.rerender = () => act(() => renderer.update(element(++tick)));
  let unmounted = false;
  rig.unmount = () => {
    if (unmounted) return;
    unmounted = true;
    act(() => renderer.unmount());
  };
  current = rig;
  return rig;
}

let current: Rig | null = null;
// Runs after a failing test too: restores the pinned clock and unmounts the hook.
afterEach(() => {
  Date.now = realNow;
  current?.unmount();
  current = null;
});

/** Opens the exercise's options menu the way the card's "..." button does. */
function openMenu(rig: Rig, ex: ActiveExercise) {
  act(() => rig.ctl.stream.cardHandlers.onOpenMenu(ex));
}

test('the header reports the workout, its progress and the gym', async () => {
  const rig = await setup();
  const { header } = rig.ctl;
  assert.equal(header.workoutName, 'Push');
  assert.equal(header.completedSetsCount, 1);
  assert.equal(header.totalSetsCount, 3);
  assert.equal(header.liveVolume, 500);
  assert.equal(header.gymName, 'Home');
  assert.equal(header.showGym, true);
  assert.equal(header.topInset, 11);
});

test('the Android back button minimizes the workout instead of leaving', async () => {
  await setup();
  assert.equal(hardwareBack!(), true);
  assert.deepEqual(callsOf('minimizeWorkout'), [[]]);
});

test('the keyboard height is exposed while it is showing and cleared when it hides', async () => {
  const rig = await setup();
  act(() => keyboardListeners.keyboardDidShow({ endCoordinates: { height: 300 } }));
  assert.equal(rig.ctl.stream.keyboardHeight, 300);
  const raised = rig.ctl.overlays.bottomOffset;
  act(() => keyboardListeners.keyboardDidHide({}));
  assert.equal(rig.ctl.stream.keyboardHeight, 0);
  assert.ok(raised > rig.ctl.overlays.bottomOffset, 'floating overlays rise above the keyboard');
});

test('the exercise menu moves, swaps and removes the exercise it was opened for', async () => {
  const rig = await setup();
  const squatEx = rig.ctl.stream.exercises[1];
  openMenu(rig, squatEx);
  const menu = () => rig.ctl.modals.exerciseMenu;
  assert.equal(menu().exercise, squatEx);
  assert.equal(menu().exerciseIndex, 1);
  assert.equal(menu().exerciseCount, 2);
  act(() => menu().onMoveUp());
  assert.deepEqual(callsOf('moveExercise'), [['we-squat', -1]]);
  assert.equal(menu().exercise, null, 'the menu closes after the action');

  openMenu(rig, rig.ctl.stream.exercises[0]);
  act(() => menu().onMoveDown());
  assert.deepEqual(callsOf('moveExercise')[1], ['we-bench', 1]);

  openMenu(rig, squatEx);
  act(() => menu().onSwap());
  assert.equal(rig.ctl.modals.exercisePicker.visible, true);
  assert.equal(rig.ctl.modals.exercisePicker.title, en('logger.exerciseMenu.swap'));
  assert.equal(rig.ctl.modals.exercisePicker.multiSelect, false);
  const row = exercise('row');
  act(() => rig.ctl.modals.exercisePicker.onSelectMultiple([row]));
  assert.equal(callsOf('addExercisesToWorkout').length, 0, 'swapping never adds');
  act(() => rig.ctl.modals.exercisePicker.onSelectExercise(row));
  assert.deepEqual(callsOf('swapExercise'), [['we-squat', row]]);
  assert.equal(callsOf('addExerciseToWorkout').length, 0);
  act(() => rig.ctl.modals.exercisePicker.onClose());
  assert.equal(rig.ctl.modals.exercisePicker.visible, false);

  dialogs.answers.push(false, true);
  openMenu(rig, squatEx);
  await act(async () => {
    await menu().onRemoveExercise();
  });
  assert.equal(dialogs.confirms[0].title, en('logger.removeExercise.title'));
  assert.equal(dialogs.confirms[0].destructive, true);
  assert.deepEqual(callsOf('removeExerciseFromWorkout'), [], 'declined: nothing removed');
  openMenu(rig, squatEx);
  await act(async () => {
    await menu().onRemoveExercise();
  });
  assert.deepEqual(callsOf('removeExerciseFromWorkout'), [['we-squat']]);
});

test('adding exercises from the picker goes to the workout', async () => {
  const rig = await setup();
  act(() => rig.ctl.stream.onAddExercise());
  const picker = () => rig.ctl.modals.exercisePicker;
  assert.equal(picker().visible, true);
  assert.equal(picker().multiSelect, true);
  const row = exercise('row');
  const curl = exercise('curl');
  act(() => picker().onSelectExercise(row));
  act(() => picker().onSelectMultiple([row, curl]));
  assert.deepEqual(callsOf('addExerciseToWorkout'), [[row]]);
  assert.deepEqual(callsOf('addExercisesToWorkout'), [[[row, curl]]]);
});

test('menu entries open their own editors for the chosen exercise', async () => {
  const rig = await setup(workout([bench(), squat()]), { trackingTypesEnabled: true });
  const benchEx = rig.ctl.stream.exercises[0];
  const m = () => rig.ctl.modals;

  openMenu(rig, benchEx);
  act(() => m().exerciseMenu.onViewDetails());
  assert.equal(m().detail.visible, true);
  assert.equal(m().detail.exercise, benchEx.exercise);
  act(() => m().detail.onClose());
  assert.equal(m().detail.visible, false);

  openMenu(rig, benchEx);
  act(() => m().exerciseMenu.onSetRestTimer());
  assert.equal(m().restWheel.visible, true);
  assert.equal(m().restWheel.initialSeconds, 90);
  assert.equal(m().restWheel.exerciseName, 'Exercise bench');
  act(() => m().restWheel.onSave(150));
  assert.deepEqual(callsOf('updateExerciseRestTimer'), [['we-bench', 150]]);
  act(() => m().restWheel.onClose());
  assert.equal(m().restWheel.visible, false);

  openMenu(rig, benchEx);
  act(() => m().exerciseMenu.onChangeTrackingType());
  assert.equal(m().trackingType.visible, true);
  assert.equal(m().trackingType.selectedType, 'weight_reps');
  act(() => m().trackingType.onSelect('duration'));
  assert.deepEqual(callsOf('setExerciseTrackingType'), [['we-bench', 'duration']]);
  assert.deepEqual(callsOf('settings.setExerciseTrackingType'), [['bench', 'duration']]);
  act(() => m().trackingType.onClose());

  openMenu(rig, benchEx);
  act(() => m().exerciseMenu.onChangeWeightUnit());
  assert.equal(m().exerciseUnit.visible, true);
  assert.equal(m().exerciseUnit.exerciseId, 'bench');
  act(() => m().exerciseUnit.onSelect('lb'));
  assert.deepEqual(callsOf('settings.setExerciseUnit'), [['bench', 'lb']]);
  act(() => m().exerciseUnit.onClose());
  assert.equal(m().exerciseUnit.visible, false);

  openMenu(rig, benchEx);
  act(() => m().exerciseMenu.onEditPinnedNote());
  assert.equal(m().pinnedNote.visible, true);
  assert.equal(m().pinnedNote.note, 'seat 4');
  act(() => m().pinnedNote.onSave('seat 5'));
  assert.deepEqual(callsOf('settings.setStickyNote'), [['bench', 'seat 5']]);
  act(() => m().pinnedNote.onClose());
  assert.equal(m().pinnedNote.visible, false);

  openMenu(rig, benchEx);
  act(() => m().exerciseMenu.onEditNote());
  assert.equal(rig.ctl.stream.editingNoteExId, 'we-bench');
  assert.deepEqual(callsOf('setExerciseExpanded'), [['we-bench', true]]);
  act(() => rig.ctl.stream.cardHandlers.onStartEditingNote(null));
  assert.equal(rig.ctl.stream.editingNoteExId, null);

  openMenu(rig, benchEx);
  act(() => m().exerciseMenu.onReorderAll());
  assert.equal(m().reorder.visible, true);
  act(() => m().reorder.onMoveExercise('we-bench', 1));
  act(() => m().reorder.onMoveExerciseToIndex('we-bench', 1));
  assert.deepEqual(callsOf('moveExercise'), [['we-bench', 1]]);
  assert.deepEqual(callsOf('moveExerciseToIndex'), [['we-bench', 1]]);
  act(() => m().reorder.onClose());
  assert.equal(m().reorder.visible, false);
});

test('superset editing from the menu and from the editor reaches the workout', async () => {
  const rig = await setup(workout([bench(), squat()]));
  const benchEx = rig.ctl.stream.exercises[0];
  const m = () => rig.ctl.modals;
  openMenu(rig, benchEx);
  act(() => m().exerciseMenu.onEditSuperset());
  assert.equal(m().superset.visible, true);
  assert.equal(m().superset.currentExerciseId, 'we-bench');
  assert.deepEqual(
    m().superset.exercises.map(e => [e.id, e.name, e.setsCount]),
    [
      ['we-bench', 'Exercise bench', 2],
      ['we-squat', 'Exercise squat', 1],
    ],
  );
  act(() => m().superset.onSaveSuperset(['we-bench', 'we-squat']));
  assert.deepEqual(callsOf('setSupersetGroup'), [[['we-bench', 'we-squat']]]);
  assert.equal(m().superset.visible, false);
  act(() => rig.ctl.stream.onOpenSupersetEditor('we-squat'));
  act(() => m().superset.onUngroupSuperset('we-squat'));
  assert.deepEqual(callsOf('unlinkSuperset'), [['we-squat']]);
  assert.equal(m().superset.visible, false);
  openMenu(rig, benchEx);
  act(() => m().exerciseMenu.onUngroupSuperset());
  assert.deepEqual(callsOf('unlinkSuperset')[1], ['we-bench']);
  act(() => m().superset.onClose());
});

test('the plate calculator starts from the first set and writes the chosen weight back', async () => {
  const rig = await setup();
  const benchEx = rig.ctl.stream.exercises[0];
  openMenu(rig, benchEx);
  act(() => rig.ctl.modals.exerciseMenu.onOpenPlateCalculator());
  const plate = () => rig.ctl.modals.plateCalculator;
  assert.equal(plate().visible, true);
  assert.equal(plate().initialWeight, 100);
  act(() => plate().onApply(120));
  assert.deepEqual(callsOf('updateSet'), [
    ['we-bench', 'b1', { weightKg: 120, isWeightEdited: true }],
  ]);
  act(() => plate().onClose());
  assert.equal(plate().visible, false);
  openMenu(rig, rig.ctl.stream.exercises[1]);
  act(() => rig.ctl.modals.exerciseMenu.onOpenPlateCalculator());
  assert.equal(plate().initialWeight, 60, 'an empty first set falls back to 60');
});

test('quick warm-up adds one half-weight set before the working sets', async () => {
  const rig = await setup();
  openMenu(rig, rig.ctl.stream.exercises[0]);
  act(() => rig.ctl.modals.exerciseMenu.onQuickWarmup());
  assert.deepEqual(callsOf('insertWarmupSets'), [['we-bench', [{ weightKg: 50, reps: 8 }], false]]);
  openMenu(rig, rig.ctl.stream.exercises[1]);
  act(() => rig.ctl.modals.exerciseMenu.onQuickWarmup());
  assert.deepEqual(
    callsOf('insertWarmupSets')[1],
    ['we-squat', [{ weightKg: 30, reps: 8 }], false],
    'with no weight yet it starts from a 60 kg working weight',
  );
});

test('the warm-up calculator applies its sets to the exercise and closes', async () => {
  const rig = await setup();
  openMenu(rig, rig.ctl.stream.exercises[0]);
  act(() => rig.ctl.modals.exerciseMenu.onWarmupCalculator());
  const warmup = () => rig.ctl.modals.warmup;
  assert.equal(warmup().visible, true);
  assert.equal(warmup().activeExercise?.id, 'we-bench');
  act(() => warmup().onApplyWarmupSets([{ weightKg: 40, reps: 8 }], true));
  assert.deepEqual(callsOf('insertWarmupSets'), [['we-bench', [{ weightKg: 40, reps: 8 }], true]]);
  assert.equal(warmup().visible, false);
});

test('quick warm-up works in the unit of the exercise', async () => {
  const rig = await setup(workout([bench()]), { unit: 'lb' });
  openMenu(rig, rig.ctl.stream.exercises[0]);
  assert.equal(rig.ctl.modals.exerciseMenu.weightUnit, 'lb');
  act(() => rig.ctl.modals.exerciseMenu.onQuickWarmup());
  const [, sets] = callsOf('insertWarmupSets')[0] as [string, Array<{ weightKg: number }>];
  // 100 kg is 220 lb; half of it rounded to a 5 lb step is 110 lb.
  assert.ok(Math.abs(sets[0].weightKg - 110 / 2.2046226218) < 0.01);
});

test('finishing with no completed sets asks first, and a declined prompt keeps the workout open', async () => {
  const rig = await setup(workout([squat()]));
  dialogs.answers.push(false);
  await act(async () => {
    await rig.ctl.header.onFinish();
  });
  assert.equal(dialogs.confirms[0].title, en('logger.finishConfirm.title'));
  assert.deepEqual(callsOf('finishWorkout'), []);
  assert.equal(rig.finished.length, 0);
});

test('finishing hands the saved workout to the caller', async () => {
  const rig = await setup();
  const summary = workout([bench()], { id: 'saved' });
  finishResult = async () => summary;
  await act(async () => {
    await rig.ctl.header.onFinish();
  });
  assert.equal(dialogs.confirms.length, 0, 'a workout with a completed set needs no prompt');
  assert.deepEqual(callsOf('finishWorkout'), [[undefined]]);
  assert.deepEqual(rig.finished, [summary]);
  assert.equal(rig.ctl.header.isFinishing, false);
});

test('a finish that returns nothing, or throws, raises the matching save dialog', async () => {
  const rig = await setup();
  await act(async () => {
    await rig.ctl.header.onFinish();
  });
  assert.deepEqual(dialogs.notices, [
    { title: en('logger.saveFailed.title'), message: en('logger.saveFailed.message') },
  ]);
  finishResult = async () => {
    throw new Error('disk full');
  };
  await act(async () => {
    await rig.ctl.header.onFinish();
  });
  assert.deepEqual(dialogs.notices[1], {
    title: en('logger.saveError.title'),
    message: `${en('logger.saveError.message')}\ndisk full`,
  });
  assert.equal(rig.finished.length, 0);
  assert.equal(rig.ctl.header.isFinishing, false);
});

test('in German a failed save and a failed gym switch lead with a German sentence', async () => {
  const rig = await setup(undefined, {}, 'de');
  finishResult = async () => {
    throw new Error('Cannot finish workout: no active workout');
  };
  await act(async () => {
    await rig.ctl.header.onFinish();
  });
  assert.deepEqual(dialogs.notices, [
    {
      title: translate('de', 'logger.saveError.title'),
      message: `${translate('de', 'logger.saveError.message')}\nCannot finish workout: no active workout`,
    },
  ]);
  setActiveGymImpl = async () => {
    throw new Error('unknown gym');
  };
  act(() => rig.ctl.header.onOpenMenu());
  act(() => rig.ctl.modals.workoutMenu.onChangeGym());
  await act(async () => {
    await assert.rejects(rig.ctl.modals.gymPicker.onSelect('g3'), /unknown gym/);
  });
  assert.deepEqual(dialogs.notices[1], {
    title: translate('de', 'logger.gymError.title'),
    message: `${translate('de', 'logger.gymError.message')}\nunknown gym`,
  });
});

test('a workout open for hours asks for the real duration before it is finished', async () => {
  const long = workout([bench()], {
    startTime: new Date(NOW - 6 * 3600_000).toISOString(),
  });
  const rig = await setup(long);
  finishResult = async () => long;
  await act(async () => {
    await rig.ctl.header.onFinish();
  });
  assert.deepEqual(callsOf('finishWorkout'), []);
  const duration = () => rig.ctl.modals.duration;
  assert.equal(duration().visible, true);
  assert.equal(duration().showSafetyPrompt, true);
  assert.equal(duration().initialDurationSeconds, 6 * 3600);
  await act(async () => {
    duration().onSave(5400);
  });
  assert.deepEqual(callsOf('finishWorkout'), [[5400]]);
  assert.equal(duration().visible, false);
  assert.deepEqual(rig.finished, [long]);
});

test('adjusting the duration from the header or menu rewrites it; closing changes nothing', async () => {
  const rig = await setup();
  act(() => rig.ctl.header.onOpenDuration());
  const duration = () => rig.ctl.modals.duration;
  assert.equal(duration().visible, true);
  assert.equal(duration().showSafetyPrompt, false);
  assert.equal(duration().initialDurationSeconds, 1800);
  act(() => duration().onSave(2400));
  assert.deepEqual(callsOf('updateWorkoutDuration'), [[2400]]);
  assert.equal(duration().visible, false);
  act(() => rig.ctl.header.onOpenMenu());
  act(() => rig.ctl.modals.workoutMenu.onAdjustDuration());
  assert.equal(duration().visible, true);
  assert.equal(rig.ctl.modals.workoutMenu.visible, false);
  act(() => duration().onClose());
  assert.equal(duration().visible, false);
  assert.equal(callsOf('updateWorkoutDuration').length, 1);
});

test('the workout menu expands, collapses, reorders, toggles RPE and closes itself', async () => {
  const rig = await setup(workout([bench(), squat()]), { showRpeColumn: true });
  const menu = () => rig.ctl.modals.workoutMenu;
  act(() => rig.ctl.header.onOpenMenu());
  assert.equal(menu().visible, true);
  assert.equal(menu().workoutName, 'Push');
  act(() => menu().onExpandAll());
  assert.equal(menu().visible, false);
  act(() => rig.ctl.header.onOpenMenu());
  act(() => menu().onCollapseAll());
  assert.deepEqual(callsOf('expandAllExercises'), [[]]);
  assert.deepEqual(callsOf('collapseAllExercises'), [[]]);
  act(() => rig.ctl.header.onOpenMenu());
  act(() => menu().onReorder());
  assert.equal(rig.ctl.modals.reorder.visible, true);
  assert.equal(menu().visible, false);
  act(() => rig.ctl.header.onOpenMenu());
  act(() => menu().onToggleRpeColumn());
  assert.deepEqual(callsOf('settings.setShowRpeColumn'), [[false]]);
  assert.equal(menu().visible, false);
});

test('discarding asks for confirmation and only then cancels the workout', async () => {
  const rig = await setup();
  dialogs.answers.push(false, true);
  await act(async () => {
    await rig.ctl.modals.workoutMenu.onDiscard();
  });
  assert.equal(dialogs.confirms[0].title, en('logger.discardConfirm.title'));
  assert.equal(dialogs.confirms[0].destructive, true);
  assert.deepEqual(callsOf('cancelWorkout'), []);
  await act(async () => {
    await rig.ctl.modals.workoutMenu.onDiscard();
  });
  assert.deepEqual(callsOf('cancelWorkout'), [[]]);
});

test('switching gym goes through the picker and reports a failure', async () => {
  const rig = await setup();
  act(() => rig.ctl.header.onOpenMenu());
  act(() => rig.ctl.modals.workoutMenu.onChangeGym());
  const picker = () => rig.ctl.modals.gymPicker;
  assert.equal(picker().visible, true);
  assert.equal(picker().title, en('logger.gymPicker.title'));
  assert.equal(picker().selectedGymId, 'g1');
  await act(async () => {
    await picker().onSelect('g2');
  });
  assert.deepEqual(callsOf('setActiveGym'), [['g2']]);
  setActiveGymImpl = async () => {
    throw new Error('unknown gym');
  };
  await act(async () => {
    await assert.rejects(picker().onSelect('g3'), /unknown gym/);
  });
  assert.deepEqual(dialogs.notices, [
    {
      title: en('logger.gymError.title'),
      message: `${en('logger.gymError.message')}\nunknown gym`,
    },
  ]);
  act(() => picker().onClose());
  assert.equal(picker().visible, false);
});

test('turning gym tracking off closes the gym picker', async () => {
  const rig = await setup();
  act(() => rig.ctl.header.onOpenMenu());
  act(() => rig.ctl.modals.workoutMenu.onChangeGym());
  assert.equal(rig.ctl.modals.gymPicker.visible, true);
  settings.gymTrackingEnabled = false;
  rig.rerender();
  assert.equal(rig.ctl.modals.gymPicker.visible, false);
  assert.equal(rig.ctl.header.showGym, false);
});

test('the set options sheet changes type, RPE, order and weight of one set', async () => {
  const w = workout([
    active('bench', [
      set('w', 1, { weightKg: 100, reps: 5, isCompleted: true, isWeightEdited: true }),
      set('d', 2),
    ]),
  ]);
  const rig = await setup(w);
  const target = w.exercises[0].sets[1];
  act(() => rig.ctl.stream.cardHandlers.onOpenSetOptions('we-bench', 'Exercise bench', target));
  const options = () => rig.ctl.modals.setOptions;
  assert.equal(options().target?.set.id, 'd');
  assert.equal(options().bottomInset, 22);
  act(() => options().onSelectType('drop'));
  assert.deepEqual(callsOf('updateSet')[0], [
    'we-bench',
    'd',
    { type: 'drop', weightKg: 80, isWeightEdited: true },
  ]);
  assert.equal(options().target?.set.type, 'drop');
  assert.equal(options().target?.set.weightKg, 80);
  act(() => options().onSelectType('warmup'));
  assert.deepEqual(callsOf('updateSet')[1], ['we-bench', 'd', { type: 'warmup' }]);
  act(() => options().onSelectRpe(8.5));
  assert.deepEqual(callsOf('updateSet')[2], ['we-bench', 'd', { rpe: 8.5 }]);
  assert.equal(options().target?.set.rpe, 8.5);
  act(() => options().onSelectRpe(null));
  assert.deepEqual(callsOf('updateSet')[3], ['we-bench', 'd', { rpe: undefined }]);
  act(() => options().onMoveSet(-1));
  assert.deepEqual(callsOf('moveSet'), [['we-bench', 'd', -1]]);
  act(() => options().onSetDropWeight(70));
  assert.deepEqual(callsOf('updateSet')[4], [
    'we-bench',
    'd',
    { weightKg: 70, isWeightEdited: true },
  ]);
  assert.equal(options().target?.set.weightKg, 70);
  act(() => options().onClose());
  assert.equal(options().target, null);
});

test('the set options sheet can open the plate calculator or delete the set', async () => {
  const rig = await setup();
  const target = rig.ctl.stream.exercises[0].sets[0];
  act(() => rig.ctl.stream.cardHandlers.onOpenSetOptions('we-bench', 'Exercise bench', target));
  act(() => rig.ctl.modals.setOptions.onOpenPlateCalculator());
  assert.equal(rig.ctl.modals.setOptions.target, null);
  assert.equal(rig.ctl.modals.plateCalculator.visible, true);
  assert.equal(rig.ctl.modals.plateCalculator.initialWeight, 100);
  act(() => rig.ctl.modals.plateCalculator.onApply(105));
  assert.deepEqual(callsOf('updateSet'), [
    ['we-bench', 'b1', { weightKg: 105, isWeightEdited: true }],
  ]);

  removeSetResult = { activeExerciseId: 'we-bench', set: target, index: 0 };
  act(() => rig.ctl.stream.cardHandlers.onOpenSetOptions('we-bench', 'Exercise bench', target));
  act(() => rig.ctl.modals.setOptions.onDeleteSet());
  assert.deepEqual(callsOf('removeSet'), [['we-bench', 'b1']]);
  assert.equal(rig.ctl.modals.setOptions.target, null);
});

test('every set sheet action is a no-op while no set is selected', async () => {
  const rig = await setup();
  const options = rig.ctl.modals.setOptions;
  act(() => {
    options.onSelectType('drop');
    options.onSelectRpe(7);
    options.onMoveSet(1);
    options.onSetDropWeight(50);
    options.onOpenPlateCalculator();
    options.onDeleteSet();
  });
  assert.deepEqual(calls, []);
});

test('deleting a set offers an undo that restores it, and a newer delete replaces the offer', async () => {
  const rig = await setup();
  const first = rig.ctl.stream.exercises[0].sets[0];
  const second = rig.ctl.stream.exercises[0].sets[1];
  const undo = () => rig.ctl.overlays.setUndo;
  assert.equal(undo().visible, false);
  removeSetResult = { activeExerciseId: 'we-bench', set: second, index: 1 };
  act(() => rig.ctl.stream.cardHandlers.onRemoveSet('we-bench', 'b2'));
  assert.equal(undo().visible, true);
  assert.equal(undo().message, en('logger.setDeleted', { n: 2 }));
  assert.equal(undo().actionLabel, en('common.undo'));
  const firstKey = undo().toastKey;
  removeSetResult = { activeExerciseId: 'we-bench', set: first, index: 0 };
  act(() => rig.ctl.stream.cardHandlers.onRemoveSet('we-bench', 'b1'));
  assert.equal(undo().message, en('logger.setDeleted', { n: 1 }));
  assert.ok(undo().toastKey > firstKey);
  act(() => undo().onUndo());
  assert.deepEqual(callsOf('restoreSet'), [
    [{ activeExerciseId: 'we-bench', set: first, index: 0 }],
  ]);
  assert.equal(undo().visible, false);
  removeSetResult = null;
  act(() => rig.ctl.stream.cardHandlers.onRemoveSet('we-bench', 'nope'));
  assert.equal(undo().visible, false, 'a delete that removed nothing offers no undo');
  removeSetResult = { activeExerciseId: 'we-bench', set: second, index: 1 };
  act(() => rig.ctl.stream.cardHandlers.onRemoveSet('we-bench', 'b2'));
  act(() => undo().onExpire());
  assert.equal(undo().visible, false);
  act(() => undo().onUndo());
  assert.equal(callsOf('restoreSet').length, 1, 'nothing left to undo');
});

test('"use last time" copies the previous weight and reps into an open set only', async () => {
  const rig = await setup();
  const [done1, open] = rig.ctl.stream.exercises[0].sets;
  act(() => rig.ctl.stream.cardHandlers.onApplyPrevious('we-bench', done1, '8'));
  act(() => rig.ctl.stream.cardHandlers.onApplyPrevious('we-bench', set('x', 3), '8'));
  assert.deepEqual(callsOf('updateSet'), [], 'completed sets and sets without history are kept');
  act(() => rig.ctl.stream.cardHandlers.onApplyPrevious('we-bench', open, '8'));
  assert.deepEqual(callsOf('updateSet'), [
    ['we-bench', 'b2', { weightKg: 95, reps: 6, isWeightEdited: true }],
  ]);
});

test('applying a next-target suggestion fills only the open working sets', async () => {
  const rig = await setup();
  const ex = active('bench', [
    set('a', 1, { isCompleted: true }),
    set('b', 2),
    set('c', 3, { type: 'warmup' }),
    set('d', 4),
  ]);
  const suggestion = {
    kind: 'add_weight',
    weightKg: 102.5,
    reps: 5,
    reason: 'You hit 5x5 last time.',
  };
  act(() => rig.ctl.stream.onApplyOverload(ex, suggestion as never));
  assert.deepEqual(
    callsOf('updateSet').map(c => c[1]),
    ['b', 'd'],
  );
  assert.deepEqual(callsOf('updateSet')[0][2], { weightKg: 102.5, reps: 5, isWeightEdited: true });
  act(() => rig.ctl.stream.onExplainOverload('102.5 kg x 5', suggestion as never));
  assert.deepEqual(dialogs.notices, [
    {
      title: en('logger.overload.nextTarget', { label: '102.5 kg x 5' }),
      message: 'You hit 5x5 last time.',
    },
  ]);
});

test('completing a set in a superset cues the next exercise and expands it', async () => {
  const a = active('a', [set('a1', 1, { weightKg: 10, reps: 5 })], { supersetId: 'ss' });
  const b = active('b', [set('b1', 1, { weightKg: 10, reps: 5 })], { supersetId: 'ss' });
  const rig = await setup(workout([a, b]));
  act(() => rig.ctl.stream.cardHandlers.onToggleSet('we-a', 'a1'));
  assert.deepEqual(callsOf('toggleSetComplete'), [['we-a', 'a1']]);
  assert.deepEqual(callsOf('setExerciseExpanded'), [['we-b', true]]);
  assert.ok(rig.ctl.overlays.nextUpCue?.includes('Exercise b'));
  act(() => rig.ctl.overlays.onDismissNextUpCue());
  assert.equal(rig.ctl.overlays.nextUpCue, null);
  act(() => rig.ctl.stream.cardHandlers.onToggleSet('we-a', 'a1'));
  assert.equal(callsOf('toggleSetComplete').length, 2);
  assert.ok(
    (rig.ctl.overlays.nextUpCue as string | null)?.includes('Exercise b'),
    'a dismissed cue comes back with the next set',
  );
});

test('the stopwatch is held by the workout provider and the card handler toggles it', async () => {
  const rig = await setup();
  act(() => rig.ctl.stream.cardHandlers.onToggleStopwatch('we-squat', 's1'));
  assert.deepEqual(callsOf('setActiveStopwatch'), [
    [{ exerciseId: 'we-squat', setId: 's1', startedAt: NOW }],
  ]);
});

test('simple card handlers go straight to the workout', async () => {
  const rig = await setup();
  const h = rig.ctl.stream.cardHandlers;
  act(() => h.onToggleExpanded('we-bench'));
  act(() => h.onCommitNotes('we-bench', 'slow'));
  act(() => h.onUpdateSet('we-bench', 'b1', { reps: 6 }));
  act(() => h.onAddSet('we-bench'));
  assert.deepEqual(callsOf('toggleExerciseExpanded'), [['we-bench']]);
  assert.deepEqual(callsOf('updateExerciseNotes'), [['we-bench', 'slow']]);
  assert.deepEqual(callsOf('updateSet'), [['we-bench', 'b1', { reps: 6 }]]);
  assert.deepEqual(callsOf('addSet'), [['we-bench']]);
  act(() => h.onOpenDetail(exercise('bench')));
  assert.equal(rig.ctl.modals.detail.visible, true);
  act(() => h.onOpenRestWheel(rig.ctl.stream.exercises[1]));
  assert.equal(rig.ctl.modals.restWheel.exerciseName, 'Exercise squat');
});

test('with no workout the controller is empty and finishing does nothing', async () => {
  const rig = await setup(null);
  assert.equal(rig.ctl.header.workoutName, '');
  assert.deepEqual(rig.ctl.stream.exercises, []);
  assert.equal(rig.ctl.modals.exerciseMenu.exerciseCount, 0);
  await act(async () => {
    await rig.ctl.header.onFinish();
  });
  assert.deepEqual(calls, []);
});

test('menu actions do nothing without an open menu', async () => {
  const rig = await setup();
  const menu = rig.ctl.modals.exerciseMenu;
  await act(async () => {
    menu.onMoveUp();
    menu.onMoveDown();
    menu.onSwap();
    menu.onSetRestTimer();
    menu.onChangeTrackingType();
    menu.onChangeWeightUnit();
    menu.onOpenPlateCalculator();
    menu.onQuickWarmup();
    menu.onWarmupCalculator();
    menu.onEditSuperset();
    menu.onUngroupSuperset();
    menu.onEditNote();
    menu.onEditPinnedNote();
    await menu.onRemoveExercise();
  });
  assert.deepEqual(calls, []);
  assert.deepEqual(dialogs.confirms, []);
});

test('focusing an input hidden behind the keyboard scrolls it into view from the current position', async t => {
  const rig = await setup();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const scrolls: unknown[] = [];
  (rig.ctl.stream.scrollRef as { current: unknown }).current = {
    scrollTo: (options: unknown) => scrolls.push(options),
  };
  act(() => rig.ctl.stream.onScroll({ nativeEvent: { contentOffset: { y: 40 } } }));
  // An input whose bottom edge (700 + 40) is below the area above the 280 px keyboard allowance.
  const hidden = { measureInWindow: (cb: (...n: number[]) => void) => cb(0, 700, 0, 40) };
  act(() => rig.ctl.stream.cardHandlers.onInputFocus({ target: hidden }));
  assert.deepEqual(scrolls, [], 'the scroll waits for the keyboard to settle');
  t.mock.timers.tick(120);
  assert.deepEqual(scrolls, [{ y: 40 + (740 - (800 - 280 - 24) + 36), animated: true }]);
  const visible = { measureInWindow: (cb: (...n: number[]) => void) => cb(0, 100, 0, 40) };
  act(() => rig.ctl.stream.cardHandlers.onInputFocus({ target: visible }));
  t.mock.timers.tick(120);
  assert.equal(scrolls.length, 1, 'an input that is already visible does not scroll');
});
