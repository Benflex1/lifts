import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import {
  I18nProvider,
  englishTranslate,
  translate,
  translatePlural,
  type Translate,
  type TranslatePlural,
} from '../../src/i18n';
import { setDateLocale } from '../../src/utils/dates';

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
  Modal: 'Modal',
  ActivityIndicator: 'ActivityIndicator',
  Switch: 'Switch',
  AppState: { addEventListener: () => ({ remove: () => {} }) },
  Platform: { OS: 'web' },
  StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
});
mockModule('lucide-react-native', iconProxy);
mockModule('../../src/components/ui', {
  AppTouchable: 'TouchableOpacity',
  SegmentedControl: 'SegmentedControl',
});
mockModule('../../src/hooks/useModalAccessibility', { useModalAccessibility: () => null });
mockModule('../../src/components/OnboardingModal', { OnboardingModal: () => null });
mockModule('../../src/context/DialogContext', {
  useDialog: () => ({ notify: async () => {}, confirm: async () => false }),
});
const noop = async () => {};
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({
    unit: 'kg',
    setUnit: noop,
    gymTrackingEnabled: true,
    setGymTrackingEnabled: noop,
    healthSyncEnabled: false,
    setHealthSyncEnabled: noop,
    remoteImagesEnabled: false,
    setRemoteImagesEnabled: noop,
    trackingTypesEnabled: false,
    setTrackingTypesEnabled: noop,
    overloadEnabled: true,
    setOverloadEnabled: noop,
    bodyWeightEnabled: false,
    setBodyWeightEnabled: noop,
    defaultRestSeconds: 90,
    setDefaultRestSeconds: noop,
    hapticsEnabled: true,
    setHapticsEnabled: noop,
    oneRmFormula: 'average',
    setOneRmFormula: noop,
    localePreference: 'system',
    setLocalePreference: noop,
    weekStart: 'monday',
    setWeekStart: noop,
    restSoundEnabled: false,
    setRestSoundEnabled: noop,
  }),
});
mockModule('../../src/context/WorkoutContext', {
  useWorkout: () => ({ activeWorkout: null, refreshGyms: () => {} }),
});
mockModule('../../src/components/GymProfilesModal', { GymProfilesModal: 'GymProfilesModal' });
mockModule('../../src/components/RestTimeWheelModal', { RestTimeWheelModal: 'RestTimeWheelModal' });
mockModule('../../src/components/ExercisePickerModal', {
  ExercisePickerModal: 'ExercisePickerModal',
});
mockModule('../../src/utils/exactAlarms', {
  getExactAlarmStatus: () => 'unsupported',
  openExactAlarmSettings: () => {},
});
mockModule('../../src/utils/automaticBackup', {
  getAutomaticBackupState: async () => ({
    directoryUri: null,
    enabled: false,
    lastSuccessAt: null,
    lastError: null,
  }),
  chooseAutomaticBackupFolder: noop,
  runAutomaticBackup: noop,
  setAutomaticBackupEnabled: noop,
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { SettingsModal } = require('../../src/components/SettingsModal');
const { CsvImportModal } = require('../../src/components/CsvImportModal');

import { restoreSummaryText, type RestorePreview } from '../../src/utils/restore';
import { importCompleteText } from '../../src/utils/importer/summary';
import { detectTrackerFormat } from '../../src/utils/importer/detector';
import { parseWorkoutCsv } from '../../src/utils/importer/csv-parser';
import { parseBackup } from '../../src/utils/backup';
import { readNativeFileAsString } from '../../src/utils/readNativeFile';
import { authorizeHealthSync, updateHealthSyncSetting } from '../../src/health/settings';
import { failureText, UserMessageError } from '../../src/utils/invariant';
import { buildWorkoutsCsv, CSV_EXPORT_HEADER } from '../../src/utils/csvExport';
import type { CsvImportPreview } from '../../src/utils/importer/types';
import type { Workout } from '../../src/types';

const de: Translate = (key, params) => translate('de', key, params);
const dePlural: TranslatePlural = (key, count, params) => translatePlural('de', key, count, params);

function textOf(node: unknown): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (node && typeof node === 'object' && 'children' in node) {
    return textOf((node as { children: unknown }).children);
  }
  return '';
}

async function renderDe(element: React.ReactElement): Promise<TestRenderer.ReactTestRenderer> {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      React.createElement(I18nProvider, { initialLocale: 'de', deviceTags: [], children: element }),
    );
  });
  return renderer;
}

