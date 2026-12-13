import assert from 'node:assert/strict';
import test from 'node:test';
import { installReactNativeMock, loadRNTL, mockModule } from '../helpers/rntlHarness';

installReactNativeMock();

type Usage = Record<string, { count: number; lastUsedAt: string }>;

/** Each call to getExerciseUsage takes the next queued answer, settled by the test. */
const pending: { resolve: (usage: Usage) => void; reject: (err: Error) => void }[] = [];
const reported: { error: unknown; scope: unknown }[] = [];

mockModule('../../src/database/db', {
  getExerciseUsage: () =>
    new Promise<Usage>((resolve, reject) => {
      pending.push({ resolve, reject });
    }),
});
mockModule('../../src/utils/errorReporting', {
  reportError: (error: unknown, context: { scope?: string }) => {
    reported.push({ error, scope: context?.scope });
  },
});

const { useExerciseUsage } =
  require('../../src/hooks/useExerciseUsage') as typeof import('../../src/hooks/useExerciseUsage');
const { renderHook, act } = loadRNTL();

const usageOf = (id: string, count: number): Usage => ({
  [id]: { count, lastUsedAt: '2026-10-01T08:00:00.000Z' },
});

function reset() {
  pending.length = 0;
  reported.length = 0;
}

test('loads usage once when active', async () => {
  reset();
  const { result } = await renderHook(() => useExerciseUsage(true));
  assert.equal(pending.length, 1);
  await act(async () => pending[0].resolve(usageOf('a', 2)));
  assert.deepEqual(result.current.usage, usageOf('a', 2));
});

test('does not load while inactive', async () => {
  reset();
  const { result } = await renderHook(() => useExerciseUsage(false));
  assert.equal(pending.length, 0);
  assert.deepEqual(result.current.usage, {});
});

test('a rejected load is reported and falls back to no usage', async () => {
  reset();
  const { result } = await renderHook(() => useExerciseUsage(true));
  await act(async () => pending[0].resolve(usageOf('a', 1)));
  assert.deepEqual(result.current.usage, usageOf('a', 1));

  const failure = new Error('db locked');
  let reload!: Promise<void>;
  await act(async () => {
    reload = result.current.reload();
  });
  await act(async () => {
    pending[1].reject(failure);
    await reload;
  });
  assert.deepEqual(result.current.usage, {});
  assert.deepEqual(reported, [{ error: failure, scope: 'exercises.usage' }]);
});

test('an older request resolving after a newer one is ignored', async () => {
  reset();
  const { result } = await renderHook(() => useExerciseUsage(true));
  let newer!: Promise<void>;
  await act(async () => {
    newer = result.current.reload();
  });
  assert.equal(pending.length, 2);
  await act(async () => {
    pending[1].resolve(usageOf('new', 3));
    await newer;
  });
  await act(async () => pending[0].resolve(usageOf('old', 1)));
  assert.deepEqual(result.current.usage, usageOf('new', 3));
});

test('an older request failing after a newer one succeeded leaves the newer usage', async () => {
  reset();
  const { result } = await renderHook(() => useExerciseUsage(true));
  let newer!: Promise<void>;
  await act(async () => {
    newer = result.current.reload();
  });
  await act(async () => {
    pending[1].resolve(usageOf('new', 3));
    await newer;
  });
  await act(async () => pending[0].reject(new Error('late failure')));
  assert.deepEqual(result.current.usage, usageOf('new', 3));
  assert.equal(reported.length, 1);
});
