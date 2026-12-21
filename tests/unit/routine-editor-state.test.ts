import assert from 'node:assert/strict';
import test from 'node:test';
import type { Exercise, Routine } from '../../src/types';
import { resolveRoutineEditorStart } from '../../src/workout/routine-editor-state';

const exercise = (id: string): Exercise => ({
  id,
  name: id,
  category: 'Chest',
  equipment: 'Barbell',
  primaryMuscles: [],
});

const draft = {
  name: 'From workout',
  exercises: [
    {
      exercise: exercise('a'),
      exerciseId: 'a',
      targetSets: 4,
      targetReps: '8',
      restTimerSeconds: 75,
      supersetId: 'ss',
    },
  ],
};

const routine: Routine = {
  id: 'r1',
  name: 'Existing',
  folderName: 'Folder',
  notes: 'n',
  createdAt: '2026-01-01',
  exercises: [
    {
      id: 're1',
      exerciseId: 'b',
      exercise: exercise('b'),
      orderIndex: 0,
      targetSets: 3,
      targetReps: '5',
      restTimerSeconds: 120,
    },
  ],
};

let n = 0;
const makeId = () => `id-${n++}`;

test('with nothing to edit or draft the editor starts empty', () => {
  assert.deepEqual(resolveRoutineEditorStart(null, undefined, makeId), {
    name: '',
    folderName: '',
    notes: '',
    exercises: [],
  });
});

test('an initial draft prefills the name and rows, keeping rest and superset', () => {
  const start = resolveRoutineEditorStart(null, draft, makeId);
  assert.equal(start.name, 'From workout');
  assert.equal(start.folderName, '');
  assert.equal(start.exercises.length, 1);
  assert.equal(start.exercises[0].exercise.id, 'a');
  assert.equal(start.exercises[0].targetSets, 4);
  assert.equal(start.exercises[0].targetReps, '8');
  assert.equal(start.exercises[0].restTimerSeconds, 75);
  assert.equal(start.exercises[0].supersetId, 'ss');
});

test('draft rows get distinct ids', () => {
  const two = { ...draft, exercises: [draft.exercises[0], draft.exercises[0]] };
  const [first, second] = resolveRoutineEditorStart(null, two, makeId).exercises;
  assert.notEqual(first.id, second.id);
});

test('a routine being edited wins over a stale initial draft', () => {
  const start = resolveRoutineEditorStart(routine, draft, makeId);
  assert.equal(start.name, 'Existing');
  assert.equal(start.folderName, 'Folder');
  assert.equal(start.notes, 'n');
  assert.deepEqual(
    start.exercises.map(e => [e.id, e.exercise.id, e.restTimerSeconds]),
    [['re1', 'b', 120]],
  );
});
