import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { I18nProvider, englishTranslate, translate, type Translate } from '../../src/i18n';
import { buildWeekSnapshot } from '../../src/workout/week-summary';
import { formatDaysAgo, type ProgramState } from '../../src/workout/programs';
import { formatWeekDuration } from '../../src/screens/workout/workoutScreenLogic';
import {
  GymValidationError,
  gymFailureText,
  validateGymColor,
  validateGymName,
} from '../../src/workout/gym-profile';
import { validateExerciseGymScope } from '../../src/workout/gym-scope';
import type { Exercise, Gym, Routine, RoutineExercise } from '../../src/types';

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
  ActivityIndicator: 'ActivityIndicator',
  FlatList: ({
    data,
    renderItem,
  }: {
    data: unknown[];
    renderItem: (info: { item: unknown }) => React.ReactNode;
  }) => React.createElement(React.Fragment, null, ...data.map(item => renderItem({ item }))),
  Platform: { OS: 'web' },
  StyleSheet: { create: (styles: unknown) => styles },
});
mockModule('lucide-react-native', iconProxy);
mockModule('../../src/components/ui', {
  AppTouchable: 'TouchableOpacity',
  GlassButton: 'GlassButton',
  IconButton: 'IconButton',
  Chip: 'Chip',
  ActionSheet: 'ActionSheet',
});
mockModule('../../src/components/glyphs', { SolidPlay: 'SolidPlay' });
mockModule('../../src/hooks/useModalAccessibility', { useModalAccessibility: () => null });
const dialog = { notify: async () => {}, confirm: async () => false };
mockModule('../../src/context/DialogContext', { useDialog: () => dialog });
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({ defaultRestSeconds: 90 }),
});
mockModule('../../src/database/db', {
  saveRoutine: async () => 'r1',
  renameFolder: async () => {},
  deleteFolder: async () => {},
  getGyms: async () => [],
  createGym: async () => {},
  updateGym: async () => {},
  deleteGym: async () => {},
  setDefaultGym: async () => {},
});
mockModule('../../src/components/ExercisePickerModal', {
  ExercisePickerModal: 'ExercisePickerModal',
});
mockModule('../../src/components/MemoizedExerciseVisual', { ExerciseVisual: 'ExerciseVisual' });
mockModule('../../src/components/RestTimeWheelModal', { RestTimeWheelModal: 'RestTimeWheelModal' });
mockModule('../../src/components/SupersetModal', { SupersetModal: 'SupersetModal' });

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

async function renderDeAsync(element: React.ReactElement): Promise<TestRenderer.ReactTestRenderer> {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      React.createElement(I18nProvider, { initialLocale: 'de', deviceTags: [], children: element }),
    );
  });
  return renderer;
}

function texts(renderer: TestRenderer.ReactTestRenderer): string[] {
  return renderer.root.findAllByType('Text' as any).map(inst => textOf(inst));
}

function labels(renderer: TestRenderer.ReactTestRenderer): string[] {
  return renderer.root
    .findAll(node => typeof node.props?.accessibilityLabel === 'string')
    .map(node => node.props.accessibilityLabel as string);
}

function exercise(id: string, name: string): Exercise {
  return {
    id,
    name,
    category: 'strength',
    equipment: 'barbell',
    primaryMuscles: ['chest'],
  };
}

function routineExercise(id: string, name: string): RoutineExercise {
  return {
    id,
    exerciseId: `ex-${id}`,
    exercise: exercise(`ex-${id}`, name),
    orderIndex: 0,
    targetSets: 3,
    targetReps: '8-12',
    restTimerSeconds: 90,
  };
}

function routine(id: string, name: string, count = 2): Routine {
  return {
    id,
    name,
    exercises: Array.from({ length: count }, (_, i) => routineExercise(`${id}-${i}`, `Bench ${i}`)),
    createdAt: '2024-01-01T00:00:00.000Z',
  };
}

