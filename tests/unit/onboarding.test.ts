import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { act } from 'react-test-renderer';
import { I18nProvider } from '../../src/i18n';
import { installReactNativeMock, mockModule } from '../helpers/rntlHarness';
import { en, installModalAccessibilityMock } from '../helpers/testDoubles';
import {
  allTexts,
  byLabel,
  flush,
  pressByLabel,
  pressByLabelAsync,
  renderAsync,
  type Renderer,
} from '../helpers/rendererHelpers';

const announcements: string[] = [];
installReactNativeMock({
  Switch: 'Switch',
  AccessibilityInfo: {
    announceForAccessibility: (text: string) => void announcements.push(text),
    setAccessibilityFocus: () => {},
    isScreenReaderEnabled: async () => false,
    addEventListener: () => ({ remove: () => {} }),
  },
});
installModalAccessibilityMock();

type Props = Record<string, any>;

// --- doubles ---------------------------------------------------------------------------------
const settingCalls: Array<[string, unknown]> = [];
let storedSettings: Record<string, string> = {};
let storeFailure: Error | null = null;
let usage: Record<string, { count: number; lastUsedAt: string }> = {};
let drafts: unknown[] = [];
let storeReads = 0;
mockModule('../../src/database/db', {
  getSetting: async (key: string) => storedSettings[key] ?? null,
  setSetting: async (key: string, value: string) => {
    settingCalls.push([key, value]);
    if (storeFailure) throw storeFailure;
    storedSettings[key] = value;
  },
  getStore: async () => {
    storeReads += 1;
    return { getExerciseUsage: async () => usage, getWorkoutDrafts: async () => drafts };
  },
});

const settings: Props = {};
const setterCalls: Array<[string, unknown]> = [];
function resetSettings(over: Props = {}) {
  setterCalls.length = 0;
  Object.assign(settings, {
    loading: false,
    unit: 'kg',
    bodyWeightEnabled: false,
    trackingTypesEnabled: false,
    defaultRestSeconds: 0,
    ...over,
  });
  for (const name of [
    'setUnit',
    'setBodyWeightEnabled',
    'setTrackingTypesEnabled',
    'setDefaultRestSeconds',
  ]) {
    settings[name] = async (value: unknown) => {
      setterCalls.push([name, value]);
    };
  }
}
mockModule('../../src/context/SettingsContext', { useSettings: () => settings });

const workout: Props = {};
const storage: Props = {};
mockModule('../../src/context/WorkoutContext', { useWorkout: () => workout });
mockModule('../../src/context/StorageContext', { useStorage: () => storage });

let csvOptions: Props = {};
let csvPreview: unknown = null;
const flowCalls: string[] = [];
mockModule('../../src/hooks/useCsvImportFlow', {
  useCsvImportFlow: (options: Props) => {
    csvOptions = options;
    return {
      preview: csvPreview,
      fileName: '',
      gymId: '',
      skipDuplicates: true,
      isImporting: false,
      startImport: async () => void flowCalls.push('import'),
      assignExercise: async () => {},
      setCustomExercise: async () => {},
      selectGym: async () => {},
      toggleSkipDuplicates: async () => {},
      confirmImport: async () => {},
      closePreview: () => {},
    };
  },
});
let backupOptions: Props = {};
mockModule('../../src/hooks/useBackupTransfer', {
  useBackupTransfer: (options: Props) => {
    backupOptions = options;
    return { restoreBackup: async () => void flowCalls.push('restore') };
  },
});
let refreshes = 0;
mockModule('../../src/hooks/useRefreshAfterImport', {
  useRefreshAfterImport: () => async () => {
    refreshes++;
  },
});
mockModule('../../src/components/CsvImportModal', {
  CsvImportModal: function CsvImportModal() {
    return null;
  },
});
let errors = 0;
mockModule('../../src/utils/errorReporting', {
  reportError: () => {
    errors += 1;
  },
});

const { OnboardingModal } =
  require('../../src/components/OnboardingModal') as typeof import('../../src/components/OnboardingModal');
const { useOnboardingGate } =
  require('../../src/hooks/useOnboardingGate') as typeof import('../../src/hooks/useOnboardingGate');
