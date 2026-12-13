import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { translate } from '../../src/i18n';
import type { Exercise, Routine } from '../../src/types';
import { act } from 'react-test-renderer';
import { installReactNativeMock, mockModule } from '../helpers/rntlHarness';
import {
  allTexts,
  byLabel,
  changeByLabel,
  changeByPlaceholder,
  pressByLabel,
  pressByLabelAsync,
  render,
  valueByLabel,
  type Renderer,
} from '../helpers/rendererHelpers';

// Renders the real RoutineEditorModal and drives it the way a user does. Child modals (exercise
// picker, rest wheel, superset editor, action sheet) are replaced by components that expose their
// props, so a test can answer them like the real ones would and assert what the editor then saves.

installReactNativeMock();

const en = (key: Parameters<typeof translate>[1], params?: Record<string, string | number>) =>
  translate('en', key, params);

const saved: unknown[][] = [];
const notices: { title: string; message: string }[] = [];
mockModule('../../src/database/db', {
  saveRoutine: async (...args: unknown[]) => {
    saved.push(args);
    return 'r-new';
  },
});
mockModule('../../src/context/DialogContext', {
  useDialog: () => ({
    notify: (options: { title: string; message: string }) => {
      notices.push(options);
    },
    confirm: async () => false,
  }),
});
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({ defaultRestSeconds: 90 }),
});
mockModule('../../src/hooks/useModalAccessibility', { useModalAccessibility: () => null });
mockModule('../../src/components/MemoizedExerciseVisual', { ExerciseVisual: 'ExerciseVisual' });

type Props = Record<string, any>;
const child: Record<'picker' | 'wheel' | 'superset' | 'sheet', Props> = {
  picker: {},
  wheel: {},
  superset: {},
  sheet: {},
};
const capture = (slot: keyof typeof child) =>
  function Capture(props: Props) {
    child[slot] = props;
    return null;
  };
mockModule('../../src/components/ExercisePickerModal', {
  ExercisePickerModal: capture('picker'),
});
mockModule('../../src/components/RestTimeWheelModal', { RestTimeWheelModal: capture('wheel') });
mockModule('../../src/components/SupersetModal', { SupersetModal: capture('superset') });
mockModule('../../src/components/ui', {
  AppTouchable: 'TouchableOpacity',
  IconButton: 'TouchableOpacity',
  ActionSheet: capture('sheet'),
});

const { RoutineEditorModal } =
  require('../../src/components/RoutineEditorModal') as typeof import('../../src/components/RoutineEditorModal');

const bench: Exercise = {
  id: 'bench',
  name: 'Bench Press',
  category: 'strength',
  equipment: 'barbell',
  primaryMuscles: ['chest'],
};
const row: Exercise = {
  id: 'row',
  name: 'Barbell Row',
  category: 'strength',
  equipment: 'barbell',
  primaryMuscles: ['back'],
};
const curl: Exercise = {
  id: 'curl',
  name: 'Curl',
  category: 'strength',
  equipment: 'dumbbell',
  primaryMuscles: ['biceps'],
};

function routine(): Routine {
  return {
    id: 'r1',
    name: 'Push A',
    folderName: 'Upper/Lower',
    notes: 'heavy day',
    createdAt: '',
    exercises: [
      {
        id: 'ri1',
        exerciseId: 'bench',
        exercise: bench,
        orderIndex: 0,
        targetSets: 4,
        targetReps: '6-8',
        restTimerSeconds: 120,
      },
      {
        id: 'ri2',
        exerciseId: 'row',
        exercise: row,
        orderIndex: 1,
        targetSets: 3,
        targetReps: '8-12',
        restTimerSeconds: 90,
      },
    ],
  };
}

let closed = 0;
let savedCallbacks = 0;
function open(routineToEdit?: Routine | null, extra: Props = {}): Renderer {
  saved.length = 0;
  notices.length = 0;
  closed = 0;
  savedCallbacks = 0;
  return render(
    React.createElement(RoutineEditorModal as React.ComponentType<Props>, {
      visible: true,
      routineToEdit,
      onClose: () => closed++,
      onSaved: () => savedCallbacks++,
      ...extra,
    }),
  );
}

const SAVE = en('routines.editor.saveA11y');
const save = (r: Renderer) => pressByLabelAsync(r, SAVE);

/** The routine items passed to saveRoutine, reduced to what the user can set. */
function savedItems() {
  const items = saved[0][2] as Array<Record<string, unknown>>;
  return items.map(i => [i.exerciseId, i.targetSets, i.targetReps, i.restTimerSeconds]);
}

function exerciseNames(r: Renderer): string[] {
  return allTexts(r).filter(text => [bench, row, curl].some(ex => ex.name === text));
}

