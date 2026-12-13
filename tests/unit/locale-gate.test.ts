import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import React from 'react';
import { installReactNativeMock, loadRNTL, mockModule } from '../helpers/rntlHarness';

installReactNativeMock();
// The gate's start-up ceiling runs on mocked timers: no test waits in real time.
mock.timers.enable({ apis: ['setTimeout'] });
const CEILING_MS = 1_500;
const rntl = loadRNTL();
type FakeSettings = { localePreference: string; loading: boolean };
let settings: FakeSettings = { localePreference: 'system', loading: true };
mockModule('../../src/context/SettingsContext', { useSettings: () => settings });

const loadModules = async () => ({
  ...(await import('../../src/context/LocaleGate')),
  ...(await import('../../src/i18n')),
});

const mountCount = { value: 0 };

function setup(m: Awaited<ReturnType<typeof loadModules>>, tags: string[]) {
  const painted: string[] = [];
  const Content: React.FC = () => {
    const [mounts] = React.useState(() => ++mountCount.value);
    void mounts;
    const { t } = m.useI18n();
    const text = t('nav.workout');
    painted.push(text);
    return React.createElement('Text', null, text);
  };
  const tree = (): React.ReactElement =>
    React.createElement(m.I18nProvider, {
      deviceTags: tags,
      children: React.createElement(m.LocaleGate, {
        ceilingMs: CEILING_MS,
        fallback: React.createElement('Text', null, 'splash'),
        children: React.createElement(Content),
      }),
    });
  return { painted, tree };
}

const shown = (r: Awaited<ReturnType<typeof rntl.render>>): string[] => {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node === 'string') out.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object') walk((node as { children?: unknown }).children);
  };
  walk(r.toJSON());
  return out;
};

test('nothing language-dependent paints while settings load, then the stored language shows first', async () => {
  const m = await loadModules();
  const { painted, tree } = setup(m, ['en-US']);
  settings = { localePreference: 'system', loading: true };
  const r = await rntl.render(tree());
  assert.deepEqual(shown(r), ['splash']);
  assert.deepEqual(painted, []);

  settings = { localePreference: 'de', loading: false };
  await rntl.act(async () => r.rerender(tree()));
  assert.deepEqual(shown(r), ['Training']);
  assert.deepEqual(painted, ['Training'], 'the English frame was never painted');
});

test('a stored English choice on German tags never paints German', async () => {
  const m = await loadModules();
  const { painted, tree } = setup(m, ['de-DE']);
  settings = { localePreference: 'system', loading: true };
  const r = await rntl.render(tree());
  settings = { localePreference: 'en', loading: false };
  await rntl.act(async () => r.rerender(tree()));
  assert.deepEqual(shown(r), ['Workout']);
  assert.deepEqual(painted, ['Workout']);
});

test('changing the preference switches the text at once', async () => {
  const m = await loadModules();
  const { tree } = setup(m, ['en-US']);
  settings = { localePreference: 'en', loading: false };
  const r = await rntl.render(tree());
  assert.deepEqual(shown(r), ['Workout']);
  settings = { localePreference: 'de', loading: false };
  await rntl.act(async () => r.rerender(tree()));
  assert.deepEqual(shown(r), ['Training']);
});

test('a failed load (default preference) shows the detected language', async () => {
  const m = await loadModules();
  const { painted, tree } = setup(m, ['de-AT']);
  settings = { localePreference: 'system', loading: true };
  const r = await rntl.render(tree());
  settings = { localePreference: 'system', loading: false };
  await rntl.act(async () => r.rerender(tree()));
  assert.deepEqual(shown(r), ['Training']);
  assert.deepEqual(painted, ['Training']);
});

test('a language change after first show keeps the children mounted and their state', async () => {
  const m = await loadModules();
  mountCount.value = 0;
  const { tree } = setup(m, ['en-US']);
  settings = { localePreference: 'en', loading: false };
  const r = await rntl.render(tree());
  assert.deepEqual(shown(r), ['Workout']);
  assert.equal(mountCount.value, 1);

  settings = { localePreference: 'de', loading: false };
  await rntl.act(async () => r.rerender(tree()));
  assert.deepEqual(shown(r), ['Training']);
  assert.equal(mountCount.value, 1, 'the subtree was not remounted');
});

test('a settings load that never finishes opens the gate after the ceiling in the detected language', async () => {
  const m = await loadModules();
  const { painted, tree } = setup(m, ['de-DE']);
  settings = { localePreference: 'system', loading: true };
  const r = await rntl.render(tree());
  await rntl.act(async () => mock.timers.tick(CEILING_MS - 1));
  assert.deepEqual(shown(r), ['splash']);
  await rntl.act(async () => mock.timers.tick(1));
  assert.deepEqual(shown(r), ['Training']);
  assert.deepEqual([...new Set(painted)], ['Training'], 'no frame in another language');
});

test('a stored language arriving after the ceiling switches the language without a remount', async () => {
  const m = await loadModules();
  mountCount.value = 0;
  const { tree } = setup(m, ['en-US']);
  settings = { localePreference: 'system', loading: true };
  const r = await rntl.render(tree());
  await rntl.act(async () => mock.timers.tick(CEILING_MS));
  assert.deepEqual(shown(r), ['Workout']);
  assert.equal(mountCount.value, 1);

  settings = { localePreference: 'de', loading: false };
  await rntl.act(async () => r.rerender(tree()));
  assert.deepEqual(shown(r), ['Training']);
  assert.equal(mountCount.value, 1, 'the subtree was not remounted');
});

test('a load that finishes before the ceiling is not affected by it later', async () => {
  const m = await loadModules();
  mountCount.value = 0;
  const { painted, tree } = setup(m, ['en-US']);
  settings = { localePreference: 'system', loading: true };
  const r = await rntl.render(tree());
  settings = { localePreference: 'de', loading: false };
  await rntl.act(async () => r.rerender(tree()));
  await rntl.act(async () => mock.timers.tick(CEILING_MS));
  assert.deepEqual(shown(r), ['Training']);
  assert.deepEqual(painted, ['Training']);
  assert.equal(mountCount.value, 1);
});