const { ONBOARDING_COMPLETED_KEY, decideOnboarding, shouldShowOnboarding } =
  require('../../src/workout/onboarding') as typeof import('../../src/workout/onboarding');
const { isBackupExcludedSetting, isDeviceLocalSetting } =
  require('../../src/utils/settings') as typeof import('../../src/utils/settings');

// --- pure rules ------------------------------------------------------------------------------
test('the flow shows only for an unset flag with no workouts and no drafts', () => {
  const fresh = { completedFlag: null, workoutCount: 0, draftCount: 0 };
  assert.equal(shouldShowOnboarding(fresh), true);
  assert.equal(shouldShowOnboarding({ ...fresh, completedFlag: 'true' }), false);
  assert.equal(shouldShowOnboarding({ ...fresh, workoutCount: 1 }), false);
  assert.equal(shouldShowOnboarding({ ...fresh, draftCount: 1 }), false);
});

test('an install with workouts gets the flag written, a draft alone does not', () => {
  const fresh = { completedFlag: null, workoutCount: 0, draftCount: 0 };
  assert.equal(decideOnboarding({ ...fresh, workoutCount: 3 }), 'mark-completed');
  assert.equal(decideOnboarding({ ...fresh, workoutCount: 3, draftCount: 1 }), 'mark-completed');
  assert.equal(decideOnboarding({ ...fresh, draftCount: 1 }), 'none');
  assert.equal(decideOnboarding({ ...fresh, completedFlag: 'true', workoutCount: 3 }), 'none');
});

test('the flag is a device-local setting, so backups neither export nor restore it', () => {
  assert.equal(ONBOARDING_COMPLETED_KEY, 'onboarding_completed');
  assert.equal(isDeviceLocalSetting(ONBOARDING_COMPLETED_KEY), true);
  assert.equal(isBackupExcludedSetting(ONBOARDING_COMPLETED_KEY), true);
});

// --- the modal -------------------------------------------------------------------------------
let finished = 0;
async function open(over: Props = {}, visible = true, locale?: 'de'): Promise<Renderer> {
  resetSettings(over);
  settingCalls.length = 0;
  storedSettings = {};
  storeFailure = null;
  flowCalls.length = 0;
  csvPreview = null;
  errors = 0;
  finished = 0;
  Object.assign(workout, { gyms: [], isWorkingOut: false, availableDrafts: [] });
  const modal = React.createElement(OnboardingModal, { visible, onFinish: () => finished++ });
  return renderAsync(
    locale ? React.createElement(I18nProvider, { initialLocale: locale, children: modal }) : modal,
  );
}
const flagWrites = () => settingCalls.filter(([key]) => key === ONBOARDING_COMPLETED_KEY);
const press = (
  r: Renderer,
  key: Parameters<typeof en>[0],
  params?: Record<string, string | number>,
) => pressByLabelAsync(r, en(key, params));
const next = (r: Renderer) => press(r, 'onboarding.next');
const restLabel = (text: string) => en('settings.defaultRestA11y', { value: text });

test('nothing is rendered while the flow is hidden', async () => {
  const r = await open({}, false);
  assert.equal(r.toJSON(), null);
});

test('step 1 shows the unit choice and Skip writes the flag and finishes', async () => {
  const r = await open();
  assert.ok(allTexts(r).includes(en('onboarding.unitTitle')));
  assert.ok(allTexts(r).includes(en('onboarding.step', { step: 1, total: 3 })));
  await press(r, 'onboarding.skipA11y');
  assert.deepEqual(flagWrites(), [[ONBOARDING_COMPLETED_KEY, 'true']]);
  assert.equal(finished, 1);
  assert.deepEqual(setterCalls, []);
});

test('Skip works on every step and never applies the feature choices', async () => {
  for (const skipAt of [2, 3]) {
    const r = await open();
    await next(r);
    if (skipAt === 3) {
      await next(r);
      pressByLabel(r, restLabel('2:00'));
    }
    await press(r, 'onboarding.skipA11y');
    assert.equal(flagWrites().length, 1, `skip on step ${skipAt}`);
    assert.equal(finished, 1);
    assert.deepEqual(setterCalls, []);
  }
});

test('the system close action (Escape on the web) skips', async () => {
  const r = await open();
  const modal = r.root.findAllByType('Modal' as never)[0];
  await act(async () => {
    modal.props.onRequestClose();
  });
  assert.equal(flagWrites().length, 1);
  assert.equal(finished, 1);
});

