import assert from 'node:assert/strict';
import test from 'node:test';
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
  pressByLabel,
  pressByLabelAsync,
  renderAsync,
  type Renderer,
} from '../helpers/rendererHelpers';

// Renders the real SettingsModal against recorded setters. Child modals and the segmented control
// are replaced by components that expose their props, so each row is driven the way a user would
// and the assertions are about which setter received which value, and which dialog was raised.

const platform = { OS: 'ios', select: (o: Record<string, unknown>) => o.ios ?? o.default };
let appStateListener: ((state: string) => void) | null = null;
installReactNativeMock({
  Platform: platform,
  Switch: 'Switch',
  AppState: {
    addEventListener: (_event: string, listener: (state: string) => void) => {
      appStateListener = listener;
      return { remove: () => {} };
    },
  },
});

type Props = Record<string, any>;
const child: Record<'wheel' | 'gyms', Props> = { wheel: {}, gyms: {} };
const segments: Record<string, Props> = {};
const dialogs = createDialogRecorder();
const notices = dialogs.notices;
installDialogMock(dialogs);
installModalAccessibilityMock();
const calls: Array<[string, unknown]> = [];
let failSetters = false;
let pendingGate: Promise<void> | null = null;
const refreshGyms = () => {};
let activeWorkout: { gymId: string } | null = null;
let exactAlarm = 'unsupported';
const alarmOpened: number[] = [];

let remindersSupported = false;
mockModule('../../src/utils/workoutReminders', {
  workoutRemindersSupported: () => remindersSupported,
});

const settings: Props = {};
function setterFor(name: string) {
  return async (value: unknown) => {
    calls.push([name, value]);
    if (pendingGate) await pendingGate;
    if (failSetters) throw new Error('cannot save');
  };
}
function resetSettings(over: Props = {}) {
  Object.assign(settings, {
    unit: 'kg',
    gymTrackingEnabled: true,
    healthSyncEnabled: false,
    remoteImagesEnabled: false,
    trackingTypesEnabled: false,
    overloadEnabled: true,
    bodyWeightEnabled: false,
    defaultRestSeconds: 90,
    hapticsEnabled: true,
    oneRmFormula: 'average',
    localePreference: 'system',
    weekStart: 'monday',
    restSoundEnabled: false,
    reminderSettings: { enabled: false, days: [], hour: 18, minute: 0 },
    ...over,
  });
  for (const name of [
    'setUnit',
    'setGymTrackingEnabled',
    'setHealthSyncEnabled',
    'setRemoteImagesEnabled',
    'setTrackingTypesEnabled',
    'setOverloadEnabled',
    'setBodyWeightEnabled',
    'setDefaultRestSeconds',
    'setHapticsEnabled',
    'setOneRmFormula',
    'setLocalePreference',
    'setWeekStart',
    'setRestSoundEnabled',
    'setReminderSettings',
  ]) {
    settings[name] = setterFor(name);
  }
}
mockModule('../../src/context/SettingsContext', { useSettings: () => settings });
mockModule('../../src/context/WorkoutContext', {
  useWorkout: () => ({ activeWorkout, refreshGyms }),
});
mockModule('../../src/components/RestTimeWheelModal', {
  RestTimeWheelModal: function Wheel(props: Props) {
    child.wheel = props;
    return null;
  },
});
const guide: Props = {};
mockModule('../../src/components/OnboardingModal', {
  OnboardingModal: function Guide(props: Props) {
    Object.assign(guide, props);
    return null;
  },
});
mockModule('../../src/components/GymProfilesModal', {
  GymProfilesModal: function Gyms(props: Props) {
    child.gyms = props;
    return null;
  },
});
mockModule('../../src/components/ui', {
  SegmentedControl: function Segmented(props: Props) {
    segments[props.accessibilityLabel] = props;
    return null;
  },
});
mockModule('../../src/utils/exactAlarms', {
  getExactAlarmStatus: () => exactAlarm,
  openExactAlarmSettings: () => {
    alarmOpened.push(1);
  },
});