test('the week snapshot labels its days with the locale narrow weekday', () => {
  // 2026-12-09 is a Wednesday.
  const now = new Date(2026, 11, 9, 12, 0);
  const english = buildWeekSnapshot([], now, 'monday', 'en-US');
  const german = buildWeekSnapshot([], now, 'monday', 'de-DE');
  const sundayFirst = buildWeekSnapshot([], now, 'sunday', 'de-DE');
  assert.equal(english.days.map(d => d.label).join(''), 'MTWTFSS');
  assert.equal(german.days.map(d => d.label).join(''), 'MDMDFSS');
  assert.equal(sundayFirst.days.map(d => d.label).join(''), 'SMDMDFS');
});

test('formatWeekDuration follows the translator and the number locale', () => {
  assert.equal(formatWeekDuration(5400), '1.5h');
  assert.equal(formatWeekDuration(5400, de, 'de-DE'), '1,5 Std.');
  assert.equal(formatWeekDuration(3600, de, 'de-DE'), '1,0 Std.');
  assert.equal(formatWeekDuration(2700, de, 'de-DE'), '45 Min.');
});

test('formatDaysAgo keeps the English default and speaks German with the German translator', () => {
  const now = new Date(2026, 9, 11, 20, 0);
  const at = (day: number, month = 9) => new Date(2026, month, day, 9, 0).toISOString();
  assert.equal(formatDaysAgo(at(11), now), 'today');
  assert.equal(formatDaysAgo(at(11), now, de), 'heute');
  assert.equal(formatDaysAgo(at(10), now, de), 'gestern');
  assert.equal(formatDaysAgo(at(8), now, de), 'vor 3 Tagen');
  assert.equal(formatDaysAgo(at(2), now, de), 'vor 1 Woche');
  assert.equal(formatDaysAgo(at(20, 8), now, de), 'vor 3 Wochen');
});

test('gym validators throw a validation error in the translator language', () => {
  assert.throws(() => validateGymName('  '), /gym name cannot be empty/);
  assert.throws(
    () => validateGymName('  ', de),
    (error: unknown) =>
      error instanceof GymValidationError &&
      error.message === 'Der Studioname darf nicht leer sein.',
  );
  assert.throws(
    () => validateGymColor('#000000', de),
    (error: unknown) =>
      error instanceof GymValidationError &&
      error.message === 'Die Studiofarbe muss aus der Palette stammen.',
  );
  const scope = { exerciseId: 'e1', scopeType: 'linked_group' as const, linkedGymIds: ['a'] };
  assert.throws(() => validateExerciseGymScope(scope, new Set(['a'])), /at least two gyms/);
  assert.throws(
    () => validateExerciseGymScope(scope, new Set(['a']), de),
    (error: unknown) =>
      error instanceof GymValidationError &&
      error.message === 'Eine verknüpfte Gruppe braucht mindestens zwei Studios.',
  );
});

test('gymFailureText shows a validation message as is and a storage failure under its headline', () => {
  assert.equal(gymFailureText(new GymValidationError('Zu kurz'), 'Kopf'), 'Zu kurz');
  assert.equal(gymFailureText(new Error('disk full'), 'Kopf'), 'Kopf\ndisk full');
  assert.equal(gymFailureText('weird', 'Kopf'), 'Kopf\nweird');
  assert.equal(englishTranslate('routines.gymError.nameEmpty'), 'gym name cannot be empty');
});

test('WeekSummaryCard reads German with narrow day letters and plural labels', async () => {
  const { WeekSummaryCard } = await import('../../src/screens/workout/WeekSummaryCard');
  const week = buildWeekSnapshot([], new Date(2026, 11, 9, 12, 0), 'monday', 'de-DE');
  const renderer = renderDe(
    React.createElement(WeekSummaryCard, {
      week: { ...week, workouts: 1, volumeKg: 0, durationSeconds: 5400, streakWeeks: 3 },
      unit: 'kg',
    }),
  );
  const all = texts(renderer);
  assert.ok(all.includes('Diese Woche'));
  assert.ok(all.includes('3 Wochen in Folge'));
  assert.ok(all.includes('Training'));
  assert.ok(all.includes('Volumen'));
  assert.ok(all.includes('Dauer'));
  assert.ok(all.includes('1,5 Std.'));
  assert.equal(all.filter(text => text === 'D').length, 2, 'Tuesday and Thursday read D');
});

