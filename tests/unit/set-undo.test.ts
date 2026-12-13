import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { pendingSetUndoAfterDelete, type PendingSetUndo } from '../../src/workout/set-undo';
import type { RemovedSet } from '../../src/workout/sets';

const removed = (id: string, n: number): RemovedSet => ({
  activeExerciseId: 'ex1',
  index: n - 1,
  set: { id, setNumber: n, weightKg: 50, reps: 5, isCompleted: false, type: 'normal' },
});

describe('pendingSetUndoAfterDelete', () => {
  it('starts a pending undo labelled with the deleted set number', () => {
    const next = pendingSetUndoAfterDelete(null, removed('b', 2));
    assert.equal(next?.removed.set.id, 'b');
    assert.equal(next?.setNumber, 2);
  });

  it('a second delete replaces the pending one and changes the key', () => {
    const first = pendingSetUndoAfterDelete(null, removed('b', 2)) as PendingSetUndo;
    const second = pendingSetUndoAfterDelete(first, removed('b2', 2)) as PendingSetUndo;
    assert.equal(second.removed.set.id, 'b2');
    assert.notEqual(second.key, first.key);
  });

  it('keeps the pending undo when nothing was removed', () => {
    const first = pendingSetUndoAfterDelete(null, removed('b', 2));
    assert.equal(pendingSetUndoAfterDelete(first, null), first);
    assert.equal(pendingSetUndoAfterDelete(null, null), null);
  });
});