let backupState: Props = {};
const backupCalls: Array<[string, unknown]> = [];
let backupFailure: Error | null = null;
mockModule('../../src/utils/automaticBackup', {
  automaticBackupErrorText: (stored: string) => `stored:${stored}`,
  getAutomaticBackupState: async () => ({ ...backupState }),
  chooseAutomaticBackupFolder: async (current: unknown) => {
    backupCalls.push(['choose', current]);
    if (backupFailure) throw backupFailure;
    backupState = { ...backupState, directoryUri: 'content://new-folder' };
    return 'content://new-folder';
  },
  setAutomaticBackupEnabled: async (enabled: boolean) => {
    backupCalls.push(['enable', enabled]);
    if (backupFailure) throw backupFailure;
    backupState = { ...backupState, enabled };
  },
  runAutomaticBackup: async (options: unknown) => {
    backupCalls.push(['run', options && (options as Props).force]);
    if (backupFailure) throw backupFailure;
    backupState = { ...backupState, lastSuccessAt: '2026-12-13T10:00:00.000Z', lastError: null };
  },
});

const { SettingsModal } =
  require('../../src/components/SettingsModal') as typeof import('../../src/components/SettingsModal');

let closed = 0;
async function open(
  os = 'ios',
  over: Props = {},
  visible = true,
  backup: Props = {},
  running: { gymId: string } | null = null,
): Promise<Renderer> {
  platform.OS = os;
  calls.length = 0;
  dialogs.reset();
  backupCalls.length = 0;
  alarmOpened.length = 0;
  failSetters = false;
  pendingGate = null;
  backupFailure = null;
  closed = 0;
  activeWorkout = running;
  exactAlarm = 'unsupported';
  backupState = {
    directoryUri: null,
    enabled: false,
    lastSuccessAt: null,
    lastError: null,
    ...backup,
  };
  resetSettings(over);
  return renderAsync(React.createElement(SettingsModal, { visible, onClose: () => closed++ }));
}

const switchOf = (r: Renderer, title: string) =>
  byLabel(r, title).find(n => 'onValueChange' in n.props)!;
async function toggle(r: Renderer, title: string, value: boolean) {
  await act(async () => {
    await switchOf(r, title).props.onValueChange(value);
  });
}

test('nothing is rendered while the modal is hidden', async () => {
  const r = await open('ios', {}, false);
  assert.equal(r.toJSON(), null);
});

test('each switch shows the stored value', async () => {
  const r = await open('ios', { gymTrackingEnabled: false, bodyWeightEnabled: true });
  assert.equal(switchOf(r, en('settings.gymTrackingTitle')).props.value, false);
  assert.equal(switchOf(r, en('settings.bodyWeightTitle')).props.value, true);
  assert.equal(switchOf(r, en('settings.nextTargetsTitle')).props.value, true);
  assert.equal(switchOf(r, en('settings.photosTitle')).props.value, false);
});

const TOGGLES: Array<[string, string, string, boolean]> = [
  ['gym tracking', 'settings.gymTrackingTitle', 'setGymTrackingEnabled', false],
  ['next targets', 'settings.nextTargetsTitle', 'setOverloadEnabled', false],
  ['tracking types', 'settings.trackingTypesA11y', 'setTrackingTypesEnabled', true],
  ['body weight', 'settings.bodyWeightTitle', 'setBodyWeightEnabled', true],
  ['photos', 'settings.photosTitle', 'setRemoteImagesEnabled', true],
  ['health sync', 'settings.healthSyncTitle', 'setHealthSyncEnabled', true],
  ['haptics', 'settings.hapticsTitle', 'setHapticsEnabled', false],
  ['rest sound', 'settings.restSoundTitle', 'setRestSoundEnabled', true],
];

for (const [name, title, setter, value] of TOGGLES) {
  test(`${name}: flipping the switch passes ${value} to ${setter}`, async () => {
    const r = await open('ios');
    await toggle(r, en(title as never), value);
    assert.deepEqual(calls, [[setter, value]]);
  });
}

test('a switch set to the value it already has changes nothing', async () => {
  const r = await open('ios');
  await toggle(r, en('settings.gymTrackingTitle'), true);
  await toggle(r, en('settings.nextTargetsTitle'), true);
  await toggle(r, en('settings.photosTitle'), false);
  assert.deepEqual(calls, []);
});