test('RoutineCard options label is German', async () => {
  const { RoutineCard } = await import('../../src/screens/workout/RoutineCard');
  const renderer = renderDe(
    React.createElement(RoutineCard, {
      routine: routine('r1', 'Push', 3),
      showFolderTag: false,
      onOpenMenu: () => {},
      onStart: () => {},
    }),
  );
  assert.ok(labels(renderer).includes('Optionen für Push'));
  assert.ok(labels(renderer).includes('Push starten'));
  assert.ok(texts(renderer).includes('3 Übungen · 9 Sätze'));
});

test('ProgramCard reads German, including the days-ago line and the deload meta', async () => {
  const { ProgramCard } = await import('../../src/components/ProgramCard');
  const a = routine('a', 'Push', 2);
  const b = routine('b', 'Pull', 1);
  const state: ProgramState = {
    program: { folderName: 'PPL', routineIds: ['a', 'b'], startedAt: '2026-01-01T00:00:00.000Z' },
    rotation: [a, b],
    next: b,
    nextIndex: 1,
    cycle: 2,
    doneInCycle: 1,
    doneThisCycleIds: ['a'],
    isDeload: true,
    lastRoutine: a,
    lastWorkout: {
      startTime: new Date(Date.now() - 3 * 86_400_000).toISOString(),
    } as ProgramState['lastWorkout'],
    isOverridden: false,
  };
  const renderer = renderDe(
    React.createElement(ProgramCard, { state, onStart: () => {}, onMenu: () => {} }),
  );
  const all = texts(renderer);
  assert.ok(all.includes('PPL, Zyklus 2'));
  assert.ok(all.includes('Deload-Woche'));
  assert.ok(all.includes('Als Nächstes'));
  assert.ok(all.includes('1 Übung · 3 Sätze · leichtere Ziele'));
  assert.ok(all.includes('Zuletzt: Push, vor 3 Tagen'));
  const all11y = labels(renderer);
  assert.ok(all11y.includes('Training 2 von 2 in diesem Zyklus'));
  assert.ok(all11y.includes('Optionen für Rotation PPL'));
  assert.ok(all11y.includes('Pull starten'));
});

test('ProgramEditorModal reads German with German ordinals', async () => {
  const { ProgramEditorModal } = await import('../../src/components/ProgramEditorModal');
  const routines = [
    { ...routine('a', 'Push', 1), folderName: 'PPL' },
    { ...routine('b', 'Pull', 2), folderName: 'PPL' },
  ];
  const renderer = renderDe(
    React.createElement(ProgramEditorModal, {
      visible: true,
      folderName: 'PPL',
      routines,
      program: {
        folderName: 'PPL',
        routineIds: ['a', 'b'],
        startedAt: '2026-01-01T00:00:00.000Z',
        deloadEvery: 3,
      },
      onSave: async () => {},
      onStop: async () => {},
      onClose: () => {},
    }),
  );
  const all = texts(renderer);
  assert.ok(all.includes('Rotation bearbeiten'));
  assert.ok(all.includes('Reihenfolge'));
  assert.ok(all.includes('1 Übung'));
  assert.ok(all.includes('2 Übungen'));
  assert.ok(
    all.includes(
      'Bei jedem 3. Durchlauf der Rotation sinken die nächsten Ziele auf etwa 90 %, damit du dich erholst.',
    ),
  );
  assert.ok(all.includes('Rotation beenden'));
  assert.ok(labels(renderer).includes('Deload bei jedem 4. Durchlauf'));
});

