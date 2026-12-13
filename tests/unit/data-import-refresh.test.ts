import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import React from 'react';
import { act } from 'react-test-renderer';
import { installReactNativeMock, mockModule } from '../helpers/rntlHarness';
import {
  createDialogRecorder,
  en,
  installDialogMock,
  installModalAccessibilityMock,
} from '../helpers/testDoubles';
import {
  allTexts,
  byLabel,
  flush,
  pressByLabelAsync,
  renderAsync,
  type Renderer,
} from '../helpers/rendererHelpers';

// A restore or CSV import brings data in while the app runs. These tests drive the real welcome
// guide, settings provider, language gate and refresh hook against an in-memory settings table, and
// check that what was brought in shows at once: settings, the tabs' lists and the reminders.

installReactNativeMock({
  Switch: 'Switch',
  Platform: { OS: 'ios', select: (o: Record<string, unknown>) => o.ios ?? o.default },
});
installModalAccessibilityMock();
// The language gate's start-up ceiling runs on mocked timers, so no real timer outlives the tests.
mock.timers.enable({ apis: ['setTimeout'] });

const store: Record<string, string> = {};
const writes: [string, string][] = [];
mockModule('../../src/database/db', {
  getSetting: async (key: string) => store[key] ?? null,
  setSetting: async (key: string, value: string) => {
    writes.push([key, value]);
    store[key] = value;
  },
});
mockModule('../../src/health', {
  getPlatformHealthProvider: async () => null,
  retryPendingHealthSyncs: async () => {},
});
mockModule('../../src/utils/haptics', { setHapticsEnabled: () => {} });
installDialogMock(createDialogRecorder());

const syncRequests: unknown[] = [];
mockModule('../../src/utils/workoutReminderSyncer', {
  workoutReminderSyncer: {
    run: async (request: unknown) => {
      syncRequests.push(request);
      return 'cleared';
    },
    lastOutcome: () => null,
    subscribe: () => () => {},
  },
});

const workoutCalls: string[] = [];
const workoutActions = {
  refreshGyms: async () => void workoutCalls.push('gyms'),
  refreshDrafts: async () => void workoutCalls.push('drafts'),
};
mockModule('../../src/context/WorkoutContext', {
  useWorkout: () => ({ gyms: [] }),
  useWorkoutActions: () => workoutActions,
});

type Props = Record<string, any>;
let backupOptions: Props = {};
let csvOptions: Props = {};
mockModule('../../src/hooks/useBackupTransfer', {
  useBackupTransfer: (options: Props) => {
    backupOptions = options;
    return { restoreBackup: async () => {} };
  },
});
mockModule('../../src/hooks/useCsvImportFlow', {
  useCsvImportFlow: (options: Props) => {
    csvOptions = options;
    return { preview: null, startImport: async () => {} };
  },
});
mockModule('../../src/components/CsvImportModal', { CsvImportModal: () => null });

const { I18nProvider } = require('../../src/i18n') as typeof import('../../src/i18n');
const { SettingsProvider, useSettings } =
  require('../../src/context/SettingsContext') as typeof import('../../src/context/SettingsContext');
const { LocaleGate } =
  require('../../src/context/LocaleGate') as typeof import('../../src/context/LocaleGate');
const { OnboardingModal } =
  require('../../src/components/OnboardingModal') as typeof import('../../src/components/OnboardingModal');
const { ReloadAllTabsContext, TabActivationContext, createActivationEmitter, useReloadOnActivate } =
  require('../../src/hooks/useReloadOnActivate') as typeof import('../../src/hooks/useReloadOnActivate');
const { useRefreshAfterImport } =
  require('../../src/hooks/useRefreshAfterImport') as typeof import('../../src/hooks/useRefreshAfterImport');

let current: ReturnType<typeof useSettings>;
let mounts = 0;
let routineReloads = 0;
let splashes = 0;

/** Stands in for the Workout tab: counts mounts and the reloads its routine list is asked for. */
function WorkoutTab() {
  React.useState(() => ++mounts);
  current = useSettings();
  useReloadOnActivate(() => {
    routineReloads++;
  });
  return React.createElement('Text', null, `unit:${current.unit}`);
}

function Splash() {
  splashes++;
  return React.createElement('Text', null, 'splash');
}

function reset(seed: Record<string, string> = {}) {
  for (const key of Object.keys(store)) delete store[key];
  Object.assign(store, seed);
  writes.length = 0;
  syncRequests.length = 0;
  workoutCalls.length = 0;
  mounts = 0;
  routineReloads = 0;
  splashes = 0;
}

/** The providers above the app's content, as in App.tsx. */
function appShell(content: React.ReactNode): React.ReactElement {
  return React.createElement(I18nProvider, {
    deviceTags: ['en-US'],
    children: React.createElement(SettingsProvider, {
      children: React.createElement(LocaleGate, {
        ceilingMs: 60_000,
        fallback: React.createElement(Splash),
        children: content,
      }),
    }),
  });
}

/** The app shell in small: one emitter for the Workout tab, and "reload all tabs" firing it. */
async function mountApp(): Promise<Renderer> {
  const workoutEmitter = createActivationEmitter();
  const tree = appShell(
    React.createElement(
      ReloadAllTabsContext.Provider,
      { value: () => workoutEmitter.emit() },
      React.createElement(OnboardingModal, { visible: true, onFinish: () => {} }),
      React.createElement(
        TabActivationContext.Provider,
        { value: workoutEmitter },
        React.createElement(WorkoutTab),
      ),
    ),
  );
  const r = await renderAsync(tree);
  for (let turn = 0; turn < 10; turn++) await flush();
  assert.equal(current.loading, false, 'settings did not finish loading');
  splashes = 0;
  return r;
}

