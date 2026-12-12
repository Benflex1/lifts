import assert from 'node:assert/strict';
import test from 'node:test';
import { lensFrame } from '../../src/components/glass/lens';

test('the lens covers one equal share of the track inside its inset', () => {
  assert.deepEqual(lensFrame(0, 4, 320, 4), { x: 4, width: 78 });
  assert.deepEqual(lensFrame(3, 4, 320, 4), { x: 238, width: 78 });
});

test('the lens stays aligned on a wide desktop track', () => {
  assert.deepEqual(lensFrame(2, 4, 1280, 4), { x: 640, width: 318 });
});

test('an out-of-range index clamps to the nearest option', () => {
  assert.deepEqual(lensFrame(-1, 3, 300, 0), lensFrame(0, 3, 300, 0));
  assert.deepEqual(lensFrame(9, 3, 300, 0), lensFrame(2, 3, 300, 0));
});

test('an unmeasured track yields an empty lens instead of negative sizes', () => {
  assert.deepEqual(lensFrame(1, 3, 0, 4), { x: 4, width: 0 });
  assert.deepEqual(lensFrame(0, 0, 320, 4), { x: 4, width: 0 });
});
