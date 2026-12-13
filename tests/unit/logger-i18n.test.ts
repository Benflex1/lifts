import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { I18nProvider, translate, type Translate } from '../../src/i18n';
import type { ActiveExercise, WorkoutSet } from '../../src/types';
import { validateCompletedSet, validateTargetReps } from '../../src/workout/sets';
import { suggestNextTarget } from '../../src/workout/overload';
import { formatPreviousMetric } from '../../src/workout/gym-display';
import { getSupersetMetadata, resolveNextSupersetTarget } from '../../src/workout/supersets';
import {
  getPausedWorkoutCountLabel,
  getPausedWorkoutModalSubtitle,
  pausedWorkoutConfirmLabel,
  pausedWorkoutDialogTitle,
} from '../../src/workout/session-copy';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = { id: filename, filename, loaded: true, exports } as NodeJS.Module;
}

const iconProxy = new Proxy({}, { get: (_target, name) => name }) as Record<string, unknown>;

mockModule('react-native', {
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  ScrollView: 'ScrollView',
  Pressable: 'Pressable',
  Modal: 'Modal',
  Platform: { OS: 'web' },
  StyleSheet: { create: (styles: unknown) => styles },
  Dimensions: { get: () => ({ width: 400, height: 800 }) },
});
mockModule('lucide-react-native', iconProxy);
mockModule('../../src/components/ui', { AppTouchable: 'TouchableOpacity' });
mockModule('../../src/components/ActiveExerciseCard', { ActiveExerciseCard: 'ActiveExerciseCard' });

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

function makeSet(id: string, setNumber: number, overrides: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id,
    setNumber,
    type: 'normal',
    weightKg: 100,
    reps: 5,
    isCompleted: false,
    ...overrides,
  };
}

function makeExercise(id: string, supersetId?: string): ActiveExercise {
  return {
    id,
    exerciseId: `lib-${id}`,
    supersetId,
    exercise: { id: `lib-${id}`, name: id, category: 'strength', equipment: 'barbell' },
    restTimerSeconds: 90,
    sets: [makeSet(`${id}-1`, 1), makeSet(`${id}-2`, 2)],
  } as ActiveExercise;
}

test('SetOptionsModal title reads "Satz 2 – Details" in German', async () => {
  const { SetOptionsModal } = await import('../../src/screens/activeWorkout/SetOptionsModal');
  const exercise = makeExercise('ae1');
  const renderer = renderDe(
    React.createElement(SetOptionsModal, {
      target: { activeExerciseId: 'ae1', exerciseName: 'Bench Press', set: exercise.sets[1] },
      exercises: [exercise],
      prSummary: null,
      unit: 'kg',
      bottomInset: 0,
      onClose: () => {},
      onSelectType: () => {},
      onSelectRpe: () => {},
      onMoveSet: () => {},
      onSetDropWeight: () => {},
      onOpenPlateCalculator: () => {},
      onDeleteSet: () => {},
    } as any),
  );
  const texts = allTexts(renderer);
  assert.ok(texts.includes('Satz 2 – Details'));
  assert.ok(texts.includes('Aufwärmen (A)'));
  assert.ok(texts.includes('Nach oben (auf Nr. 1)'));
  assert.ok(texts.includes('Satz löschen'));
  assert.ok(texts.includes('Fertig'));
  assert.ok(!texts.some(text => /Details$/.test(text) && text.startsWith('Set ')));
});

test('ExerciseOptionsMenu and ExerciseStream render German', async () => {
  const { ExerciseOptionsMenu } =
    await import('../../src/screens/activeWorkout/ExerciseOptionsMenu');
  const { ExerciseStream } = await import('../../src/screens/activeWorkout/ExerciseStream');
  const noop = () => {};
  const menu = renderDe(
    React.createElement(ExerciseOptionsMenu, {
      exercise: makeExercise('ae1', 'ss1'),
      exerciseIndex: 0,
      exerciseCount: 2,
      bottomInset: 0,
      trackingTypesEnabled: true,
      trackingTypeLabel: 'Zeit',
      weightUnit: 'kg',
      hasLoad: true,
      onClose: noop,
      onViewDetails: noop,
      onMoveUp: noop,
      onMoveDown: noop,
      onReorderAll: noop,
      onSwap: noop,
      onSetRestTimer: noop,
      onChangeTrackingType: noop,
      onChangeWeightUnit: noop,
      onOpenPlateCalculator: noop,
      onQuickWarmup: noop,
      onWarmupCalculator: noop,
      onEditSuperset: noop,
      onUngroupSuperset: noop,
      onEditNote: noop,
      onEditPinnedNote: noop,
      onRemoveExercise: noop,
    } as any),
  );
  const menuTexts = allTexts(menu);
  assert.ok(menuTexts.includes('Erfassen als: Zeit'));
  assert.ok(menuTexts.includes('Superset bearbeiten'));
  assert.ok(menuTexts.includes('Übung entfernen'));
  assert.ok(menuTexts.includes('Aufwärmsatz hinzufügen'));

  const stream = renderDe(
    React.createElement(ExerciseStream, {
      exercises: [],
      supersetMetaMap: new Map(),
      expandedExercises: {},
      editingNoteExId: null,
      unit: 'kg',
      exerciseUnits: {},
      showRpeColumn: false,
      gymTrackingEnabled: false,
      prSummary: null,
      keyboardHeight: 0,
      scrollRef: { current: null },
      overloadEnabled: false,
      isDeload: false,
      stickyNotes: {},
      activeStopwatch: null,
      onApplyOverload: noop,
      onExplainOverload: noop,
      onScroll: noop,
      onAddExercise: noop,
      onOpenSupersetEditor: noop,
      cardHandlers: {},
    } as any),
  );
  const streamTexts = allTexts(stream);
  assert.ok(streamTexts.includes("Los geht's"));
  assert.ok(streamTexts.includes('Übung hinzufügen'));
});

