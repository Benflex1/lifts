import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { Exercise } from '../../src/types';
import type { MessageKey } from '../../src/i18n';
import type { MessageParams } from '../../src/i18n';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = { id: filename, filename, loaded: true, exports } as NodeJS.Module;
}

const iconProxy = new Proxy({}, { get: (_target, name) => name }) as Record<string, unknown>;

const bench: Exercise = {
  id: 'bench',
  name: 'Bench Press',
  category: 'strength',
  equipment: 'barbell',
  primaryMuscles: ['chest', 'lower back'],
  secondaryMuscles: [],
  instructions: [],
  isCustom: true,
};

let catalog: Exercise[] = [];

// Renders every row so the list row text is part of the tree.
const FlatList = (props: {
  data: Array<{ type: string; key: string; title?: string; exercise?: Exercise }>;
  renderItem: (info: { item: unknown }) => React.ReactElement;
  ListEmptyComponent?: React.ReactElement;
}): React.ReactElement =>
  React.createElement(
    'View',
    null,
    props.data.length === 0
      ? props.ListEmptyComponent
      : props.data.map(item =>
          React.createElement(React.Fragment, { key: item.key }, props.renderItem({ item })),
        ),
  );

mockModule('react-native', {
  View: 'View',
  Text: 'Text',
  TextInput: 'TextInput',
  ScrollView: 'ScrollView',
  ActivityIndicator: 'ActivityIndicator',
  TouchableOpacity: 'TouchableOpacity',
  Pressable: 'Pressable',
  Modal: 'Modal',
  FlatList,
  StyleSheet: { create: (styles: unknown) => styles, flatten: (style: unknown) => style },
  Platform: {
    OS: 'android',
    select: (spec: Record<string, unknown>) => spec.android ?? spec.default,
  },
  findNodeHandle: () => null,
});
mockModule('lucide-react-native', iconProxy);
mockModule('../../src/components/ui', {
  AppTouchable: 'TouchableOpacity',
  Chip: 'Chip',
  PRMark: 'PRMark',
  SegmentedControl: 'SegmentedControl',
  IconButton: 'IconButton',
  ScreenHeader: 'ScreenHeader',
});
mockModule('../../src/components/glass/GlassSurface', { GlassSurface: 'View' });
mockModule('../../src/components/MemoizedExerciseVisual', { ExerciseVisual: 'ExerciseVisual' });
mockModule('../../src/components/ExerciseDetailModal', {
  ExerciseDetailModal: 'ExerciseDetailModal',
});
mockModule('../../src/components/ExerciseScopeModal', { ExerciseScopeModal: 'ExerciseScopeModal' });
mockModule('../../src/components/CustomExerciseModal', {
  CustomExerciseModal: 'CustomExerciseModal',
});
mockModule('../../src/navigation/dockInset', { useDockInset: () => 0 });
mockModule('../../src/database/db', { getExerciseGymScope: async () => null });
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({ gymTrackingEnabled: false, favouriteExerciseIds: [] }),
});
mockModule('../../src/hooks/useExerciseCatalog', {
  useExerciseCatalog: () => ({ exercises: catalog, loading: false, reload: async () => {} }),
});
mockModule('../../src/hooks/useGymProfiles', {
  useGymProfiles: () => ({ gyms: [], reload: async () => {} }),
});
mockModule('../../src/hooks/useExerciseUsage', {
  useExerciseUsage: () => ({ usage: {}, reload: async () => {} }),
});
mockModule('../../src/hooks/useReloadOnActivate', { useReloadOnActivate: () => {} });

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Renderer = TestRenderer.ReactTestRenderer;

function render(element: React.ReactElement): Renderer {
  let renderer!: Renderer;
  act(() => {
    renderer = TestRenderer.create(element);
  });
  return renderer;
}

function textOf(node: unknown): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (node && typeof node === 'object' && 'children' in node) {
    return textOf((node as { children: unknown }).children);
  }
  return '';
}

function texts(renderer: Renderer): string[] {
  return renderer.root.findAllByType('Text' as never).map(inst => textOf(inst));
}