test('a failed save is swallowed and the switches work again afterwards', async () => {
  const r = await open('ios');
  failSetters = true;
  await toggle(r, en('settings.photosTitle'), true);
  assert.equal(switchOf(r, en('settings.photosTitle')).props.disabled, false);
  failSetters = false;
  await toggle(r, en('settings.photosTitle'), true);
  assert.deepEqual(calls, [
    ['setRemoteImagesEnabled', true],
    ['setRemoteImagesEnabled', true],
  ]);
});

test('while one setting is saving, the other switches are disabled and ignore changes', async () => {
  const r = await open('ios');
  let release!: () => void;
  pendingGate = new Promise<void>(resolve => {
    release = resolve;
  });
  let first!: Promise<void>;
  await act(async () => {
    first = switchOf(r, en('settings.photosTitle')).props.onValueChange(true);
  });
  assert.equal(switchOf(r, en('settings.gymTrackingTitle')).props.disabled, true);
  assert.ok(allTexts(r).includes(en('logger.saving')));
  await act(async () => {
    await switchOf(r, en('settings.gymTrackingTitle')).props.onValueChange(false);
  });
  assert.deepEqual(calls, [['setRemoteImagesEnabled', true]]);
  release();
  await act(async () => {
    await first;
  });
  assert.equal(switchOf(r, en('settings.gymTrackingTitle')).props.disabled, false);
  assert.ok(!allTexts(r).includes(en('logger.saving')));
});

test('choosing the other weight unit saves it; the current unit does nothing', async () => {
  const r = await open('ios');
  await pressByLabelAsync(r, en('settings.setUnitKgA11y'));
  assert.deepEqual(calls, []);
  await pressByLabelAsync(r, en('settings.setUnitLbA11y'));
  assert.deepEqual(calls, [['setUnit', 'lb']]);
});

test('the language, first weekday and 1RM formula pickers save the chosen option', async () => {
  await open('ios');
  assert.deepEqual(
    segments[en('settings.languageTitle')].options.map((o: Props) => o.key),
    ['system', 'en', 'de'],
  );
  assert.equal(segments[en('settings.languageTitle')].value, 'system');
  await act(async () => segments[en('settings.languageTitle')].onChange('de'));
  await act(async () => segments[en('settings.weekStartTitle')].onChange('sunday'));
  await act(async () => segments[en('settings.oneRmTitle')].onChange('epley'));
  assert.deepEqual(
    segments[en('settings.oneRmTitle')].options.map((o: Props) => o.key),
    ['average', 'epley', 'brzycki'],
  );
  assert.deepEqual(calls, [
    ['setLocalePreference', 'de'],
    ['setWeekStart', 'sunday'],
    ['setOneRmFormula', 'epley'],
  ]);
});

test('a picker whose save fails keeps showing the stored option and leaves the error dialog to the settings', async () => {
  await open('ios');
  failSetters = true;
  await act(async () => segments[en('settings.languageTitle')].onChange('en'));
  await flush();
  assert.deepEqual(calls, [['setLocalePreference', 'en']]);
  assert.equal(segments[en('settings.languageTitle')].value, 'system');
  assert.deepEqual(
    notices,
    [],
    'the provider raises the dialog; the modal must not add a second one',
  );
});

test('the default rest row opens the wheel with the current value and saves the chosen one', async () => {
  const r = await open('ios', { defaultRestSeconds: 90 });
  assert.equal(child.wheel.visible, false);
  pressByLabel(r, en('settings.defaultRestA11y', { value: '1:30' }));
  assert.equal(child.wheel.visible, true);
  assert.equal(child.wheel.initialSeconds, 90);
  await act(async () => {
    await child.wheel.onSave(120);
  });
  assert.deepEqual(calls, [['setDefaultRestSeconds', 120]]);
  assert.equal(child.wheel.visible, false);
});

test('a failed default rest save closes the wheel and the row keeps the stored time', async () => {
  const r = await open('ios');
  pressByLabel(r, en('settings.defaultRestA11y', { value: '1:30' }));
  failSetters = true;
  await act(async () => {
    await child.wheel.onSave(30);
  });
  assert.deepEqual(calls, [['setDefaultRestSeconds', 30]]);
  assert.equal(child.wheel.visible, false);
  assert.equal(byLabel(r, en('settings.defaultRestA11y', { value: '1:30' })).length > 0, true);
  assert.deepEqual(notices, []);
});