test('TrackingTypeModal closes with the translated "Schließen" label', async () => {
  const { TrackingTypeModal } = await import('../../src/components/TrackingTypeModal');
  const renderer = renderDe(
    React.createElement(TrackingTypeModal, {
      visible: true,
      exerciseName: 'Planke',
      selectedType: 'duration',
      onSelect: () => {},
      onClose: () => {},
    }),
  );
  assert.ok(renderer.root.findAll(node => node.props?.accessibilityLabel === 'Schließen').length);
  assert.ok(allTexts(renderer).includes('Sätze erfassen als'));
});

test('validators return German with the German translator and English by default', () => {
  assert.equal(validateTargetReps('', de).error, 'Die Ziel-Wdh. dürfen nicht leer sein');
  assert.equal(validateTargetReps('').error, 'Target reps cannot be empty');
  assert.equal(
    validateTargetReps('12-8', de).error,
    'Die Mindest-Wdh. dürfen die Höchst-Wdh. nicht überschreiten',
  );
  assert.equal(validateTargetReps('12-8').error, 'Minimum reps cannot exceed maximum reps');
  assert.equal(validateTargetReps('abc').error?.startsWith('Invalid target reps format.'), true);
  assert.equal(validateTargetReps('abc', de).error?.startsWith('Ungültiges Format'), true);

  const negative = makeSet('s', 1, { weightKg: -1 });
  assert.equal(validateCompletedSet(negative), 'Weight cannot be negative');
  assert.equal(validateCompletedSet(negative, de), 'Das Gewicht darf nicht negativ sein');
  assert.equal(
    validateCompletedSet(makeSet('s', 1, { reps: 0 }), de),
    'Die Wiederholungen müssen größer als 0 sein',
  );
});

test('overload reasons follow the translator', () => {
  const sets = [1, 2, 3].map(() => ({
    previousType: 'normal' as const,
    previousWeightKg: 60,
    previousReps: 12,
  }));
  const input = {
    sets,
    targetReps: '8-12',
    trackingType: 'weight_reps' as const,
    unit: 'kg' as const,
  };
  assert.equal(
    suggestNextTarget(input)?.reason,
    'Every set hit 12 reps at 60 kg last time, so add weight.',
  );
  assert.equal(
    suggestNextTarget(input, de)?.reason,
    'Letztes Mal hat jeder Satz 12 Wdh. mit 60 kg geschafft, also erhöhe das Gewicht.',
  );
  const deload = suggestNextTarget({ ...input, deload: true }, de);
  assert.ok(deload?.reason.startsWith('Deload-Woche: etwa 90 %'));
});

test('previous-set metric, superset labels and the next-up fallback name follow the translator', () => {
  const suggestion = { weightKg: 45, reps: 10, sourceGymName: 'FitX' };
  assert.equal(formatPreviousMetric(suggestion, 'kg'), '45 kg × 10 · from FitX');
  assert.equal(formatPreviousMetric(suggestion, 'kg', 'weight_reps', de), '45 kg × 10 · von FitX');

  const exercises = [makeExercise('a', 'g1'), makeExercise('b', 'g1'), makeExercise('c', 'g2')];
  assert.equal(getSupersetMetadata(exercises).get('a')?.label, 'SUPERSET A');
  assert.equal(getSupersetMetadata(exercises, de).get('a')?.label, 'SUPERSATZ A');
  const giant = [makeExercise('a', 'g'), makeExercise('b', 'g'), makeExercise('c', 'g')];
  assert.equal(getSupersetMetadata(giant, de).get('b')?.label, 'RIESENSATZ A');

  const unnamed = makeExercise('b', 'g1');
  delete (unnamed as { exercise?: unknown }).exercise;
  const workout = { exercises: [makeExercise('a', 'g1'), unnamed] } as any;
  assert.equal(resolveNextSupersetTarget(workout, 'a', 'a-1')?.nextExerciseName, 'Exercise');
  assert.equal(resolveNextSupersetTarget(workout, 'a', 'a-1', de)?.nextExerciseName, 'Übung');
});

test('paused workout copy follows the translator', () => {
  assert.equal(pausedWorkoutDialogTitle(de), 'Pausiertes Training gefunden');
  assert.equal(pausedWorkoutConfirmLabel(de), 'Gespeichertes fortsetzen');
  assert.equal(getPausedWorkoutCountLabel(1, de), 'Pausiertes Training');
  assert.equal(getPausedWorkoutCountLabel(3, de), 'Pausierte Trainings (3)');
  assert.equal(getPausedWorkoutModalSubtitle(2, de), 'Du hast 2 gespeicherte pausierte Trainings.');
});