test('choosing a unit sets it at once, the unit already shown included', async () => {
  const r = await open();
  await press(r, 'settings.setUnitKgA11y');
  assert.deepEqual(setterCalls, [['setUnit', 'kg']]);
  await press(r, 'settings.setUnitLbA11y');
  assert.deepEqual(setterCalls, [
    ['setUnit', 'kg'],
    ['setUnit', 'lb'],
  ]);
});

test('a unit that fails to save does not break the flow', async () => {
  const r = await open();
  settings.setUnit = async () => {
    throw new Error('cannot save');
  };
  await press(r, 'settings.setUnitLbA11y');
  await next(r);
  assert.ok(allTexts(r).includes(en('onboarding.dataTitle')));
});

test('step 2 offers import and restore, and either success continues to step 3', async () => {
  const r = await open();
  await next(r);
  assert.ok(allTexts(r).includes(en('onboarding.dataTitle')));

  await press(r, 'onboarding.import');
  await press(r, 'onboarding.restore');
  assert.deepEqual(flowCalls, ['import', 'restore']);
  assert.equal(csvOptions.defaultUnit, 'kg');

  refreshes = 0;
  await act(async () => {
    await csvOptions.onImported();
  });
  assert.ok(allTexts(r).includes(en('onboarding.featuresTitle')));
  assert.equal(refreshes, 1, 'what the import brought in is shown at once');

  const again = await open();
  await next(again);
  await act(async () => {
    await backupOptions.onRestored();
  });
  assert.ok(allTexts(again).includes(en('onboarding.featuresTitle')));
  assert.equal(refreshes, 2, 'what the restore brought in is shown at once');
});

test('step 2 can be continued without importing anything', async () => {
  const r = await open();
  await next(r);
  await next(r);
  assert.ok(allTexts(r).includes(en('onboarding.featuresTitle')));
  assert.deepEqual(flowCalls, []);
});

test('the welcome sheet steps aside while the import preview is open', async () => {
  const r = await open();
  await next(r);
  const welcome = () => r.root.findAllByType('Modal' as never)[0];
  assert.equal(welcome().props.visible, true);
  csvPreview = { preview: true };
  await act(async () => {
    r.update(React.createElement(OnboardingModal, { visible: true, onFinish: () => {} }));
  });
  assert.equal(welcome().props.visible, false);
  assert.ok(allTexts(r).includes(en('onboarding.dataTitle')));
});

async function toFeatures(over: Props = {}) {
  const r = await open(over);
  await next(r);
  await next(r);
  return r;
}

test('finishing with 2:00 sets the default rest to 120 seconds and writes the flag', async () => {
  const r = await toFeatures();
  pressByLabel(r, restLabel('2:00'));
  await press(r, 'common.done');
  assert.deepEqual(setterCalls, [['setDefaultRestSeconds', 120]]);
  assert.equal(flagWrites().length, 1);
  assert.equal(finished, 1);
});

test('the other rest choices map to 0 (off), 90 and 180 seconds', async () => {
  for (const [label, seconds, start] of [
    [en('settings.off'), 0, 90],
    ['1:30', 90, 0],
    ['3:00', 180, 0],
  ] as const) {
    const r = await toFeatures({ defaultRestSeconds: start });
    pressByLabel(r, restLabel(label));
    await press(r, 'common.done');
    assert.deepEqual(setterCalls, [['setDefaultRestSeconds', seconds]], label);
  }
});

test('the rest choice marks the stored value and finishing unchanged writes no setting', async () => {
  const r = await toFeatures({ defaultRestSeconds: 120 });
  assert.equal(byLabel(r, restLabel('2:00'))[0].props.accessibilityState.selected, true);
  assert.equal(byLabel(r, restLabel('3:00'))[0].props.accessibilityState.selected, false);
  await press(r, 'common.done');
  assert.deepEqual(setterCalls, []);
  assert.equal(flagWrites().length, 1);
});

