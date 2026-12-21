import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { sheetChrome } from '../../src/components/sheetChrome';
import { resolveGlassMaterial } from '../../src/components/glass/materials';
import { colors, radii } from '../../src/theme';

const ROOT = join(__dirname, '..', '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

/** Modals and menus that float over a scrim (full-screen pages are left out). */
const SCRIMMED = [
  'src/components/BodyWeightModal.tsx',
  'src/components/CsvImportModal.tsx',
  'src/components/CustomExerciseModal.tsx',
  'src/components/DraftRecoveryModal.tsx',
  'src/components/ExerciseReorderModal.tsx',
  'src/components/ExerciseScopeModal.tsx',
  'src/components/FolderManageModal.tsx',
  'src/components/GymPickerModal.tsx',
  'src/components/GymProfilesModal.tsx',
  'src/components/PlateCalculatorModal.tsx',
  'src/components/ProgramEditorModal.tsx',
  'src/components/RestTimeWheelModal.tsx',
  'src/components/RoutineEditorModal.tsx',
  'src/components/SettingsModal.tsx',
  'src/components/SupersetModal.tsx',
  'src/components/PinnedNoteModal.tsx',
  'src/components/TrackingTypeModal.tsx',
  'src/components/WarmupModal.tsx',
  'src/components/WorkoutDurationModal.tsx',
  'src/components/WorkoutEditModal.tsx',
  'src/components/WorkoutStartModal.tsx',
  'src/components/WorkoutSummaryModal.tsx',
  'src/context/DialogContext.tsx',
  // Styles of the logger's workout, exercise and set menus.
  'src/screens/activeWorkoutStyles.ts',
];

const MODALS = [
  ...SCRIMMED.filter(path => !path.endsWith('Styles.ts')),
  'src/components/ExerciseDetailModal.tsx',
  'src/components/ExercisePickerModal.tsx',
  'src/screens/activeWorkout/ExerciseOptionsMenu.tsx',
  'src/screens/activeWorkout/WorkoutOptionsMenu.tsx',
  'src/screens/activeWorkout/SetOptionsModal.tsx',
];

test('sheets and dialogs are opaque regular glass over the shared scrim', () => {
  // Opaque body: rows behind a menu must not ghost through its own rows.
  const glass = resolveGlassMaterial('regular', { reduceTransparency: true, backdrop: false });

  assert.equal(sheetChrome.scrim.backgroundColor, colors.overlay);
  for (const surface of [sheetChrome.sheet, sheetChrome.dialog]) {
    assert.equal(surface.backgroundColor, glass.backgroundColor);
    assert.equal(surface.borderColor, glass.borderColor);
    assert.equal(surface.boxShadow, glass.boxShadow);
  }
  assert.equal(sheetChrome.sheet.borderTopLeftRadius, radii.xxl);
  assert.equal(sheetChrome.sheet.borderTopRightRadius, radii.xxl);
  assert.equal(sheetChrome.sheet.borderBottomWidth, 0);
  assert.equal(sheetChrome.dialog.borderRadius, radii.xxl);
});

test('every scrimmed modal and menu builds its chrome from sheetChrome', () => {
  const missing = SCRIMMED.filter(path => !/\.\.\.sheetChrome\.scrim\b/.test(read(path)));
  assert.deepEqual(missing, []);
  const bare = SCRIMMED.filter(path => !/\.\.\.sheetChrome\.(sheet|dialog)\b/.test(read(path)));
  assert.deepEqual(bare, []);
});

test('modal colours come from tokens, not literals', () => {
  const LITERAL = /'#[0-9A-Fa-f]{3,8}'|"#[0-9A-Fa-f]{3,8}"|rgba?\(/;
  const found = MODALS.flatMap(path =>
    read(path)
      .split('\n')
      .map((line, index) => ({ line, index }))
      .filter(({ line }) => LITERAL.test(line) && !line.trim().startsWith('//'))
      .map(({ line, index }) => `${path}:${index + 1} ${line.trim()}`),
  );
  assert.deepEqual(found, []);
});
