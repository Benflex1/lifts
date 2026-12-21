import assert from 'node:assert/strict';
import test from 'node:test';
import {
  reducePendingDelete,
  releaseHiddenDeletes,
  withoutPending,
} from '../../src/screens/history/pendingDelete';

test('request marks the workout pending without committing', () => {
  const result = reducePendingDelete({ id: null }, { type: 'request', id: 'a' });
  assert.deepEqual(result, { state: { id: 'a' }, commitId: null });
});

test('undo clears the pending workout without committing', () => {
  const result = reducePendingDelete({ id: 'a' }, { type: 'undo' });
  assert.deepEqual(result, { state: { id: null }, commitId: null });
});

test('expire commits the pending workout', () => {
  const result = reducePendingDelete({ id: 'a' }, { type: 'expire' });
  assert.deepEqual(result, { state: { id: null }, commitId: 'a' });
});

test('a second request commits the earlier pending workout', () => {
  const result = reducePendingDelete({ id: 'a' }, { type: 'request', id: 'b' });
  assert.deepEqual(result, { state: { id: 'b' }, commitId: 'a' });
});

test('flush commits the pending workout and is a no-op when nothing is pending', () => {
  assert.deepEqual(reducePendingDelete({ id: 'a' }, { type: 'flush' }), {
    state: { id: null },
    commitId: 'a',
  });
  assert.deepEqual(reducePendingDelete({ id: null }, { type: 'flush' }), {
    state: { id: null },
    commitId: null,
  });
});

test('expire and undo with nothing pending commit nothing', () => {
  assert.equal(reducePendingDelete({ id: null }, { type: 'expire' }).commitId, null);
  assert.equal(reducePendingDelete({ id: null }, { type: 'undo' }).commitId, null);
});

test('withoutPending removes only the pending item and keeps the array when none is pending', () => {
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(withoutPending(items, 'b'), [{ id: 'a' }, { id: 'c' }]);
  assert.equal(withoutPending(items, null), items);
});

test('a deleted workout stays hidden while the loaded list still has it', () => {
  const hidden = [{ id: 'a', deleted: true }];
  assert.equal(releaseHiddenDeletes(hidden, [{ id: 'a' }, { id: 'b' }]), hidden);
});

test('a deleted workout is released once the loaded list no longer has it', () => {
  assert.deepEqual(releaseHiddenDeletes([{ id: 'a', deleted: true }], [{ id: 'b' }]), []);
});

test('a workout whose delete is still being written is never released', () => {
  const hidden = [
    { id: 'a', deleted: false },
    { id: 'c', deleted: true },
  ];
  assert.deepEqual(releaseHiddenDeletes(hidden, [{ id: 'b' }]), [{ id: 'a', deleted: false }]);
});