test('FolderManageModal and the gym modals read German', async () => {
  const { FolderManageModal } = await import('../../src/components/FolderManageModal');
  const folders = renderDe(
    React.createElement(FolderManageModal, {
      visible: true,
      folders: ['PPL'],
      onClose: () => {},
      onFoldersChanged: () => {},
    }),
  );
  assert.ok(texts(folders).includes('Ordner verwalten'));
  assert.ok(labels(folders).includes('Ordner PPL umbenennen'));
  assert.ok(labels(folders).includes('Ordner PPL löschen'));

  const { GymPickerModal } = await import('../../src/components/GymPickerModal');
  const gyms: Gym[] = [
    { id: 'g1', name: 'Home', color: '#3B82F6', isDefault: true } as Gym,
    { id: 'g2', name: 'Studio', color: '#10B981', isDefault: false } as Gym,
  ];
  const picker = renderDe(
    React.createElement(GymPickerModal, {
      visible: true,
      gyms,
      onSelect: () => {},
      onClose: () => {},
    }),
  );
  assert.ok(texts(picker).includes('Studio auswählen'));
  assert.ok(texts(picker).includes('Standardstudio'));
  assert.ok(labels(picker).includes('Home, Standardstudio'));
  const custom = renderDe(
    React.createElement(GymPickerModal, {
      visible: true,
      gyms: [],
      title: 'Eigener Titel',
      onSelect: () => {},
      onClose: () => {},
    }),
  );
  assert.ok(texts(custom).includes('Eigener Titel'));

  const { GymProfilesModal } = await import('../../src/components/GymProfilesModal');
  const profiles = await renderDeAsync(
    React.createElement(GymProfilesModal, { visible: true, onClose: () => {} }),
  );
  assert.ok(texts(profiles).includes('Studios verwalten'));
  assert.ok(texts(profiles).includes('Studio hinzufügen'));
  assert.ok(texts(profiles).includes('Deine Studios'));
  assert.ok(labels(profiles).includes('Studioverwaltung schließen'));
});

test('RoutineEditorModal reads German, with translated muscle and equipment names', async () => {
  const { RoutineEditorModal } = await import('../../src/components/RoutineEditorModal');
  const existing = routine('r1', 'Push', 2);
  const renderer = renderDe(
    React.createElement(RoutineEditorModal, {
      visible: true,
      routineToEdit: existing,
      existingFolders: ['Eigener Ordner'],
      onClose: () => {},
      onSaved: () => {},
    }),
  );
  const all = texts(renderer);
  assert.ok(all.includes('Routine bearbeiten'));
  assert.ok(all.includes('ROUTINENAME *'));
  assert.ok(all.includes('2 Übungen'));
  assert.ok(all.includes('6 Sätze gesamt'));
  assert.ok(all.includes('Übungen (2)'));
  assert.ok(all.includes('Oberkörper / Unterkörper'), 'preset folders are translated');
  assert.ok(all.includes('Eigener Ordner'), 'stored folders stay as they are');
  assert.ok(all.includes('Pause 1:30'));
  assert.ok(all.includes('Supersatz'));
  const meta = all.find(text => text.includes(' · ') && /Brust|Chest/.test(text));
  assert.equal(meta, 'Brust · Langhantel');
  const a11y = labels(renderer);
  assert.ok(a11y.includes('Routine-Editor schließen'));
  assert.ok(a11y.includes('Bench 0 austauschen'));
  assert.ok(a11y.includes('Optionen für Bench 0'));
});

test('the English translator keeps the previous routine editor wording', () => {
  assert.equal(
    englishTranslate('routines.editor.invalidTargetMessage', { exercise: 'Row', error: 'Bad' }),
    '"Row": Bad. Example valid formats: 10, 8-12, 12, 10, 8, or AMRAP',
  );
  assert.equal(englishTranslate('workout.week.streak', { count: 4 }), '4 week streak');
});

test('the discard confirmation reads German', () => {
  assert.equal(de('logger.discardConfirm.title'), 'Training verwerfen?');
  assert.equal(de('logger.discardConfirm.confirm'), 'Verwerfen');
});
