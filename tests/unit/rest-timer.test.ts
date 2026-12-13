import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  restAlarmForAppState,
  restArmingPolicy,
  restFinishFeedback,
  restSoundSubtitleKey,
  shiftRestCountdown,
} from '../../src/utils/restTimer';
import { catalogs } from '../../src/i18n/catalog';

const NOW = 1_700_000_000_000;

describe('shiftRestCountdown', () => {
  it('moves the end and the total together so the progress bar does not jump back', () => {
    const shifted = shiftRestCountdown(
      { endsAt: NOW + 60_000, totalSeconds: 60, exerciseName: 'Squat' },
      30,
      NOW,
    );
    assert.deepEqual(shifted, { endsAt: NOW + 90_000, totalSeconds: 90, exerciseName: 'Squat' });
  });

  it('shortens a rest that still has time left', () => {
    const shifted = shiftRestCountdown({ endsAt: NOW + 40_000, totalSeconds: 60 }, -30, NOW);
    assert.deepEqual(shifted, { endsAt: NOW + 10_000, totalSeconds: 30 });
  });

  it('returns null when subtracting leaves no time', () => {
    assert.equal(shiftRestCountdown({ endsAt: NOW + 20_000, totalSeconds: 60 }, -30, NOW), null);
  });
});

describe('restAlarmForAppState', () => {
  const rest = { endsAt: NOW + 90_000, totalSeconds: 90, exerciseName: 'Bench Press' };

  it('arms the OS alarm for the running rest when the app goes to the background', () => {
    assert.deepEqual(restAlarmForAppState('background', rest, NOW + 10_000), {
      kind: 'arm',
      endsAt: NOW + 90_000,
      exerciseName: 'Bench Press',
    });
  });

  it('does not arm when no rest is running', () => {
    assert.deepEqual(restAlarmForAppState('background', null, NOW), { kind: 'none' });
  });

  it('does not arm once the rest has already ended', () => {
    assert.deepEqual(restAlarmForAppState('background', rest, NOW + 90_000), { kind: 'none' });
  });

  it('cancels the OS alarm when the app returns to the foreground, so the in-app countdown alerts instead', () => {
    assert.deepEqual(restAlarmForAppState('active', rest, NOW + 10_000), { kind: 'cancel' });
  });

  it('leaves the alarm alone on transient inactive states', () => {
    assert.deepEqual(restAlarmForAppState('inactive', rest, NOW + 10_000), { kind: 'none' });
  });
});

describe('restAlarmForAppState with alwaysArmed', () => {
  const rest = { endsAt: NOW + 90_000, totalSeconds: 90, exerciseName: 'Bench Press' };
  const options = { alwaysArmed: true };

  it('never cancels on foregrounding, so the armed rest-end sound survives', () => {
    assert.deepEqual(restAlarmForAppState('active', rest, NOW + 10_000, options), {
      kind: 'none',
    });
  });

  it('still arms on backgrounding and ignores ended rests', () => {
    assert.deepEqual(restAlarmForAppState('background', rest, NOW + 10_000, options), {
      kind: 'arm',
      endsAt: NOW + 90_000,
      exerciseName: 'Bench Press',
    });
    assert.deepEqual(restAlarmForAppState('background', rest, NOW + 90_000, options), {
      kind: 'none',
    });
  });

  it('keeps cancelling on foregrounding when alwaysArmed is off or missing', () => {
    assert.deepEqual(restAlarmForAppState('active', rest, NOW, { alwaysArmed: false }), {
      kind: 'cancel',
    });
  });
});

describe('restArmingPolicy', () => {
  it('arms natively on Android for the whole rest and passes the sound flag', () => {
    assert.deepEqual(restArmingPolicy({ cueNative: true, soundEnabled: false, os: 'android' }), {
      armAtRestStart: true,
      alwaysArmed: false,
      sound: false,
    });
    assert.deepEqual(restArmingPolicy({ cueNative: true, soundEnabled: true, os: 'android' }), {
      armAtRestStart: true,
      alwaysArmed: false,
      sound: true,
    });
  });

  it('arms at rest start on iOS only when the sound is on', () => {
    assert.deepEqual(restArmingPolicy({ cueNative: false, soundEnabled: true, os: 'ios' }), {
      armAtRestStart: true,
      alwaysArmed: true,
      sound: true,
    });
    assert.deepEqual(restArmingPolicy({ cueNative: false, soundEnabled: false, os: 'ios' }), {
      armAtRestStart: false,
      alwaysArmed: false,
      sound: false,
    });
  });

  it('never arms at rest start on web, where a notification would pop over the open page', () => {
    assert.equal(
      restArmingPolicy({ cueNative: false, soundEnabled: true, os: 'web' }).armAtRestStart,
      false,
    );
  });
});

describe('restFinishFeedback', () => {
  const due = {
    soundEnabled: true,
    alreadyFinished: false,
    expiredRecently: true,
    foreground: true,
    cueNative: false,
  };

  it('buzzes and plays the tone for a rest that ended in the foreground', () => {
    assert.deepEqual(restFinishFeedback(due), { buzz: true, tone: true });
  });

  it('plays no tone when the setting is off', () => {
    assert.deepEqual(restFinishFeedback({ ...due, soundEnabled: false }), {
      buzz: true,
      tone: false,
    });
  });

  it('stays silent on resume, in the background, when already finished or when native plays it', () => {
    const silent = { buzz: false, tone: false };
    assert.deepEqual(restFinishFeedback({ ...due, expiredRecently: false }), silent);
    assert.deepEqual(restFinishFeedback({ ...due, foreground: false }), silent);
    assert.deepEqual(restFinishFeedback({ ...due, alreadyFinished: true }), silent);
    assert.deepEqual(restFinishFeedback({ ...due, cueNative: true }), silent);
  });
});

describe('restSoundSubtitleKey', () => {
  it('describes what the rest-end sound does on each platform', () => {
    assert.equal(restSoundSubtitleKey('android'), 'settings.restSoundSubtitleAndroid');
    assert.equal(restSoundSubtitleKey('ios'), 'settings.restSoundSubtitleIos');
    assert.equal(restSoundSubtitleKey('web'), 'settings.restSoundSubtitleWeb');
  });

  it('only promises the 3, 2, 1 beeps and the vibration on Android', () => {
    for (const locale of ['en', 'de'] as const) {
      const text = (os: string) => catalogs[locale][restSoundSubtitleKey(os)];
      assert.match(text('android'), /3, 2, 1/);
      assert.doesNotMatch(text('ios'), /3, 2, 1/);
      assert.doesNotMatch(text('web'), /3, 2, 1/);
    }
  });
});