test('manage gyms opens the gym profiles, and Done closes everything', async () => {
  const r = await open('ios');
  pressByLabel(r, en('settings.manageGymsA11y'));
  assert.equal(child.gyms.visible, true);
  assert.equal(child.gyms.onGymsChanged, refreshGyms);
  pressByLabel(r, en('common.done'));
  assert.equal(closed, 1);
  assert.equal(child.gyms.visible, false);
  pressByLabel(r, en('settings.closeA11y'));
  assert.equal(closed, 2);
});

test('the gym profiles receive the gym of the running workout', async () => {
  await open('ios', {}, true, {}, { gymId: 'gym-7' });
  assert.equal(child.gyms.activeWorkoutGymId, 'gym-7');
});

test('the haptics and health rows are not offered on the web', async () => {
  const r = await open('web');
  assert.equal(byLabel(r, en('settings.hapticsTitle')).length, 0);
  assert.equal(byLabel(r, en('settings.healthSyncTitle')).length, 0);
  assert.equal(byLabel(r, en('settings.autoBackupA11y')).length, 0);
});

test('the Allow alarms button shows when exact alarms are denied and opens the system page', async () => {
  const r = await open('android');
  assert.equal(byLabel(r, en('settings.allowAlarmsA11y')).length, 0);
  exactAlarm = 'denied';
  await act(async () => {
    appStateListener!('background');
  });
  assert.equal(byLabel(r, en('settings.allowAlarmsA11y')).length, 0, 'only refreshed on return');
  await act(async () => {
    appStateListener!('active');
  });
  pressByLabel(r, en('settings.allowAlarmsA11y'));
  assert.deepEqual(alarmOpened, [1]);
});

test('automatic backup shows its state, with a folder chosen and a past backup', async () => {
  const r = await open('android', {}, true, {
    directoryUri: 'content://folder',
    enabled: true,
    lastSuccessAt: '2026-12-13T10:00:00.000Z',
    lastError: 'boom',
  });
  await flush();
  const texts = allTexts(r);
  assert.ok(texts.includes(en('settings.backupFolderSelected')));
  assert.ok(texts.includes(en('settings.latestAttemptFailed', { error: 'stored:boom' })));
  assert.ok(texts.some(text => text.startsWith('Last backup: ')));
  assert.equal(switchOf(r, en('settings.autoBackupA11y')).props.value, true);
});

test('with no folder yet the backup switch and Back up now are disabled', async () => {
  const r = await open('android');
  await flush();
  assert.ok(allTexts(r).includes(en('settings.backupFolderChoose')));
  assert.ok(allTexts(r).includes(en('settings.noBackupYet')));
  assert.equal(switchOf(r, en('settings.autoBackupA11y')).props.disabled, true);
  await pressByLabelAsync(r, en('settings.backUpNowA11y'));
  assert.deepEqual(backupCalls, []);
});

test('choosing a backup folder stores it and the screen then shows it as selected', async () => {
  const r = await open('android');
  await flush();
  await pressByLabelAsync(r, en('settings.chooseFolderA11y'));
  assert.deepEqual(backupCalls, [['choose', null]]);
  assert.ok(allTexts(r).includes(en('settings.backupFolderSelected')));
  await pressByLabelAsync(r, en('settings.changeFolderA11y'));
  assert.deepEqual(backupCalls[1], ['choose', 'content://new-folder']);
});

test('a failed folder choice raises the folder error dialog', async () => {
  const r = await open('android');
  await flush();
  backupFailure = new Error('no access');
  await pressByLabelAsync(r, en('settings.chooseFolderA11y'));
  assert.deepEqual(notices, [
    {
      title: en('settings.backupFolderErrorTitle'),
      message: `${en('settings.backupFolderErrorMessage')}\nno access`,
    },
  ]);
});

