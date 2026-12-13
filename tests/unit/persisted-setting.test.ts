import assert from 'node:assert/strict';
import test from 'node:test';
import { installReactNativeMock, loadRNTL, mockModule } from '../helpers/rntlHarness';

installReactNativeMock();

const store: Record<string, string> = {};
const writes: [string, string][] = [];
const notices: { title: string; message: string }[] = [];
let failWrites = false;

mockModule('../../src/database/db', {
  getSetting: async (key: string) => store[key] ?? null,
  setSetting: async (key: string, value: string) => {
    if (failWrites) throw new Error('disk full');
    writes.push([key, value]);
    store[key] = value;
  },
});
mockModule('../../src/context/DialogContext', {
  useDialog: () => ({
    notify: async (options: { title: string; message: string }) => {
      notices.push(options);
    },
  }),
});

import type { PersistedSetting } from '../../src/context/usePersistedSetting';
const { usePersistedSetting } =
  require('../../src/context/usePersistedSetting') as typeof import('../../src/context/usePersistedSetting');
const { renderHook, act } = loadRNTL();

const KEY = 'test_flag';

function useFlag(): PersistedSetting<boolean> {
  return usePersistedSetting<boolean>({
    key: KEY,
    parse: raw => raw === 'true',
    serialize: value => (value ? 'true' : 'false'),
    failureMessage: 'Failed to save the flag.',
  });
}

function reset() {
  for (const k of Object.keys(store)) delete store[k];
  writes.length = 0;
  notices.length = 0;
  failWrites = false;
}

test('hydrate parses the stored raw value', async () => {
  reset();
  const { result } = await renderHook(useFlag);
  assert.equal(result.current.value, false);
  await act(async () => result.current.hydrate('true'));
  assert.equal(result.current.value, true);
});

test('set writes the serialised value under the key', async () => {
  reset();
  const { result } = await renderHook(useFlag);
  await act(async () => {
    await result.current.set(true);
  });
  assert.deepEqual(writes, [[KEY, 'true']]);
  assert.equal(result.current.value, true);
});

test('a failed write restores the previous value, notifies once and rejects', async () => {
  reset();
  const { result } = await renderHook(useFlag);
  failWrites = true;
  await act(async () => {
    await assert.rejects(result.current.set(true), /disk full/);
  });
  assert.equal(result.current.value, false);
  assert.equal(notices.length, 1);
  assert.equal(notices[0].title, 'Settings Error');
  assert.equal(notices[0].message, 'disk full');
});

test('update applies the change to the stored value, not the in-memory one', async () => {
  reset();
  const { result } = await renderHook(useFlag);
  store[KEY] = 'true';
  let seen: boolean | undefined;
  await act(async () => {
    await result.current.update(stored => {
      seen = stored;
      return !stored;
    });
  });
  assert.equal(seen, true);
  assert.deepEqual(writes, [[KEY, 'false']]);
  assert.equal(result.current.value, false);
});

test('update falls back to the in-memory value when the read fails', async () => {
  reset();
  mockModule('../../src/database/db', {
    getSetting: async () => {
      throw new Error('unreadable');
    },
    setSetting: async (key: string, value: string) => {
      writes.push([key, value]);
    },
  });
  delete require.cache[require.resolve('../../src/context/usePersistedSetting')];
  const fresh =
    require('../../src/context/usePersistedSetting') as typeof import('../../src/context/usePersistedSetting');
  const { result } = await renderHook(() =>
    fresh.usePersistedSetting<boolean>({
      key: KEY,
      parse: raw => raw === 'true',
      serialize: v => (v ? 'true' : 'false'),
      failureMessage: 'x',
    }),
  );
  await act(async () => result.current.hydrate('true'));
  await act(async () => {
    await result.current.update(stored => !stored);
  });
  assert.deepEqual(writes, [[KEY, 'false']]);
});