const swapLabel = (ex: Exercise) => en('routines.editor.swapA11y', { name: ex.name });

test('a new routine starts empty and refuses to save without a name or exercises', async () => {
  const r = open(null);
  assert.ok(allTexts(r).includes(en('routines.createRoutine')));
  assert.ok(allTexts(r).includes(en('routines.editor.emptyTitle')));
  await save(r);
  assert.deepEqual(notices, [{ title: 'Error', message: en('routines.editor.nameRequired') }]);
  changeByPlaceholder(r, en('routines.editor.namePlaceholder'), 'Legs');
  await save(r);
  assert.equal(notices[1].message, en('routines.editor.exercisesRequired'));
  assert.equal(saved.length, 0);
  assert.equal(savedCallbacks, 0);
  assert.equal(closed, 0);
});

test('exercises picked from the picker are added with the default sets, reps and rest, then saved', async () => {
  const r = open(null);
  changeByPlaceholder(r, en('routines.editor.namePlaceholder'), '  Legs  ');
  changeByPlaceholder(r, en('routines.editor.folderPlaceholder'), ' Lower ');
  changeByPlaceholder(r, en('routines.editor.notesPlaceholder'), ' squat first ');
  pressByLabel(r, en('routines.editor.addFirstA11y'));
  assert.equal(child.picker.visible, true);
  assert.equal(child.picker.multiSelect, true);
  act(() => child.picker.onSelectMultiple([bench, row]));
  act(() => child.picker.onSelectExercise(curl));
  assert.deepEqual(exerciseNames(r), ['Bench Press', 'Barbell Row', 'Curl']);
  assert.ok(allTexts(r).includes(en('routines.editor.summaryExercises.other', { count: 3 })));
  assert.ok(allTexts(r).includes(en('routines.editor.summarySets.other', { count: 9 })));
  assert.ok(allTexts(r).includes(en('routines.editor.summaryMinutes', { minutes: 20 })));
  await save(r);
  assert.equal(saved.length, 1);
  assert.equal(saved[0][0], 'Legs');
  assert.equal(saved[0][1], 'Lower');
  assert.equal(saved[0][3], 'squat first');
  assert.equal(saved[0][4], undefined, 'a new routine has no id');
  assert.deepEqual(savedItems(), [
    ['bench', 3, '8-12', 90],
    ['row', 3, '8-12', 90],
    ['curl', 3, '8-12', 90],
  ]);
  assert.equal(savedCallbacks, 1);
  assert.equal(closed, 1);
});

test('editing a routine shows its values and saves changes under the same id', async () => {
  const r = open(routine());
  assert.ok(allTexts(r).includes(en('routines.editRoutine')));
  assert.deepEqual(exerciseNames(r), ['Bench Press', 'Barbell Row']);
  assert.equal(valueByLabel(r, en('routines.editor.targetSetsA11y')), '4');
  assert.equal(valueByLabel(r, en('routines.editor.targetRepsA11y')), '6-8');
  changeByPlaceholder(r, en('routines.editor.namePlaceholder'), 'Push B');
  await save(r);
  assert.equal(saved[0][0], 'Push B');
  assert.equal(saved[0][1], 'Upper/Lower');
  assert.equal(saved[0][3], 'heavy day');
  assert.equal(saved[0][4], 'r1');
  assert.deepEqual(savedItems(), [
    ['bench', 4, '6-8', 120],
    ['row', 3, '8-12', 90],
  ]);
});

test('closing the editor with the X does not save', () => {
  const r = open(routine());
  changeByPlaceholder(r, en('routines.editor.namePlaceholder'), 'Changed');
  pressByLabel(r, en('routines.editor.closeA11y'));
  assert.equal(closed, 1);
  assert.equal(saved.length, 0);
  assert.equal(savedCallbacks, 0);
});

test('invalid target reps block the save and name the exercise', async () => {
  const r = open(routine());
  changeByLabel(r, en('routines.editor.targetRepsA11y'), '12-8');
  await save(r);
  assert.equal(saved.length, 0);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].title, en('routines.editor.invalidTargetTitle'));
  assert.ok(notices[0].message.includes('Bench Press'));
  assert.equal(closed, 0);
});