test('turning automatic backup on saves it; a failure raises the automatic backup dialog', async () => {
  const r = await open('android', {}, true, { directoryUri: 'content://folder' });
  await flush();
  await act(async () => {
    await switchOf(r, en('settings.autoBackupA11y')).props.onValueChange(true);
  });
  assert.deepEqual(backupCalls, [['enable', true]]);
  assert.equal(switchOf(r, en('settings.autoBackupA11y')).props.value, true);
  await act(async () => {
    await switchOf(r, en('settings.autoBackupA11y')).props.onValueChange(true);
  });
  assert.equal(backupCalls.length, 1, 'no change, no call');
  backupFailure = new Error('quota');
  await act(async () => {
    await switchOf(r, en('settings.autoBackupA11y')).props.onValueChange(false);
  });
  assert.deepEqual(notices, [
    {
      title: en('settings.autoBackupErrorTitle'),
      message: `${en('settings.autoBackupErrorMessage')}\nquota`,
    },
  ]);
});

test('Back up now forces a backup and confirms it; a failure says so', async () => {
  const r = await open('android', {}, true, { directoryUri: 'content://folder' });
  await flush();
  await pressByLabelAsync(r, en('settings.backUpNowA11y'));
  assert.deepEqual(backupCalls, [['run', true]]);
  assert.deepEqual(notices, [
    { title: en('data.saveDoneTitle'), message: en('settings.backupSavedMessage') },
  ]);
  assert.ok(allTexts(r).some(text => text.startsWith('Last backup: ')));
  backupFailure = new Error('disk full');
  await pressByLabelAsync(r, en('settings.backUpNowA11y'));
  assert.equal(notices[1].title, en('settings.backupFailedTitle'));
  assert.equal(notices[1].message, `${en('settings.backupFailedMessage')}\ndisk full`);
});

test('Show welcome guide closes Settings and opens the guide, whatever the stored flag says', async () => {
  const r = await open();
  assert.equal(guide.visible, false);
  pressByLabel(r, en('onboarding.showGuide'));
  assert.equal(closed, 1);
  assert.equal(guide.visible, true);

  // Settings is hidden by its parent after onClose; the guide must outlive that.
  await act(async () => {
    r.update(React.createElement(SettingsModal, { visible: false, onClose: () => closed++ }));
  });
  assert.equal(guide.visible, true);
  await act(async () => {
    guide.onFinish();
  });
  assert.equal(guide.visible, false);
});

test('the reminder controls are hidden where the platform cannot deliver reminders', async () => {
  remindersSupported = false;
  const r = await open('ios');
  assert.equal(allTexts(r).includes(en('reminders.settingsTitle')), false);
});

test('the reminder controls show on a supporting platform and save through the setter', async () => {
  remindersSupported = true;
  try {
    const r = await open('ios', {
      reminderSettings: { enabled: true, days: [1], hour: 18, minute: 0 },
      weekStart: 'sunday',
    });
    assert.ok(allTexts(r).includes(en('reminders.settingsTitle')));
    // The week start is handed on: Sunday leads the bead row.
    const beads = r.root.findAll(
      node =>
        node.props?.accessibilityRole === 'button' &&
        node.props?.accessibilityState?.selected !== undefined &&
        /day$/.test(String(node.props.accessibilityLabel)),
    );
    assert.equal(beads.length, 7);
    assert.equal(beads[0].props.accessibilityLabel, 'Sunday');
    await pressByLabelAsync(r, 'Wednesday');
    assert.deepEqual(calls, [
      ['setReminderSettings', { enabled: true, days: [1, 3], hour: 18, minute: 0 }],
    ]);
  } finally {
    remindersSupported = false;
  }
});

test('a failed reminder save is swallowed by the sheet', async () => {
  remindersSupported = true;
  try {
    const r = await open('ios');
    failSetters = true;
    await toggle(r, en('reminders.settingsTitle'), true);
    assert.deepEqual(calls, [
      ['setReminderSettings', { enabled: true, days: [], hour: 18, minute: 0 }],
    ]);
  } finally {
    remindersSupported = false;
  }
});

test('the sheet hands the denied outcome to the reminder controls', async () => {
  remindersSupported = true;
  try {
    const note = en('reminders.deniedNote');
    const denied = await open('ios', {
      reminderSettings: { enabled: true, days: [1], hour: 18, minute: 0 },
      reminderSyncOutcome: 'denied',
    });
    assert.ok(allTexts(denied).includes(note));
    const fine = await open('ios', {
      reminderSettings: { enabled: true, days: [1], hour: 18, minute: 0 },
      reminderSyncOutcome: 'scheduled',
    });
    assert.equal(allTexts(fine).includes(note), false);
  } finally {
    remindersSupported = false;
  }
});