const texts = (renderer: TestRenderer.ReactTestRenderer): string[] =>
  renderer.root.findAllByType('Text' as never).map(inst => textOf(inst));

test('the Settings title reads Einstellungen in German and the rows are German', async () => {
  const renderer = await renderDe(
    React.createElement(SettingsModal, { visible: true, onClose: () => {} }),
  );
  const all = texts(renderer);
  assert.ok(all.includes('Einstellungen'));
  assert.ok(all.includes('Studio-Tracking'));
  assert.ok(all.includes('Gewichtseinheit'));
  assert.ok(all.includes('Fertig'));
  assert.ok(!all.includes('Settings'));
  const labels = renderer.root
    .findAll(node => typeof node.props?.accessibilityLabel === 'string')
    .map(node => node.props.accessibilityLabel as string);
  assert.ok(labels.includes('Einstellungen schließen'));
  assert.ok(labels.includes('Einheit auf Kilogramm stellen'));
});

const previewFixture: CsvImportPreview = {
  detectedFormat: 'generic',
  formatLabel: 'Allgemeine CSV',
  totalWorkouts: 3,
  totalSets: 1,
  newWorkoutsCount: 2,
  duplicateWorkoutsCount: 1,
  matchedExercisesCount: 1,
  newCustomExercisesCount: 1,
  exerciseAssignments: [
    {
      rawName: 'Mystery Lift',
      workoutCount: 2,
      setCount: 1,
      assignedExercise: {
        id: 'c1',
        name: 'Mystery Lift',
        category: 'strength',
        equipment: 'barbell',
        primaryMuscles: [],
      },
      isCustom: true,
      isAutoMatched: false,
      confidence: 'custom',
    },
  ],
  dateRange: { start: '2026-01-01', end: '2026-02-01' },
  sampleWorkouts: [
    { name: 'Push', date: '2026-01-01', exerciseCount: 1, setCount: 3, volumeKg: 100 },
  ],
  snapshotToMerge: {} as never,
  newGymNames: [],
  warnings: [],
};

test('the CSV import modal renders German text with plural-aware counts', async () => {
  const renderer = await renderDe(
    React.createElement(CsvImportModal, {
      visible: true,
      preview: previewFixture,
      fileName: 'x.csv',
      gyms: [{ id: 'g', name: 'Home', color: '#fff', isDefault: true, createdAt: '' }],
      selectedGymId: 'g',
      onSelectGymId: () => {},
      skipDuplicates: true,
      onToggleSkipDuplicates: () => {},
      onConfirmImport: async () => {},
      onClose: () => {},
      isImporting: false,
    }),
  );
  const all = texts(renderer);
  assert.ok(all.includes('Trainings importieren'));
  assert.ok(all.includes('Erkanntes Format: Allgemeine CSV'));
  assert.ok(all.includes('Zeitraum: 2026-01-01 → 2026-02-01'));
  assert.ok(all.includes('2 Tr. • 1 Satz'));
  assert.ok(all.includes('Wird als eigene Übung angelegt (Langhantel)'));
  assert.ok(all.includes('1 vorhandenes Training gefunden'));
  assert.ok(all.includes('2026-01-01 • 1 Übung • 3 Sätze'));
  assert.ok(all.includes('2 Trainings importieren'));
  assert.ok(all.some(text => text.startsWith('Home (Standard)')));
  assert.ok(all.includes('Abbrechen'));
});

