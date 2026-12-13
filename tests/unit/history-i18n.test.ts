import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Gym } from '../../src/types';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = { id: filename, filename, loaded: true, exports } as NodeJS.Module;
}

const iconProxy = new Proxy({}, { get: (_target, name) => name }) as Record<string, unknown>;

const FlatList = (props: {
  data: unknown[];
  ListEmptyComponent?: React.ReactElement;
}): React.ReactElement | null =>
  props.data.length === 0 ? (props.ListEmptyComponent ?? null) : null;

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
  ActionSheet: 'ActionSheet',
  AppTouchable: 'TouchableOpacity',
  Chip: 'Chip',
  ScreenHeader: 'ScreenHeader',
  SegmentedControl: 'SegmentedControl',
});
mockModule('../../src/components/glass/GlassSurface', { GlassSurface: 'View' });
mockModule('../../src/components/UndoToast', { UndoToast: 'UndoToast' });
mockModule('../../src/screens/history/HistoryCalendar', { HistoryCalendar: 'HistoryCalendar' });
mockModule('../../src/screens/history/HistoryCard', { HistoryCard: 'HistoryCard' });
mockModule('../../src/components/RoutineEditorModal', { RoutineEditorModal: 'RoutineEditorModal' });
mockModule('../../src/components/ExercisePickerModal', {
  ExercisePickerModal: 'ExercisePickerModal',
});
mockModule('../../src/navigation/dockInset', { useDockInset: () => 0 });
mockModule('../../src/hooks/useModalAccessibility', { useModalAccessibility: () => null });
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({ trackingTypesEnabled: false, trackingTypeOverrides: {} }),
});

let controller: Record<string, unknown> = {};
mockModule('../../src/screens/history/useHistoryController', {
  useHistoryController: () => controller,
});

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

const gyms: Gym[] = [
  { id: 'g1', name: 'Home', isDefault: true, color: '#f00', createdAt: '2024-01-01T00:00:00.000Z' },
  {
    id: 'g2',
    name: 'Studio X',
    isDefault: false,
    color: '#0f0',
    createdAt: '2024-01-01T00:00:00.000Z',
  },
];

function makeController(): Record<string, unknown> {
  return {
    header: { subtitle: undefined },
    search: { query: '', onChangeQuery: () => {}, onClear: () => {} },
    gymFilter: { visible: true, gyms, selectedGymId: null, onSelectGym: () => {} },
    viewMode: { value: 'list', onChange: () => {} },
    calendar: { visible: false },
    list: {
      loading: false,
      history: [],
      emptyCopy: { titleKey: 'history.emptyNone', showSubtitle: true },
    },
    undoToast: { visible: false, toastKey: 'none', message: '', actionLabel: '' },
    actionSheet: {},
    editModal: {
      visible: false,
      workout: null,
      gyms,
      gymTrackingEnabled: true,
      unit: 'kg',
      exerciseUnits: {},
      onClose: () => {},
      onSave: async () => {},
    },
    routineEditor: {},
    startModal: {
      visible: false,
      workoutName: '',
      gyms,
      onStart: () => {},
      onClose: () => {},
    },
  };
}

async function inGerman(element: React.ReactElement): Promise<Renderer> {
  const { I18nProvider } = await import('../../src/i18n');
  return render(React.createElement(I18nProvider, { initialLocale: 'de', children: element }));
}

test('the History tab renders its header, empty state and gym chips in German', async () => {
  controller = makeController();
  const { HistoryScreen } = await import('../../src/screens/HistoryScreen');
  const renderer = await inGerman(React.createElement(HistoryScreen));

  assert.equal(renderer.root.findByType('ScreenHeader' as never).props.title, 'Verlauf');
  const all = texts(renderer);
  assert.ok(all.includes('Noch keine Trainings erfasst'), 'German empty state');
  assert.ok(
    all.includes('Abgeschlossene Trainings erscheinen hier mit jedem Satz, PR und jeder Notiz.'),
  );
  const chips = renderer.root.findAllByType('Chip' as never).map(chip => chip.props.label);
  assert.deepEqual(chips, ['Alle Studios', 'Home', 'Studio X']);
  assert.ok(labels(renderer).includes('Trainings in Studio X anzeigen'));
});

test('the History tab keeps its English text without a provider', async () => {
  controller = makeController();
  const { HistoryScreen } = await import('../../src/screens/HistoryScreen');
  const renderer = render(React.createElement(HistoryScreen));
  assert.equal(renderer.root.findByType('ScreenHeader' as never).props.title, 'History');
  assert.ok(texts(renderer).includes('No workouts logged yet'));
  assert.ok(labels(renderer).includes('Show Studio X workouts'));
});

