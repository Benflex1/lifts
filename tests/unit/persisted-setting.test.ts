import assert from 'node:assert/strict';
import test from 'node:test';
import { installReactNativeMock, loadRNTL, mockModule } from '../helpers/rntlHarness';

installReactNativeMock();

const store: Record<string, string> = {};
const writes: [string, string][] = [];
const notices: { title: string; message: string }[] = [];
let failWrites = false;
let writeGate: Promise<void> | null = null;

mockModule('../../src/database/db', {
  getSetting: async (key: string) => store[key] ?? null,
  setSetting: async (key: string, value: string) => {
    if (writeGate) await writeGate;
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
  writeGate = null;
}

test('hydrate parses the stored raw value', async () => {
  reset();
  const { result } = await renderHook(useFlag);
  assert.equal(result.current.value, false);
  await act(async () => result.current.hydrate('true'));
  assert.equal(result.current.value, true);
});

test('a hydrate arriving after the person changed the value leaves the newer value', async () => {
  reset();
  const { result } = await renderHook(useFlag);
  await act(async () => {
    await result.current.set(true);
  });
  await act(async () => result.current.hydrate('false'));
  assert.equal(result.current.value, true);
  assert.equal(store[KEY], 'true');
});

test('a hydrate skipped during a write that then fails takes the stored value', async () => {
  reset();
  const { result } = await renderHook(useFlag);
  let open!: () => void;
  writeGate = new Promise(resolve => {
    open = resolve;
  });
  failWrites = true;
  let pending!: Promise<void>;
  await act(async () => {
    pending = result.current.set(false).catch(() => {});
    await new Promise(resolve => setImmediate(resolve));
  });
  await act(async () => result.current.hydrate('true'));
  assert.equal(result.current.value, false, 'the change in flight stands for now');
  await act(async () => {
    open();
    await pending;
  });
  assert.equal(result.current.value, true, 'the write failed, so the stored value applies');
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
  assert.equal(notices[0].message, 'Failed to save the flag.\ndisk full');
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

// Restores the shared db mock for the tests below (the test above swapped it out).
function restoreDbMock(): void {
  mockModule('../../src/database/db', {
    getSetting: async (key: string) => store[key] ?? null,
    setSetting: async (key: string, value: string) => {
      if (failWrites) throw new Error('disk full');
      if (failNextWrites > 0) {
        failNextWrites--;
        throw new Error('disk full');
      }
      writes.push([key, value]);
      store[key] = value;
    },
  });
  delete require.cache[require.resolve('../../src/context/usePersistedSetting')];
}
let failNextWrites = 0;

function freshHook() {
  restoreDbMock();
  return require('../../src/context/usePersistedSetting') as typeof import('../../src/context/usePersistedSetting');
}

test('two quick updates both apply: toggling twice returns to the original value', async () => {
  reset();
  const fresh = freshHook();
  const { result } = await renderHook(() =>
    fresh.usePersistedSetting<boolean>({
      key: KEY,
      parse: raw => raw === 'true',
      serialize: v => (v ? 'true' : 'false'),
      failureMessage: 'x',
    }),
  );
  await act(async () => {
    await Promise.all([
      result.current.update(stored => !stored),
      result.current.update(stored => !stored),
    ]);
  });
  assert.deepEqual(writes, [
    [KEY, 'true'],
    [KEY, 'false'],
  ]);
  assert.equal(result.current.value, false);
});

function useList(fresh: ReturnType<typeof freshHook>): PersistedSetting<string[]> {
  return fresh.usePersistedSetting<string[]>({
    key: 'test_list',
    parse: raw => (raw ? (JSON.parse(raw) as string[]) : []),
    serialize: value => JSON.stringify(value),
    failureMessage: 'Failed to save the list.',
  });
}

test('two quick appends both end up in the stored list', async () => {
  reset();
  const fresh = freshHook();
  const { result } = await renderHook(() => useList(fresh));
  await act(async () => {
    await Promise.all([
      result.current.update(list => [...list, 'a']),
      result.current.update(list => [...list, 'b']),
    ]);
  });
  assert.deepEqual(JSON.parse(store.test_list), ['a', 'b']);
  assert.deepEqual(result.current.value, ['a', 'b']);
});

test('a failed write followed by a successful one leaves the successful value', async () => {
  reset();
  failNextWrites = 1;
  const fresh = freshHook();
  const { result } = await renderHook(() => useList(fresh));
  let firstError: unknown;
  await act(async () => {
    await Promise.all([
      result.current
        .update(list => [...list, 'a'])
        .catch(err => {
          firstError = err;
        }),
      result.current.update(list => [...list, 'b']),
    ]);
  });
  assert.match(String(firstError), /disk full/);
  assert.equal(notices.length, 1);
  assert.deepEqual(JSON.parse(store.test_list), ['b']);
  assert.deepEqual(result.current.value, ['b']);
});

test('a set queued behind an update runs after it', async () => {
  reset();
  const fresh = freshHook();
  const { result } = await renderHook(() => useList(fresh));
  await act(async () => {
    await Promise.all([result.current.update(list => [...list, 'a']), result.current.set(['z'])]);
  });
  assert.deepEqual(JSON.parse(store.test_list), ['z']);
  assert.deepEqual(result.current.value, ['z']);
});

test('a failed save under German shows the German title and headline with the raw message beneath', async () => {
  reset();
  const React = require('react') as typeof import('react');
  const { I18nProvider } = require('../../src/i18n') as typeof import('../../src/i18n');
  const { translate } = require('../../src/i18n') as typeof import('../../src/i18n');
  const { result } = await renderHook(
    () =>
      usePersistedSetting<boolean>({
        key: KEY,
        parse: raw => raw === 'true',
        serialize: value => (value ? 'true' : 'false'),
        failureMessage: translate('de', 'settings.failed.rpeColumn'),
      }),
    {
      wrapper: ({ children }: { children: React.ReactNode }) =>
        React.createElement(I18nProvider, { initialLocale: 'de', deviceTags: [], children }),
    },
  );
  failWrites = true;
  await act(async () => {
    await assert.rejects(result.current.set(true), /disk full/);
  });
  assert.equal(notices[0].title, 'Fehler in den Einstellungen');
  assert.equal(
    notices[0].message,
    'Die Einstellung für die RPE-Spalte konnte nicht gespeichert werden.\ndisk full',
  );
});