const preview: RestorePreview = {
  gymsCount: 2,
  defaultGymUpdated: true,
  scopeOverridesCount: 1,
  workoutsCount: 5,
  routinesCount: 1,
  customExercisesCount: 3,
  draftsCount: 0,
  newSettingsCount: 4,
  skippedWorkoutsCount: 2,
  skippedRoutinesCount: 0,
};

test('the restore summary keeps the English wording and reads German with the German translator', () => {
  assert.equal(
    restoreSummaryText({ ...preview, scopeOverridesCount: 2, routinesCount: 2, draftsCount: 2 }),
    [
      'Backup Summary:',
      '• 2 gyms to import',
      '• Default gym name and color restored',
      '• 2 exercise scope overrides to import',
      '• 5 workouts to import (2 identical skipped)',
      '• 2 routines to import (0 identical skipped)',
      '• 3 custom exercises to import',
      '• 2 drafts to import',
      '• 4 new settings keys (existing settings preserved)',
      '',
      'Proceed with merging this backup?',
    ].join('\n'),
  );
  const german = restoreSummaryText(preview, de, dePlural);
  assert.match(german, /^Zusammenfassung des Backups:\n• 2 Studios zu importieren\n/);
  assert.match(german, /• 1 Routine zu importieren \(0 identische übersprungen\)/);
  assert.match(german, /• 0 Entwürfe zu importieren/);
  assert.match(german, /\n\nDieses Backup jetzt zusammenführen\?$/);
});

test('the import summary is one sentence per count combination', () => {
  assert.equal(
    importCompleteText(12, 340, 'Hevy'),
    'Successfully imported 12 workouts and 340 sets from Hevy.',
  );
  assert.equal(
    importCompleteText(1, 1, 'Hevy'),
    'Successfully imported 1 workout and 1 set from Hevy.',
  );
  assert.equal(
    importCompleteText(1, 5, 'Strong', de),
    '1 Training und 5 Sätze aus Strong importiert.',
  );
});

test('an unknown CSV format gets its label from the translator, a known app keeps its brand name', () => {
  const generic = detectTrackerFormat(['Movement', 'Reps', 'Weight']);
  assert.equal(generic.format, 'generic');
  assert.equal(generic.label, undefined);
  assert.equal(englishTranslate(generic.labelKey!), 'CSV Workout Log');
  assert.equal(de(generic.labelKey!), 'CSV-Trainingsprotokoll');
  assert.equal(detectTrackerFormat(['Exercise Title', 'Set Index']).label, 'Hevy');
  const parsedDe = parseWorkoutCsv('Movement,Reps,Weight,Date\nSquat,5,100,2026-01-01', [], {}, de);
  assert.equal(parsedDe.formatLabel, 'CSV-Trainingsprotokoll');
  assert.equal(
    parseWorkoutCsv('Movement,Reps,Weight,Date\nSquat,5,100,2026-01-01').formatLabel,
    'CSV Workout Log',
  );
});

test('CSV import errors and default workout names follow the translator', () => {
  assert.throws(() => parseWorkoutCsv('only a header'), /CSV file is empty or missing data rows/);
  assert.throws(
    () => parseWorkoutCsv('only a header', [], {}, de),
    /Die CSV-Datei ist leer oder enthält keine Datenzeilen/,
  );
  assert.throws(() => parseWorkoutCsv('a,b\n1,2', [], {}, de), /keine Spalte mit Übungsnamen/);
  const csv = 'Exercise Name,Reps,Weight,Date\nSquat,5,100,2026-01-01';
  assert.equal(parseWorkoutCsv(csv).sessions[0].name, 'Workout 2026-01-01');
  assert.equal(parseWorkoutCsv(csv, [], {}, de).sessions[0].name, 'Training 2026-01-01');
});