test('the feature switches are applied when the flow is finished', async () => {
  const r = await toFeatures();
  const flip = (label: string, value: boolean) =>
    act(async () => {
      byLabel(r, label)
        .find(node => 'onValueChange' in node.props)!
        .props.onValueChange(value);
    });
  await flip(en('settings.bodyWeightTitle'), true);
  await flip(en('settings.trackingTypesA11y'), true);
  assert.deepEqual(setterCalls, []);
  await press(r, 'common.done');
  assert.deepEqual(setterCalls, [
    ['setBodyWeightEnabled', true],
    ['setTrackingTypesEnabled', true],
  ]);
});

test('a failing setting does not stop the others or the flag', async () => {
  const r = await toFeatures();
  settings.setBodyWeightEnabled = async () => {
    throw new Error('cannot save');
  };
  await act(async () => {
    byLabel(r, en('settings.bodyWeightTitle'))
      .find(node => 'onValueChange' in node.props)!
      .props.onValueChange(true);
  });
  pressByLabel(r, restLabel('3:00'));
  await press(r, 'common.done');
  assert.deepEqual(setterCalls, [['setDefaultRestSeconds', 180]]);
  assert.equal(flagWrites().length, 1);
  assert.equal(finished, 1);
});

const switchOf = (r: Renderer, label: string) =>
  byLabel(r, label).find(node => 'onValueChange' in node.props)!;

test('step 3 switches start from the current settings', async () => {
  const r = await toFeatures({ bodyWeightEnabled: true, trackingTypesEnabled: false });
  assert.equal(switchOf(r, en('settings.bodyWeightTitle')).props.value, true);
  assert.equal(switchOf(r, en('settings.trackingTypesA11y')).props.value, false);
});

test('after a restore, step 3 shows the settings as they are then and writes nothing untouched', async () => {
  const r = await open();
  await next(r);
  // A restore changed the stored settings between opening the flow and reaching step 3.
  Object.assign(settings, {
    bodyWeightEnabled: true,
    trackingTypesEnabled: true,
    defaultRestSeconds: 180,
  });
  await act(async () => {
    await backupOptions.onRestored();
  });
  assert.equal(switchOf(r, en('settings.bodyWeightTitle')).props.value, true);
  assert.equal(switchOf(r, en('settings.trackingTypesA11y')).props.value, true);
  assert.equal(byLabel(r, restLabel('3:00'))[0].props.accessibilityState.selected, true);
  await press(r, 'common.done');
  assert.deepEqual(setterCalls, []);
  assert.equal(flagWrites().length, 1);
  assert.equal(finished, 1);
});

test('after a restore only the control that was touched is written', async () => {
  const r = await open();
  await next(r);
  Object.assign(settings, { bodyWeightEnabled: true, defaultRestSeconds: 180 });
  await act(async () => {
    await backupOptions.onRestored();
  });
  pressByLabel(r, restLabel('2:00'));
  await press(r, 'common.done');
  assert.deepEqual(setterCalls, [['setDefaultRestSeconds', 120]]);
});

test('a switch flipped and flipped back writes nothing', async () => {
  const r = await toFeatures();
  const flip = (value: boolean) =>
    act(async () => {
      switchOf(r, en('settings.bodyWeightTitle')).props.onValueChange(value);
    });
  await flip(true);
  await flip(false);
  await press(r, 'common.done');
  assert.deepEqual(setterCalls, []);
});

test('the skip control is named by its visible word in both languages', async () => {
  const r = await open();
  // Label in name: the accessible name contains the word on screen, whatever its case.
  const containsWord = (name: string, word: string) =>
    name.toLocaleLowerCase().includes(word.toLocaleLowerCase());
  assert.ok(containsWord(en('onboarding.skipA11y'), en('onboarding.skip')));
  const de = await open({}, true, 'de');
  assert.ok(containsWord('Einführung überspringen', 'Überspringen'));
  assert.ok(byLabel(de, 'Einführung überspringen').length > 0);
  assert.equal(
    r.root.findAllByProps({ accessibilityLabel: en('onboarding.skipA11y') }).length > 0,
    true,
  );
});

test('moving to another step announces its position and title', async () => {
  const r = await open();
  announcements.length = 0;
  await next(r);
  assert.deepEqual(announcements, ['Step 2 of 3: Bring your history']);
  await next(r);
  assert.deepEqual(announcements.slice(1), ['Step 3 of 3: Switch on what you need']);
});