test('the sets stepper stays within 1 to 20 and typed values outside 1 to 50 are ignored', async () => {
  const r = open(routine());
  const sets = () => valueByLabel(r, en('routines.editor.targetSetsA11y'));
  for (let i = 0; i < 20; i++) pressByLabel(r, en('routines.editor.addSetA11y'));
  assert.equal(sets(), '20');
  for (let i = 0; i < 25; i++) pressByLabel(r, en('routines.editor.removeSetA11y'));
  assert.equal(sets(), '1');
  changeByLabel(r, en('routines.editor.targetSetsA11y'), '12');
  assert.equal(sets(), '12');
  changeByLabel(r, en('routines.editor.targetSetsA11y'), '99');
  assert.equal(sets(), '12', 'out-of-range input is ignored');
  changeByLabel(r, en('routines.editor.targetSetsA11y'), '');
  assert.equal(sets(), '1', 'clearing the field falls back to one set');
  changeByLabel(r, en('routines.editor.targetSetsA11y'), '5');
  await save(r);
  assert.deepEqual(savedItems()[0], ['bench', 5, '6-8', 120]);
});

test('a rep preset from the dropdown replaces the target reps of that exercise only', async () => {
  const r = open(routine());
  pressByLabel(r, en('routines.editor.repPresetsA11y'), 1);
  pressByLabel(r, en('routines.editor.repTargetA11y', { target: 'AMRAP' }));
  assert.equal(valueByLabel(r, en('routines.editor.targetRepsA11y'), 0), '6-8');
  assert.equal(valueByLabel(r, en('routines.editor.targetRepsA11y'), 1), 'AMRAP');
  await save(r);
  assert.deepEqual(
    savedItems().map(i => i[2]),
    ['6-8', 'AMRAP'],
  );
});

test('the rest wheel sets one exercise, or all of them when asked', async () => {
  const r = open(routine());
  pressByLabel(r, en('routines.editor.restA11y'), 1);
  assert.equal(child.wheel.visible, true);
  assert.equal(child.wheel.initialSeconds, 90);
  assert.equal(child.wheel.exerciseName, 'Barbell Row');
  assert.equal(child.wheel.showApplyToAll, true);
  act(() => child.wheel.onSave(45));
  assert.deepEqual(exerciseRests(r), [
    en('logger.card.rest', { value: '2:00' }),
    en('logger.card.rest', { value: '0:45' }),
  ]);
  act(() => child.wheel.onSave(150, true));
  await save(r);
  assert.deepEqual(
    savedItems().map(i => i[3]),
    [150, 150],
  );
  act(() => child.wheel.onClose());
  assert.equal(child.wheel.visible, false);
});

function exerciseRests(r: Renderer): string[] {
  return allTexts(r).filter(text => /\d:\d\d/.test(text));
}

test('the options menu moves, duplicates and removes exercises', async () => {
  const r = open(routine());
  const actions = (ex: Exercise) => {
    act(() => byLabel(r, en('common.optionsA11y', { name: ex.name }))[0].props.onPress());
    return child.sheet.actions as Array<{ key: string; onPress: () => void }>;
  };
  const choose = (ex: Exercise, key: string) => {
    const action = actions(ex).find(a => a.key === key);
    assert.ok(action, `no "${key}" action`);
    act(() => action.onPress());
  };
  assert.deepEqual(
    actions(bench).map(a => a.key),
    ['swap', 'duplicate', 'down', 'remove'],
    'the first exercise cannot move up',
  );
  choose(bench, 'down');
  assert.deepEqual(exerciseNames(r), ['Barbell Row', 'Bench Press']);
  assert.deepEqual(
    actions(bench).map(a => a.key),
    ['swap', 'duplicate', 'up', 'remove'],
    'the last exercise cannot move down',
  );
  choose(bench, 'up');
  assert.deepEqual(exerciseNames(r), ['Bench Press', 'Barbell Row']);
  choose(bench, 'duplicate');
  assert.deepEqual(exerciseNames(r), ['Bench Press', 'Bench Press', 'Barbell Row']);
  choose(bench, 'remove');
  assert.deepEqual(exerciseNames(r), ['Bench Press', 'Barbell Row']);
  await save(r);
  assert.deepEqual(
    savedItems().map(i => i[0]),
    ['bench', 'row'],
  );
});

test('swapping an exercise keeps its sets, reps and rest and only changes the exercise', async () => {
  const r = open(routine());
  pressByLabel(r, swapLabel(bench));
  assert.equal(child.picker.multiSelect, false);
  assert.ok(String(child.picker.title).includes('Bench Press'));
  act(() => child.picker.onSelectExercise(curl));
  assert.equal(child.picker.visible, true, 'the picker is closed by its own onClose');
  act(() => child.picker.onClose());
  assert.deepEqual(exerciseNames(r), ['Curl', 'Barbell Row']);
  await save(r);
  assert.deepEqual(savedItems()[0], ['curl', 4, '6-8', 120]);
  assert.equal(savedItems().length, 2);
});