test('backup validation messages about gyms follow the translator passed down', () => {
  const backup = {
    version: 3,
    exportedAt: '2026-09-07T10:00:00.000Z',
    workouts: [],
    routines: [],
    exercises: [],
    drafts: [],
    settings: {},
    gyms: [
      {
        id: 'gym-default',
        name: '',
        color: '#3B82F6',
        isDefault: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    exerciseGymScopes: [],
  };
  const json = JSON.stringify(backup);
  assert.throws(() => parseBackup(json), /Gym name cannot be empty/i);
  assert.throws(
    () => parseBackup(json, de),
    error => {
      assert.ok(error instanceof UserMessageError);
      assert.equal(error.message, de('routines.gymError.nameEmpty'));
      return true;
    },
  );
  assert.throws(() => parseBackup(' '.repeat(60 * 1024 * 1024), de), /Größenlimit von 50 MiB/);
});

test('a file over the size limit is reported in the translator language', async () => {
  const options = {
    maxSizeBytes: 4,
    fileSystem: { readAsStringAsync: async () => 'too long' },
  };
  await assert.rejects(
    readNativeFileAsString('file:///a', options),
    /File exceeds the 0 MiB size limit/,
  );
  await assert.rejects(
    readNativeFileAsString('file:///a', { ...options, t: de }),
    /Die Datei überschreitet das Größenlimit von 0 MiB/,
  );
});

test('health sync errors and dialog text follow the translator', async () => {
  await assert.rejects(authorizeHealthSync(null), /Health sync is unavailable on this device\./);
  await assert.rejects(authorizeHealthSync(null, de), /nicht verfügbar/);
  const notices: Array<{ title: string; message: string }> = [];
  await assert.rejects(
    updateHealthSyncSetting(true, false, {
      loadProvider: async () => ({
        id: 'health-connect',
        isAvailable: async () => true,
        requestWriteAuthorization: async () => 'denied',
        writeStrengthWorkout: async () => undefined,
      }),
      persist: async () => {},
      setState: () => {},
      notify: options => {
        notices.push(options);
      },
      t: de,
    }),
  );
  assert.equal(notices[0].title, 'Fehler in den Einstellungen');
  assert.match(notices[0].message, /Berechtigung/);
});

test('failureText shows a user message as it is and a storage failure under a headline', () => {
  assert.equal(failureText(new UserMessageError('Sentence.'), 'Headline.'), 'Sentence.');
  assert.equal(failureText(new Error('disk full'), 'Headline.'), 'Headline.\ndisk full');
  assert.equal(failureText(new Error(''), 'Headline.'), 'Headline.');
});

test('the CSV export is independent of the app language', () => {
  const workout = {
    id: 'w1',
    name: 'Push',
    gymId: 'g',
    startTime: '2026-01-05T10:00:00.000Z',
    endTime: '2026-01-05T11:00:00.000Z',
    durationSeconds: 3600,
    totalVolumeKg: 1000,
    exercises: [
      {
        id: 'we1',
        exerciseId: 'bench',
        exercise: {
          id: 'bench',
          name: 'Bench',
          category: 'strength',
          equipment: 'barbell',
          primaryMuscles: [],
        },
        sets: [
          { id: 's1', setNumber: 1, type: 'warmup', weightKg: 60.5, reps: 5, isCompleted: true },
        ],
      },
    ],
  } as unknown as Workout;
  setDateLocale('en-US');
  const english = buildWorkoutsCsv([workout], 'kg');
  setDateLocale('de-DE');
  const german = buildWorkoutsCsv([workout], 'kg');
  setDateLocale('en-US');
  assert.equal(german, english);
  assert.ok(english.startsWith(`${CSV_EXPORT_HEADER}\r\n`));
  assert.ok(english.includes(',60.5,kg,5,,,,,,,warmup,'));
});

test('failureText keeps the detail of a thrown string or object', () => {
  assert.equal(failureText('disk full', 'Headline.'), 'Headline.\ndisk full');
  assert.equal(failureText({ code: 7 }, 'Headline.'), 'Headline.\n{"code":7}');
});
