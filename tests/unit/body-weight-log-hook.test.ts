import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { mockModule } from '../helpers/rntlHarness';
import { createDialogRecorder, en, installDialogMock } from '../helpers/testDoubles';

// The body weight hook raises a dialog when a weigh-in cannot be saved. The storage layer's
// message is English, so the dialog must lead with a sentence in the person's language.

let failWith: Error | null = null;
mockModule('../../src/database/db', {
  getSetting: async () => null,
  setSetting: async () => {
    if (failWith) throw failWith;
  },
});
const dialogs = createDialogRecorder();
installDialogMock(dialogs);

const { useBodyWeightLog } = require('../../src/hooks/useBodyWeightLog');
const { I18nProvider, translate } = require('../../src/i18n');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function renderHook(locale?: 'de') {
  const hook: { current?: ReturnType<typeof useBodyWeightLog> } = {};
  function Probe() {
    hook.current = useBodyWeightLog(true);
    return null;
  }
  const probe = React.createElement(Probe);
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      locale ? React.createElement(I18nProvider, { initialLocale: locale }, probe) : probe,
    );
  });
  return { hook, renderer };
}

test('a weigh-in that cannot be saved explains it in German above the raw error', async () => {
  dialogs.reset();
  failWith = new Error('SQLITE_BUSY: database is locked');
  const { hook, renderer } = await renderHook('de');
  await act(async () => {
    await assert.rejects(hook.current!.logWeight('2026-12-07', 80), /SQLITE_BUSY/);
  });
  assert.deepEqual(dialogs.notices, [
    {
      title: translate('de', 'progress.bodyWeight.title'),
      message: `${translate('de', 'progress.bodyWeight.saveFailed')}\nSQLITE_BUSY: database is locked`,
    },
  ]);
  act(() => renderer.unmount());
});

test('in English the same failure reads the English sentence above the raw error', async () => {
  dialogs.reset();
  failWith = new Error('disk full');
  const { hook, renderer } = await renderHook();
  await act(async () => {
    await assert.rejects(hook.current!.logWeight('2026-12-07', 80), /disk full/);
  });
  assert.equal(dialogs.notices[0].message, `${en('progress.bodyWeight.saveFailed')}\ndisk full`);
  failWith = null;
  await act(async () => {
    await hook.current!.logWeight('2026-12-07', 80);
  });
  assert.deepEqual(hook.current!.entries, [{ date: '2026-12-07', weightKg: 80 }]);
  act(() => renderer.unmount());
});
