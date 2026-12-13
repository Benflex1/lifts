import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { I18nProvider, englishTranslate, translate, type Translate } from '../../src/i18n';
import { formatDuration, formatDurationCompact } from '../../src/utils/calculator';
import { restNotificationContent } from '../../src/utils/restNotificationContent';
import {
  formatPlateBreakdown,
  generateWarmupRamp,
  warmupPresetDescription,
  warmupPresetName,
} from '../../src/workout/warmup';
import { formatWorkoutShareText } from '../../src/workout/share-text';
import type { Workout } from '../../src/types';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = { id: filename, filename, loaded: true, exports } as NodeJS.Module;
}

const iconProxy = new Proxy({}, { get: (_target, name) => name }) as Record<string, unknown>;

mockModule('react-native', {
  View: 'View',
  Text: 'Text',
  TextInput: 'TextInput',
  TouchableOpacity: 'TouchableOpacity',
  ScrollView: 'ScrollView',
  Pressable: 'Pressable',
  Modal: 'Modal',
  Animated: { View: 'View', Value: class {}, timing: () => ({ start: () => {} }) },
  FlatList: ({
    data,
    renderItem,
  }: {
    data: unknown[];
    renderItem: (info: { item: unknown }) => React.ReactNode;
  }) => React.createElement(React.Fragment, null, ...data.map(item => renderItem({ item }))),
  Platform: { OS: 'web' },
  StyleSheet: { create: (styles: unknown) => styles },
  Dimensions: { get: () => ({ width: 400, height: 800 }) },
});
mockModule('lucide-react-native', iconProxy);
mockModule('react-native-safe-area-context', { SafeAreaView: 'SafeAreaView' });
mockModule('../../src/components/ui', { AppTouchable: 'TouchableOpacity' });
mockModule('../../src/hooks/useModalAccessibility', { useModalAccessibility: () => null });
mockModule('expo-haptics', {
  selectionAsync: async () => {},
  impactAsync: async () => {},
  notificationAsync: async () => {},
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const de: Translate = (key, params) => translate('de', key, params);

function textOf(node: unknown): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (node && typeof node === 'object' && 'children' in node) {
    return textOf((node as { children: unknown }).children);
  }
  return '';
}

function renderDe(element: React.ReactElement): TestRenderer.ReactTestRenderer {
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(I18nProvider, { initialLocale: 'de', deviceTags: [], children: element }),
    );
  });
  return renderer;
}

function allTexts(renderer: TestRenderer.ReactTestRenderer): string[] {
  return renderer.root.findAllByType('Text' as any).map(inst => textOf(inst));
}

function labels(renderer: TestRenderer.ReactTestRenderer): string[] {
  return renderer.root
    .findAll(node => typeof node.props?.accessibilityLabel === 'string')
    .map(node => node.props.accessibilityLabel as string);
}

test('formatDuration keeps the English letters and writes Std. / Min. / Sek. in German', () => {
  assert.equal(formatDuration(3900), '1h 5m');
  assert.equal(formatDuration(90), '1m 30s');
  assert.equal(formatDuration(45), '45s');
  assert.equal(formatDuration(3900, de), '1 Std. 5 Min.');
  assert.equal(formatDuration(90, de), '1 Min. 30 Sek.');
  assert.equal(formatDuration(45, de), '45 Sek.');
  assert.equal(formatDuration(3900, englishTranslate), '1h 5m');
  assert.equal(englishTranslate('common.duration.hoursUnit'), 'h');
  assert.equal(de('common.duration.minutesUnit'), 'Min.');
});

test('formatDurationCompact drops empty parts and follows the language', () => {
  assert.equal(formatDurationCompact(30), '30s');
  assert.equal(formatDurationCompact(120), '2m');
  assert.equal(formatDurationCompact(150), '2m 30s');
  assert.equal(formatDurationCompact(120, de), '2 Min.');
  assert.equal(formatDurationCompact(150, de), '2 Min. 30 Sek.');
});

test('the rest-end notification is English by default and German with the German translator', () => {
  assert.deepEqual(restNotificationContent(), {
    title: 'Rest Finished!',
    body: 'Time for your next set.',
  });
  assert.equal(
    restNotificationContent('Bench Press').body,
    'Time for your next set of Bench Press.',
  );
  const german = restNotificationContent('Bankdrücken', de);
  assert.equal(german.title, 'Pause vorbei!');
  assert.equal(german.body, 'Zeit für deinen nächsten Satz: Bankdrücken.');
});

