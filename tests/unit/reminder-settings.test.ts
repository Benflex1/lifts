import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { act } from 'react-test-renderer';
import { I18nProvider } from '../../src/i18n';
import { installReactNativeMock } from '../helpers/rntlHarness';
import { allTexts, byLabel, renderAsync, textOf, type Renderer } from '../helpers/rendererHelpers';
import type { ReminderSettings as Value } from '../../src/workout/reminders';

installReactNativeMock({ Switch: 'Switch' });

const { ReminderSettings } =
  require('../../src/components/ReminderSettings') as typeof import('../../src/components/ReminderSettings');

const base: Value = { enabled: true, days: [1, 3], hour: 18, minute: 0 };
const changes: Value[] = [];

async function show(
  settings: Value = base,
  weekStart: 'monday' | 'sunday' = 'monday',
  locale: 'en' | 'de' = 'en',
  notificationsDenied = false,
): Promise<Renderer> {
  changes.length = 0;
  return renderAsync(
    React.createElement(I18nProvider, {
      initialLocale: locale,
      children: React.createElement(ReminderSettings, {
        settings,
        weekStart,
        notificationsDenied,
        onChange: (next: Value) => changes.push(next),
      }),
    }),
  );
}

const press = (r: Renderer, label: string) =>
  act(() => {
    byLabel(r, label)
      .find(node => typeof node.props.onPress === 'function')!
      .props.onPress();
  });

const allTextsOf = (node: { findAllByType: (type: never) => unknown[] }) =>
  node
    .findAllByType('Text' as never)
    .map(inst => textOf(inst))
    .join('');

const beads = (r: Renderer) =>
  r.root.findAll(
    node =>
      typeof node.props?.onPress === 'function' &&
      node.props.accessibilityState?.selected !== undefined,
  );

test('the switch reports the new enabled value and keeps the rest', async () => {
  const r = await show({ ...base, enabled: false });
  const sw = r.root.find(node => node.props?.accessibilityRole === 'switch');
  assert.equal(sw.props.accessibilityState.checked, false);
  act(() => sw.props.onValueChange(true));
  assert.deepEqual(changes, [{ ...base, enabled: true }]);
});

test('days and time are hidden while reminders are off', async () => {
  const r = await show({ ...base, enabled: false });
  assert.equal(beads(r).length, 0);
  assert.equal(allTexts(r).includes('Training days'), false);
});

test('day beads are toggle buttons ordered by the week start, named by weekday', async () => {
  const monday = await show(base, 'monday');
  assert.deepEqual(
    beads(monday).map(node => node.props.accessibilityLabel),
    ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  );
  assert.deepEqual(
    beads(monday).map(node => node.props.accessibilityState.selected),
    [true, false, true, false, false, false, false],
  );
  assert.ok(beads(monday).every(node => node.props.accessibilityRole === 'button'));
  const sunday = await show(base, 'sunday');
  assert.equal(beads(sunday)[0].props.accessibilityLabel, 'Sunday');
  assert.deepEqual(
    beads(sunday).map(node => allTextsOf(node)),
    ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  );
});

test('tapping a bead adds or removes that weekday (getDay value)', async () => {
  const r = await show();
  press(r, 'Sunday');
  press(r, 'Monday');
  assert.deepEqual(
    changes.map(next => next.days),
    [[0, 1, 3], [3]],
  );
});

test('the hour stepper wraps around and leaves the minutes alone', async () => {
  const late = await show({ ...base, hour: 23, minute: 15 });
  press(late, 'One hour later');
  assert.deepEqual(changes[0], { ...base, hour: 0, minute: 15 });
  const early = await show({ ...base, hour: 0, minute: 15 });
  press(early, 'One hour earlier');
  assert.deepEqual(changes[0], { ...base, hour: 23, minute: 15 });
});

test('the minute stepper moves in fives, wraps around and leaves the hour alone', async () => {
  const top = await show({ ...base, hour: 9, minute: 55 });
  press(top, 'Five minutes later');
  assert.deepEqual(changes[0], { ...base, hour: 9, minute: 0 });
  const bottom = await show({ ...base, hour: 9, minute: 0 });
  press(bottom, 'Five minutes earlier');
  assert.deepEqual(changes[0], { ...base, hour: 9, minute: 55 });
});

test('the time shows 12-hour in English and 24-hour in German', async () => {
  const en = await show({ ...base, hour: 18, minute: 5 });
  assert.ok(allTexts(en).some(text => /^6:05\s?PM$/.test(text)));
  const de = await show({ ...base, hour: 18, minute: 5 }, 'monday', 'de');
  assert.ok(allTexts(de).includes('18:05'));
});

test('German renders its own labels, with weekday names and narrow letters', async () => {
  const r = await show(base, 'monday', 'de');
  assert.ok(allTexts(r).includes('Trainingserinnerungen'));
  assert.ok(allTexts(r).includes('Trainingstage'));
  assert.deepEqual(
    beads(r).map(node => node.props.accessibilityLabel),
    ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'],
  );
  assert.equal(byLabel(r, 'Eine Stunde später').length > 0, true);
  assert.equal(byLabel(r, 'Fünf Minuten früher').length > 0, true);
});

test('the time is a polite live region, so each step is announced', async () => {
  const r = await show();
  const time = byLabel(r, 'Reminder time, 6:00 PM')[0];
  assert.equal(time.props.accessibilityLiveRegion, 'polite');
});

test('each time stepper carries the time as its value, so iOS reads the new time too', async () => {
  for (const [locale, hour, minute, shown] of [
    ['en', 18, 5, /^6:05\sPM$/],
    ['de', 7, 30, /^0?7:30$/],
  ] as const) {
    const r = await show({ ...base, hour, minute }, 'monday', locale);
    const labels =
      locale === 'en'
        ? ['One hour earlier', 'One hour later', 'Five minutes earlier', 'Five minutes later']
        : [
            'Eine Stunde früher',
            'Eine Stunde später',
            'Fünf Minuten früher',
            'Fünf Minuten später',
          ];
    for (const label of labels) {
      const button = byLabel(r, label).find(node => typeof node.props.onPress === 'function')!;
      assert.match(button.props.accessibilityValue?.text ?? '', shown, `${locale}: ${label}`);
    }
  }
});

test('a passive note under the switch appears only when notifications are denied', async () => {
  const note =
    "Lifts isn't allowed to send notifications. Switch reminders off and on to allow them, or allow them in system settings.";
  assert.equal(allTexts(await show(base, 'monday', 'en', true)).includes(note), true);
  assert.equal(allTexts(await show(base, 'monday', 'en', false)).includes(note), false);
  assert.equal(
    allTexts(await show({ ...base, enabled: false }, 'monday', 'en', true)).includes(note),
    false,
  );
  const de = await show(base, 'monday', 'de', true);
  assert.ok(
    allTexts(de).includes(
      'Lifts darf keine Benachrichtigungen senden. Schalte die Erinnerungen aus und wieder ein, um sie zu erlauben, oder erlaube sie in den Systemeinstellungen.',
    ),
  );
});