test('the step announcement is in the app language', async () => {
  const r = await open({}, true, 'de');
  announcements.length = 0;
  await pressByLabelAsync(r, 'Weiter');
  assert.deepEqual(announcements, ['Schritt 2 von 3: Bring deinen Verlauf mit']);
});

test('reaching step 3 after a restore announces it too', async () => {
  const r = await open();
  await next(r);
  announcements.length = 0;
  await act(async () => {
    await backupOptions.onRestored();
  });
  assert.deepEqual(announcements, ['Step 3 of 3: Switch on what you need']);
});

test('the unit choices are radio buttons in a group, the current unit checked', async () => {
  const r = await open({ unit: 'lb' });
  const group = r.root.findAll(node => node.props?.accessibilityRole === 'radiogroup');
  assert.equal(group.length > 0, true);
  assert.equal(group[0].props.accessibilityLabel, en('onboarding.unitGroupA11y'));
  const kg = byLabel(r, en('settings.setUnitKgA11y')).find(node => node.props.onPress)!;
  const lb = byLabel(r, en('settings.setUnitLbA11y')).find(node => node.props.onPress)!;
  for (const option of [kg, lb]) assert.equal(option.props.accessibilityRole, 'radio');
  assert.equal(kg.props.accessibilityState.checked, false);
  assert.equal(lb.props.accessibilityState.checked, true);
  assert.ok(group[0].findAll(node => node === kg).length === 1, 'kg sits inside the group');
});

test('the skip control has a stable id for device journeys', async () => {
  const r = await open();
  const skip = r.root.findAll(node => node.props?.testID === 'onboarding-skip');
  assert.equal(skip.length > 0, true);
  assert.equal(skip[0].props.accessibilityLabel, en('onboarding.skipA11y'));
});

test('a flag that cannot be written is reported but the flow still closes', async () => {
  const r = await open();
  storeFailure = new Error('disk full');
  await press(r, 'onboarding.skipA11y');
  assert.equal(errors, 1);
  assert.equal(finished, 1);
});

test('reopening starts again at step 1 with the current settings', async () => {
  const r = await toFeatures();
  await act(async () => {
    r.update(React.createElement(OnboardingModal, { visible: false, onFinish: () => {} }));
  });
  await act(async () => {
    r.update(React.createElement(OnboardingModal, { visible: true, onFinish: () => {} }));
  });
  assert.ok(allTexts(r).includes(en('onboarding.unitTitle')));
});

test('the first step is shown in German', async () => {
  const r = await open({}, true, 'de');
  const texts = allTexts(r);
  assert.ok(texts.includes('Willkommen bei Lifts'));
  assert.ok(texts.includes('Schritt 1 von 3'));
  assert.ok(texts.includes('Überspringen'));
  assert.ok(texts.includes('Weiter'));
  assert.equal(byLabel(r, 'Einheit auf Pfund stellen').length > 0, true);
});

// --- the mount rule ----------------------------------------------------------------------------
function GateProbe() {
  const gate = useOnboardingGate();
  return React.createElement('Text', null, gate.visible ? 'visible' : 'hidden');
}
async function mountGate(over: { settings?: Props; storage?: Props; workout?: Props } = {}) {
  resetSettings(over.settings);
  Object.assign(storage, { isReady: true, isReadOnly: false, ...over.storage });
  Object.assign(workout, {
    isWorkingOut: false,
    availableDrafts: [],
    isDraftModalOpen: false,
    ...over.workout,
  });
  settingCalls.length = 0;
  storeReads = 0;
  errors = 0;
  const r = await renderAsync(React.createElement(GateProbe));
  await flush();
  return r;
}
const shown = (r: Renderer) => allTexts(r)[0];

test('a fresh install opens the flow once settings and storage have loaded', async () => {
  storedSettings = {};
  usage = {};
  drafts = [];
  const r = await mountGate();
  assert.equal(shown(r), 'visible');
});