test('warm-up names, bar label and plate breakdown follow the translator', () => {
  assert.equal(warmupPresetName('strength'), 'Standard Strength');
  assert.equal(warmupPresetName('strength', de), 'Kraft (Standard)');
  assert.match(warmupPresetDescription('quick', de), /Schnelles Aufwärmen/);
  const ramp = generateWarmupRamp(
    { workingWeightKg: 100, barWeightKg: 20, unit: 'kg', preset: 'strength' },
    de,
  );
  assert.equal(ramp[0].label, 'Stange');
  assert.equal(formatPlateBreakdown(ramp[0].plates, 'kg', de), 'Leere Stange');
  assert.equal(formatPlateBreakdown(ramp[1].plates, 'kg', de), '15 / Seite');
  assert.equal(formatPlateBreakdown(ramp[1].plates, 'kg'), '15 / side');
});

test('the shared workout text takes its duration letters from the translator', () => {
  const workout = {
    id: 'w1',
    name: 'Push',
    startTime: '2026-12-01T10:00:00.000Z',
    durationSeconds: 3900,
    totalVolumeKg: 0,
    exercises: [],
  } as unknown as Workout;
  assert.match(formatWorkoutShareText(workout, 'kg', 'x'), /^Push · x\n1h 5m · 0 kg · 0 sets/);
  assert.match(
    formatWorkoutShareText(workout, 'kg', 'x', undefined, de),
    /^Push · x\n1 Std. 5 Min. · 0 kg · 0 Sätze/,
  );
});

test('the draft recovery modal reads German', async () => {
  const { DraftRecoveryModal } = await import('../../src/components/DraftRecoveryModal');
  const draft = {
    savedAt: '2026-12-01T10:00:00.000Z',
    workout: {
      id: 'w1',
      name: '',
      durationSeconds: 3900,
      exercises: [{ sets: [{ isCompleted: true }, { isCompleted: false }] }],
    },
  };
  const renderer = renderDe(
    React.createElement(DraftRecoveryModal, {
      visible: true,
      drafts: [draft] as never,
      onResume: () => {},
      onDiscard: () => {},
      onClose: () => {},
    }),
  );
  const texts = allTexts(renderer);
  assert.ok(texts.includes('Pausierte Trainings'));
  assert.ok(texts.includes('Unbenanntes Training'));
  assert.ok(texts.includes('1 Std. 5 Min.'));
  assert.ok(texts.includes('1 Übung • 1 Satz'));
  assert.ok(texts.includes('Fortsetzen'));
  assert.ok(labels(renderer).includes('Wiederherstellung schließen'));
});

test('the rest timer wheel reads German, including its presets', async () => {
  const { RestTimeWheelModal } = await import('../../src/components/RestTimeWheelModal');
  const renderer = renderDe(
    React.createElement(RestTimeWheelModal, {
      visible: true,
      initialSeconds: 90,
      onClose: () => {},
      onSave: () => {},
    }),
  );
  const texts = allTexts(renderer);
  assert.ok(texts.includes('Pausentimer'));
  assert.ok(texts.includes('Aus'));
  assert.ok(texts.includes('1 Min. 30 Sek.'));
  assert.ok(texts.includes('Pausenzeit festlegen'));
  assert.ok(labels(renderer).includes('Pausenvorgabe 2 Min.'));
});

test('the superset modal reads German', async () => {
  const { SupersetModal } = await import('../../src/components/SupersetModal');
  const renderer = renderDe(
    React.createElement(SupersetModal, {
      visible: true,
      currentExerciseId: 'a',
      exercises: [
        { id: 'a', name: 'Bankdrücken', category: 'chest', equipment: 'barbell', setsCount: 3 },
        { id: 'b', name: 'Rudern' },
      ],
      onClose: () => {},
      onSaveSuperset: () => {},
      onUngroupSuperset: () => {},
    }),
  );
  const texts = allTexts(renderer);
  assert.ok(texts.includes('Supersatz erstellen'));
  assert.ok(texts.includes('Brust · Langhantel'));
  assert.ok(texts.includes('· 3 Sätze'));
  assert.ok(texts.includes('Wähle mindestens 1 weitere Übung für einen Supersatz'));
  assert.ok(labels(renderer).includes('Bankdrücken, ausgewählt'));
});

test('the barbell sleeve reads German', async () => {
  const { BarbellSleeveVisual } = await import('../../src/components/BarbellSleeveVisual');
  const renderer = renderDe(
    React.createElement(BarbellSleeveVisual, {
      unit: 'kg',
      calculation: {
        targetWeight: 20,
        barWeight: 20,
        weightPerSide: 0,
        plates: [],
        remainder: 0,
      } as never,
    }),
  );
  const texts = allTexts(renderer);
  assert.ok(texts.includes('Leere Stange (20 kg)'));
  assert.ok(texts.includes('Stange 20 kg'));
});
