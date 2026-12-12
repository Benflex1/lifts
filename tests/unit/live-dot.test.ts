import assert from 'node:assert/strict';
import test from 'node:test';
import { installReactNativeMock } from '../helpers/rntlHarness';

installReactNativeMock();
const { pulseEnabled } =
  require('../../src/components/LiveDot') as typeof import('../../src/components/LiveDot');

test('the live dot breathes only while something is running and motion is welcome', () => {
  assert.equal(pulseEnabled(true, false), true);
  assert.equal(pulseEnabled(true, true), false);
  assert.equal(pulseEnabled(false, false), false);
});