test('nothing is decided on default values while settings or storage are loading', async () => {
  storedSettings = {};
  usage = {};
  drafts = [];
  const r = await mountGate({ settings: { loading: true }, storage: { isReady: false } });
  assert.equal(storeReads, 0);
  assert.equal(shown(r), 'hidden');

  settings.loading = false;
  await act(async () => r.update(React.createElement(GateProbe)));
  await flush();
  assert.equal(storeReads, 0, 'storage is still not ready');

  storage.isReady = true;
  await act(async () => r.update(React.createElement(GateProbe)));
  await flush();
  assert.equal(storeReads, 1);
  assert.equal(shown(r), 'visible');

  await act(async () => r.update(React.createElement(GateProbe)));
  await flush();
  assert.equal(storeReads, 1, 'decided once');
});

test('a read-only window never opens the flow', async () => {
  storedSettings = {};
  usage = {};
  drafts = [];
  const r = await mountGate({ storage: { isReadOnly: true } });
  assert.equal(storeReads, 0);
  assert.equal(shown(r), 'hidden');
});

test('a completed flag keeps the flow closed', async () => {
  storedSettings = { [ONBOARDING_COMPLETED_KEY]: 'true' };
  usage = {};
  drafts = [];
  const r = await mountGate();
  assert.equal(shown(r), 'hidden');
  assert.deepEqual(settingCalls, []);
});

test('an install that already has workouts gets the flag without seeing the flow', async () => {
  storedSettings = {};
  usage = { bench: { count: 4, lastUsedAt: '2026-01-01T00:00:00.000Z' } };
  drafts = [];
  const r = await mountGate();
  assert.equal(shown(r), 'hidden');
  assert.deepEqual(settingCalls, [[ONBOARDING_COMPLETED_KEY, 'true']]);
});

test('a paused draft in the store keeps the flow closed without writing the flag', async () => {
  storedSettings = {};
  usage = {};
  drafts = [{ workout: { id: 'w1' } }];
  const r = await mountGate();
  assert.equal(shown(r), 'hidden');
  assert.deepEqual(settingCalls, []);
});

test('drafts the recovery UI already lists keep the flow closed', async () => {
  storedSettings = {};
  usage = {};
  drafts = [];
  const r = await mountGate({ workout: { availableDrafts: [{ workout: { id: 'w1' } }] } });
  assert.equal(shown(r), 'hidden');
});

test('an active workout keeps the flow closed, now and when it starts later', async () => {
  storedSettings = {};
  usage = {};
  drafts = [];
  const running = await mountGate({ workout: { isWorkingOut: true } });
  assert.equal(shown(running), 'hidden');

  const r = await mountGate();
  assert.equal(shown(r), 'visible');
  workout.isWorkingOut = true;
  await act(async () => r.update(React.createElement(GateProbe)));
  assert.equal(shown(r), 'hidden', 'hidden over a workout that started after the decision');
});

test('the draft recovery modal being open hides the flow', async () => {
  storedSettings = {};
  usage = {};
  drafts = [];
  const r = await mountGate({ workout: { isDraftModalOpen: true } });
  assert.equal(shown(r), 'hidden');
});

test('a store that cannot be read is reported and the flow stays closed', async () => {
  storedSettings = {};
  usage = null as never;
  drafts = [];
  const r = await mountGate();
  assert.equal(shown(r), 'hidden');
  assert.equal(errors, 1);
});

test('a failed flag write does not reopen the flow within the launch', async () => {
  storedSettings = {};
  usage = { bench: { count: 1, lastUsedAt: '2026-01-01T00:00:00.000Z' } };
  drafts = [];
  storeFailure = new Error('disk full');
  const r = await mountGate();
  assert.equal(errors, 1);
  assert.equal(shown(r), 'hidden');
  await act(async () => r.update(React.createElement(GateProbe)));
  await flush();
  assert.equal(storeReads, 1);
  assert.equal(settingCalls.length, 1, 'no second attempt');
  storeFailure = null;
});

test('finishing closes the flow for good', async () => {
  storedSettings = {};
  usage = {};
  drafts = [];
  let gate!: ReturnType<typeof useOnboardingGate>;
  function Capture() {
    gate = useOnboardingGate();
    return null;
  }
  resetSettings();
  Object.assign(storage, { isReady: true, isReadOnly: false });
  Object.assign(workout, { isWorkingOut: false, availableDrafts: [], isDraftModalOpen: false });
  await renderAsync(React.createElement(Capture));
  await flush();
  assert.equal(gate.visible, true);
  await act(async () => gate.finish());
  assert.equal(gate.visible, false);
});
