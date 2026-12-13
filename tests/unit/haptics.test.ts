import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { bestEffortHaptic, hapticsEnabled, setHapticsEnabled } from '../../src/utils/haptics';

afterEach(() => setHapticsEnabled(true));

test('haptics are enabled by default and run the callback once', () => {
  let calls = 0;
  assert.equal(hapticsEnabled(), true);
  bestEffortHaptic(() => {
    calls += 1;
  });
  assert.equal(calls, 1);
});

test('bestEffortHaptic skips the callback while haptics are disabled', () => {
  let calls = 0;
  setHapticsEnabled(false);
  assert.equal(hapticsEnabled(), false);
  bestEffortHaptic(() => {
    calls += 1;
  });
  assert.equal(calls, 0);
  setHapticsEnabled(true);
  bestEffortHaptic(() => {
    calls += 1;
  });
  assert.equal(calls, 1);
});

test('bestEffortHaptic swallows a throwing callback', () => {
  assert.doesNotThrow(() =>
    bestEffortHaptic(() => {
      throw new Error('no motor');
    }),
  );
});

test('bestEffortHaptic swallows a rejecting callback', async () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);
  bestEffortHaptic(() => Promise.reject(new Error('denied')));
  await new Promise(resolve => setImmediate(resolve));
  process.off('unhandledRejection', onUnhandled);
  assert.deepEqual(unhandled, []);
});