/** What a restore does to the settings table: it inserts only the keys that are missing. */
function mergeMissing(settings: Record<string, string>) {
  for (const [key, value] of Object.entries(settings)) {
    if (!Object.hasOwn(store, key)) store[key] = value;
  }
}

async function restoreFromGuide(settings: Record<string, string>) {
  mergeMissing(settings);
  await act(async () => {
    await backupOptions.onRestored();
  });
  for (let turn = 0; turn < 5; turn++) await flush();
}

const press = (r: Renderer, key: Parameters<typeof en>[0]) => pressByLabelAsync(r, en(key));
const switchOf = (r: Renderer, label: string) =>
  byLabel(r, label).find(node => 'onValueChange' in node.props)!;
const restChip = (r: Renderer, text: string) =>
  byLabel(r, en('settings.defaultRestA11y', { value: text }))[0];

test('kg tapped in the guide survives a restore of an lb backup, in storage and on screen', async () => {
  reset();
  const r = await mountApp();
  await press(r, 'settings.setUnitKgA11y');
  assert.equal(store.unit, 'kg', 'the choice is stored even though kg was already shown');
  await press(r, 'onboarding.next');
  await restoreFromGuide({ unit: 'lb' });
  assert.equal(store.unit, 'kg');
  assert.equal(current.unit, 'kg');
});

test('a restore in the guide reaches the settings at once, and step 3 shows them', async () => {
  reset();
  const r = await mountApp();
  await press(r, 'onboarding.next');
  await restoreFromGuide({ unit: 'lb', body_weight_enabled: 'true', default_rest_seconds: '120' });
  assert.equal(current.unit, 'lb', 'the restored unit applies without a restart');
  assert.equal(current.bodyWeightEnabled, true);
  assert.equal(current.defaultRestSeconds, 120);
  assert.ok(allTexts(r).includes(en('onboarding.featuresTitle')));
  assert.equal(switchOf(r, en('settings.bodyWeightTitle')).props.value, true);
  assert.equal(restChip(r, '2:00').props.accessibilityState.selected, true);

  writes.length = 0;
  await press(r, 'common.done');
  assert.deepEqual(
    writes.map(([key]) => key),
    ['onboarding_completed'],
    'Done writes only the flag',
  );
});

test('a restore asks every tab to reload once, refreshes gyms and drafts, then syncs reminders once', async () => {
  reset();
  const r = await mountApp();
  await press(r, 'onboarding.next');
  assert.equal(routineReloads, 0);
  await restoreFromGuide({ week_start: 'sunday' });
  assert.equal(routineReloads, 1, 'the Workout tab reloads its routines once');
  assert.deepEqual([...workoutCalls].sort(), ['drafts', 'gyms']);
  assert.equal(syncRequests.length, 1, 'one reminder sync after the reload');
  assert.equal(current.weekStart, 'sunday');
});

test('a CSV import in the guide refreshes the same way', async () => {
  reset();
  const r = await mountApp();
  await press(r, 'onboarding.next');
  store.body_weight_enabled = 'true';
  await act(async () => {
    await csvOptions.onImported();
  });
  for (let turn = 0; turn < 5; turn++) await flush();
  assert.equal(current.bodyWeightEnabled, true);
  assert.equal(routineReloads, 1);
  assert.equal(syncRequests.length, 1);
  assert.ok(allTexts(r).includes(en('onboarding.featuresTitle')));
});

test('the reload neither closes the language gate again nor remounts the app', async () => {
  reset();
  const r = await mountApp();
  assert.equal(mounts, 1);
  await press(r, 'onboarding.next');
  await restoreFromGuide({ unit: 'lb' });
  assert.equal(splashes, 0, 'the splash never came back');
  assert.equal(mounts, 1, 'the content was not remounted');
  assert.ok(allTexts(r).includes('unit:lb'));
});

test('a language stored meanwhile is applied like a language switch, without a remount', async () => {
  reset();
  let refresh!: () => Promise<void>;
  function Capture() {
    refresh = useRefreshAfterImport();
    return null;
  }
  const workoutEmitter = createActivationEmitter();
  const r = await renderAsync(
    appShell([
      React.createElement(Capture, { key: 'capture' }),
      React.createElement(
        TabActivationContext.Provider,
        { key: 'tab', value: workoutEmitter },
        React.createElement(WorkoutTab),
      ),
      React.createElement(LanguageProbe, { key: 'language' }),
    ]),
  );
  for (let turn = 0; turn < 10; turn++) await flush();
  splashes = 0;
  assert.ok(allTexts(r).includes('Workout'));
  store.locale = 'de';
  await act(async () => {
    await refresh();
  });
  for (let turn = 0; turn < 5; turn++) await flush();
  assert.ok(allTexts(r).includes('Training'));
  assert.equal(mounts, 1);
  assert.equal(splashes, 0);
});

function LanguageProbe() {
  const { t } = (require('../../src/i18n') as typeof import('../../src/i18n')).useI18n();
  return React.createElement('Text', null, t('nav.workout'));
}