test('the compact view moves, duplicates and removes with its row buttons', async () => {
  const r = open(routine());
  pressByLabel(r, en('routines.editor.viewCompactA11y'));
  const upLabel = (ex: Exercise) => en('routines.editor.moveUpA11y', { name: ex.name });
  pressByLabel(r, upLabel(row));
  assert.deepEqual(exerciseNames(r), ['Barbell Row', 'Bench Press']);
  pressByLabel(r, en('routines.editor.moveDownA11y', { name: row.name }));
  assert.deepEqual(exerciseNames(r), ['Bench Press', 'Barbell Row']);
  pressByLabel(r, en('routines.editor.duplicateA11y', { name: row.name }));
  assert.deepEqual(exerciseNames(r), ['Bench Press', 'Barbell Row', 'Barbell Row']);
  pressByLabel(r, en('routines.editor.removeA11y', { name: bench.name }));
  assert.deepEqual(exerciseNames(r), ['Barbell Row', 'Barbell Row']);
  pressByLabel(r, swapLabel(row));
  act(() => child.picker.onSelectExercise(curl));
  assert.deepEqual(exerciseNames(r), ['Curl', 'Barbell Row']);
  pressByLabel(r, en('routines.editor.restForA11y', { name: row.name }));
  assert.equal(child.wheel.visible, true);
  await save(r);
  assert.deepEqual(
    savedItems().map(i => i[0]),
    ['curl', 'row'],
  );
});

test('a superset group is created from the superset editor, shown, and dissolved again', async () => {
  const r = open(routine());
  pressByLabel(r, en('routines.editor.createSupersetDetailA11y'), 0);
  assert.equal(child.superset.visible, true);
  assert.equal(child.superset.currentExerciseId, 'ri1');
  assert.deepEqual(
    child.superset.exercises.map((e: { name: string }) => e.name),
    ['Bench Press', 'Barbell Row'],
  );
  act(() => child.superset.onSaveSuperset(['ri1', 'ri2']));
  assert.ok(allTexts(r).includes(en('routines.editor.supersetGroupMeta', { count: 2 })));
  await save(r);
  const items = saved[0][2] as Array<{ supersetId?: string }>;
  assert.ok(items[0].supersetId);
  assert.equal(items[0].supersetId, items[1].supersetId);

  saved.length = 0;
  pressByLabel(r, en('superset.ungroupA11y'), 0);
  assert.ok(!allTexts(r).includes(en('routines.editor.supersetGroupMeta', { count: 2 })));
  await save(r);
  const after = saved[0][2] as Array<{ supersetId?: string }>;
  assert.deepEqual(
    after.map(i => i.supersetId),
    [undefined, undefined],
  );
});

test('ungrouping by id from the superset editor clears the whole group', async () => {
  const grouped = routine();
  grouped.exercises[0].supersetId = 'ss1';
  grouped.exercises[1].supersetId = 'ss1';
  const r = open(grouped);
  act(() => child.superset.onUngroupSuperset('ri2'));
  act(() => child.superset.onUngroupSuperset('missing'));
  await save(r);
  const items = saved[0][2] as Array<{ supersetId?: string }>;
  assert.deepEqual(
    items.map(i => i.supersetId),
    [undefined, undefined],
  );
});

test('removing one member of a two-exercise superset leaves the other ungrouped', async () => {
  const grouped = routine();
  grouped.exercises[0].supersetId = 'ss1';
  grouped.exercises[1].supersetId = 'ss1';
  const r = open(grouped);
  pressByLabel(r, en('routines.editor.viewCompactA11y'));
  pressByLabel(r, en('routines.editor.removeA11y', { name: bench.name }));
  await save(r);
  const items = saved[0][2] as Array<{ exerciseId: string; supersetId?: string }>;
  assert.deepEqual(
    items.map(i => [i.exerciseId, i.supersetId]),
    [['row', undefined]],
  );
});

test('a folder chip fills the folder and pressing it again clears it', async () => {
  const r = open(routine(), { existingFolders: ['Strength', 'Upper/Lower'] });
  const chip = (name: string) => en('routines.editor.folderChipA11y', { name });
  pressByLabel(r, chip('Strength'));
  await save(r);
  assert.equal(saved[0][1], 'Strength');
  pressByLabel(r, chip('Strength'));
  await save(r);
  assert.equal(saved[1][1], '');
});

test('opening for a new routine from a draft prefills the name and exercises', async () => {
  const r = open(null, {
    initialDraft: {
      name: 'From workout',
      exercises: [{ exercise: curl, targetSets: 2, targetReps: '10', restTimerSeconds: 60 }],
    },
  });
  assert.deepEqual(exerciseNames(r), ['Curl']);
  await save(r);
  assert.equal(saved[0][0], 'From workout');
  assert.deepEqual(savedItems(), [['curl', 2, '10', 60]]);
});
