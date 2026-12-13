import assert from 'node:assert/strict';
import test from 'node:test';
import {
  restRingFraction,
  isRestWarning,
  restOverlayHeight,
  REST_OVERLAY_NEXT_UP_HEIGHT,
} from '../../src/components/restRing';

test('the rest ring is full at the start and drains to empty', () => {
  assert.equal(restRingFraction(90, 90), 1);
  assert.equal(restRingFraction(45, 90), 0.5);
  assert.equal(restRingFraction(0, 90), 0);
});

test('the rest ring never leaves 0…1, even for odd timer states', () => {
  assert.equal(restRingFraction(120, 90), 1, 'time added past the original total');
  assert.equal(restRingFraction(-3, 90), 0);
  assert.equal(restRingFraction(10, 0), 1, 'a zero total does not divide by zero');
});

test('the last three seconds of rest turn the capsule amber', () => {
  assert.equal(isRestWarning(4), false);
  assert.equal(isRestWarning(3), true);
  assert.equal(isRestWarning(1), true);
  assert.equal(isRestWarning(0), false);
});

test('the rest capsule is the ring plus its padding, taller with the next-up row', () => {
  assert.equal(restOverlayHeight(false), 72);
  assert.equal(restOverlayHeight(true), 72 + REST_OVERLAY_NEXT_UP_HEIGHT);
});