function labels(renderer: Renderer): string[] {
  return renderer.root
    .findAll(node => typeof node.props?.accessibilityLabel === 'string')
    .map(node => node.props.accessibilityLabel as string);
}

async function inGerman(element: React.ReactElement): Promise<Renderer> {
  const { I18nProvider } = await import('../../src/i18n');
  return render(React.createElement(I18nProvider, { initialLocale: 'de', children: element }));
}

test('the Exercises tab renders its header, filters, rows and empty state in German', async () => {
  catalog = [bench];
  const { ExercisesScreen } = await import('../../src/screens/ExercisesScreen');
  const renderer = await inGerman(React.createElement(ExercisesScreen));

  const header = renderer.root.findByType('ScreenHeader' as never);
  assert.equal(header.props.title, 'Übungen');
  assert.equal(header.props.right.props.accessibilityLabel, 'Eigene Übung erstellen');
  assert.equal(renderer.root.findByType('TextInput' as never).props.placeholder, 'Übungen suchen');

  const chips = renderer.root.findAllByType('Chip' as never).map(chip => chip.props.label);
  assert.equal(chips[0], 'Alle Muskeln');
  assert.ok(chips.includes('Brust'));
  assert.ok(chips.includes('Bauchmuskeln'));
  assert.ok(chips.includes('Jedes Gerät'));
  assert.ok(chips.includes('Langhantel'));
  assert.ok(chips.includes('Eigengewicht'));

  const all = texts(renderer);
  assert.ok(all.includes('Bench Press'), 'exercise names are data and stay as they are');
  assert.ok(all.includes('Brust, Unterer Rücken'));
  assert.ok(all.includes('Langhantel'));
  assert.ok(all.includes('Eigene'));
  assert.ok(labels(renderer).includes('Bench Press bearbeiten'));

  catalog = [];
  const empty = await inGerman(React.createElement(ExercisesScreen));
  assert.ok(texts(empty).includes('Keine Übungen gefunden.'));
});

test('the Exercises tab keeps its English text without a provider', async () => {
  catalog = [bench];
  const { ExercisesScreen } = await import('../../src/screens/ExercisesScreen');
  const renderer = render(React.createElement(ExercisesScreen));
  assert.equal(renderer.root.findByType('ScreenHeader' as never).props.title, 'Exercises');
  const chips = renderer.root.findAllByType('Chip' as never).map(chip => chip.props.label);
  assert.equal(chips[0], 'All Muscles');
  assert.ok(chips.includes('Chest'));
  assert.ok(chips.includes('Any Equipment'));
  assert.ok(chips.includes('Body Only'));
  assert.ok(texts(renderer).includes('Chest, Lower Back'));
  assert.ok(labels(renderer).includes('Edit Bench Press'));
});

test('muscle and equipment labels translate known ids and leave unknown ones alone', async () => {
  const options = await import('../../src/workout/exercise-options');
  const { translate } = await import('../../src/i18n/translate');
  const de = (key: MessageKey, params?: MessageParams) => translate('de', key, params);

  assert.equal(options.muscleLabel('Chest'), 'Chest');
  assert.equal(options.muscleLabel('chest', de), 'Brust');
  assert.equal(options.muscleLabel('Lower Back', de), 'Unterer Rücken');
  assert.equal(options.muscleLabel('toString', de), 'toString');
  assert.equal(options.muscleLabel('Spinalis', de), 'Spinalis');
  assert.equal(options.equipmentLabel('Body Only'), 'Body Only');
  assert.equal(options.equipmentLabel('body only', de), 'Eigengewicht');
  assert.equal(options.equipmentLabel('kettlebells', de), 'Kettlebells');
  assert.equal(options.equipmentLabel('other', de), 'Sonstiges');
  assert.equal(options.muscleFilterLabel('All'), 'All Muscles');
  assert.equal(options.muscleFilterLabel('All', de), 'Alle Muskeln');
  assert.equal(options.equipmentFilterLabel('All', de), 'Jedes Gerät');
  assert.equal(options.equipmentFilterLabel('Cable', de), 'Kabelzug');
  // The ids themselves are stored and compared, so they are never translated.
  assert.deepEqual(options.CUSTOM_MUSCLE_OPTIONS.slice(0, 2), ['Chest', 'Back']);
  assert.equal(options.EQUIPMENT_LIST[0], 'All');
});