test('WorkoutStartModal renders in German', async () => {
  const { WorkoutStartModal } = await import('../../src/components/WorkoutStartModal');
  const renderer = await inGerman(
    React.createElement(WorkoutStartModal, {
      visible: true,
      workoutName: 'Push Day',
      gyms,
      selectedGymId: 'g1',
      onStart: () => {},
      onClose: () => {},
    }),
  );
  const all = texts(renderer);
  assert.ok(all.includes('Training starten'));
  assert.ok(all.includes('Wo trainierst du?'));
  assert.ok(all.includes('Standardstudio'));
  assert.ok(all.includes('Abbrechen'));
  const a11y = labels(renderer);
  assert.ok(a11y.includes('Home, Standardstudio'));
  assert.ok(a11y.includes('Training im Studio Home starten'));
  assert.ok(a11y.includes('Trainingsstart abbrechen'));
});

test('WorkoutEditModal renders in German and shows translated validation errors', async () => {
  const { WorkoutEditModal } = await import('../../src/components/WorkoutEditModal');
  const workout = {
    id: 'w1',
    name: 'Push Day',
    gymId: 'g1',
    startTime: new Date(2024, 5, 15, 12, 0, 0).toISOString(),
    durationSeconds: 3600,
    totalVolumeKg: 0,
    exercises: [
      {
        id: 'ae1',
        exerciseId: 'ex1',
        exercise: {
          id: 'ex1',
          name: 'Bench Press',
          category: 'strength',
          equipment: 'barbell',
          primaryMuscles: ['chest'],
        },
        restTimerSeconds: 90,
        sets: [
          { id: 's1', setNumber: 1, type: 'warmup', weightKg: 60, reps: 5, isCompleted: false },
        ],
      },
    ],
  };
  const saved: unknown[] = [];
  const renderer = await inGerman(
    React.createElement(WorkoutEditModal, {
      visible: true,
      workout: workout as never,
      gyms,
      gymTrackingEnabled: true,
      unit: 'kg',
      exerciseUnits: {},
      onClose: () => {},
      onSave: async w => {
        saved.push(w);
      },
    }),
  );
  const all = texts(renderer);
  for (const expected of [
    'Training bearbeiten',
    'Name des Trainings',
    'Datum',
    'Dauer',
    'Notizen',
    'Studio',
    'Übungen und Sätze',
    'Übung hinzufügen',
    'GEWICHT (kg)',
    'WDH.',
    'Aufw.',
    'Satz hinzufügen',
    'Abbrechen',
    'Änderungen speichern',
  ]) {
    assert.ok(all.includes(expected), `renders "${expected}"`);
  }
  const a11y = labels(renderer);
  assert.ok(a11y.includes('Satztyp ändern, aktuell Aufwärmen'));
  assert.ok(a11y.includes('Satz 1 löschen'));
  assert.ok(a11y.includes('Training dem Studio Home zuweisen'));

  // An empty name fails validation inside applyWorkoutEdits; the message is shown in German.
  const nameInput = renderer.root.findAll(
    node => node.type === ('TextInput' as never) && node.props.value === 'Push Day',
  )[0];
  act(() => nameInput.props.onChangeText('  '));
  const save = renderer.root.findAll(
    node => node.props?.accessibilityLabel === 'Änderungen am Training speichern',
  )[0];
  await act(async () => {
    await save.props.onPress();
  });
  assert.ok(texts(renderer).includes('Der Name des Trainings darf nicht leer sein'));
  assert.equal(saved.length, 0);
});

test('WorkoutEditModal leads a storage failure with a German sentence', async () => {
  const { WorkoutEditModal } = await import('../../src/components/WorkoutEditModal');
  const { translate } = await import('../../src/i18n');
  const workout = {
    id: 'w1',
    name: 'Push Day',
    gymId: 'g1',
    startTime: new Date(2024, 5, 15, 12, 0, 0).toISOString(),
    durationSeconds: 3600,
    totalVolumeKg: 0,
    exercises: [],
  };
  const renderer = await inGerman(
    React.createElement(WorkoutEditModal, {
      visible: true,
      workout: workout as never,
      gyms,
      gymTrackingEnabled: true,
      unit: 'kg',
      exerciseUnits: {},
      onClose: () => {},
      onSave: async () => {
        throw new Error('Workout w1 does not exist.');
      },
    }),
  );
  const save = renderer.root.findAll(
    node => node.props?.accessibilityLabel === 'Änderungen am Training speichern',
  )[0];
  await act(async () => {
    await save.props.onPress();
  });
  assert.ok(
    texts(renderer).includes(
      `${translate('de', 'history.edit.saveUnavailable')}\nWorkout w1 does not exist.`,
    ),
  );
});