test('instruction links and illustration descriptions follow the translator', async () => {
  const { getExerciseInstructionLink } = await import('../../src/utils/exercise-links');
  const { getExerciseVisual } = await import('../../src/utils/exercise-media');
  const { getExerciseRowViewModel, getExerciseFormGuideViewModel } =
    await import('../../src/utils/exercise-ui');
  const { translate } = await import('../../src/i18n/translate');
  const de = (key: MessageKey, params?: MessageParams) => translate('de', key, params);
  const custom: Exercise = { ...bench, id: 'custom-1', name: 'Zercher Squat' };

  assert.equal(getExerciseInstructionLink(custom).label, 'Find form videos on YouTube');
  assert.equal(
    getExerciseInstructionLink(custom, de).label,
    'Ausführungsvideos auf YouTube suchen',
  );
  assert.equal(
    getExerciseFormGuideViewModel(custom, de).label,
    getExerciseInstructionLink(custom, de).label,
  );

  assert.equal(getExerciseVisual(custom).alt, 'Zercher Squat exercise illustration');
  // A cached descriptor is rebuilt when the language changes.
  assert.equal(getExerciseVisual(custom, de).alt, 'Übungsillustration von Zercher Squat');
  assert.equal(getExerciseVisual(custom).alt, 'Zercher Squat exercise illustration');
  assert.equal(
    getExerciseRowViewModel(custom, de).visualAccessibilityLabel,
    'Übungsillustration von Zercher Squat',
  );
  assert.equal(getExerciseVisual({ ...custom, name: '  ' }, de).alt, 'Übungsillustration');
});

test('the shared English translator is the default of the pure modules', async () => {
  const { englishTranslate } = await import('../../src/i18n');
  const { describeExerciseInUse } = await import('../../src/workout/exercise-prefs');
  const { translate } = await import('../../src/i18n/translate');
  assert.equal(englishTranslate('exercises.title'), 'Exercises');
  assert.equal(
    describeExerciseInUse({ workouts: 3, routines: 1, drafts: 0 }),
    'Used in 3 workouts and 1 routine.',
  );
  assert.equal(
    describeExerciseInUse({ workouts: 3, routines: 1, drafts: 0 }, (key, params) =>
      translate('de', key, params),
    ),
    'Verwendet in 3 Trainings und 1 Routine.',
  );
});

test('the top sets card renders its title, metric tabs, rank and rep counts in German', async () => {
  const { ExercisePodiumView } = await import('../../src/components/ExercisePodiumView');
  const entry = (rank: 1 | 2 | 3, reps: number) => ({
    rank,
    metric: 'weight',
    value: 100,
    weightKg: 100,
    reps,
    trackingType: 'weight_reps',
    date: '2024-03-05T10:00:00.000Z',
  });
  const podium = {
    weight: [entry(1, 5), entry(2, 1)],
    '1rm': [],
    volume: [],
    reps: [{ ...entry(1, 12), metric: 'reps', value: 12 }],
    distance: [],
    duration: [],
  };
  const renderer = await inGerman(
    React.createElement(ExercisePodiumView, { podium: podium as never, unit: 'kg' }),
  );
  const all = texts(renderer);
  assert.ok(all.includes('Top-Sätze'));
  assert.ok(all.includes('× 5 Wdh.'));
  assert.ok(all.includes('Beste'));
  assert.ok(all.includes('2.'));
  const tabs = renderer.root.findByType('SegmentedControl' as never).props.options as Array<{
    label: string;
  }>;
  assert.deepEqual(
    tabs.map(tab => tab.label),
    ['Gewicht', 'Wdh.'],
  );

  const english = render(
    React.createElement(ExercisePodiumView, { podium: podium as never, unit: 'kg' }),
  );
  assert.ok(texts(english).includes('× 1 rep'));
  assert.ok(texts(english).includes('× 5 reps'));
});
