import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

/**
 * ARCH-08: module selection is done by Metro platform extensions, not runtime
 * detection. Node cannot emulate Metro resolution, so these tests pin the two
 * properties that keep the matrix coherent: every variant exposes the same entry
 * points, and base files contain no runtime selection.
 */

const SRC = join(__dirname, '..', '..', 'src');

test('platform variants expose the same entry points (ARCH-08)', async () => {
  const pickBackup = await import('../../src/utils/pickBackup');
  const pickBackupWeb = await import('../../src/utils/pickBackup.web');
  for (const variant of [pickBackup, pickBackupWeb]) {
    assert.equal(typeof variant.pickBackupJson, 'function');
  }
  // pickBackup.native loads expo-document-picker at module scope, which Node cannot import.
  assert.match(
    readFileSync(join(SRC, 'utils/pickBackup.native.ts'), 'utf8'),
    /export async function pickBackupJson/,
  );

  const pickCsv = await import('../../src/utils/importer/pickCsv');
  const pickCsvWeb = await import('../../src/utils/importer/pickCsv.web');
  for (const variant of [pickCsv, pickCsvWeb]) {
    assert.equal(typeof variant.pickCsvFile, 'function');
  }
  // pickCsv.native loads expo-document-picker at module scope, which Node cannot import.
  assert.match(
    readFileSync(join(SRC, 'utils/importer/pickCsv.native.ts'), 'utf8'),
    /export async function pickCsvFile/,
  );

  const saveText = await import('../../src/utils/saveTextFile');
  const saveTextWeb = await import('../../src/utils/saveTextFile.web');
  for (const variant of [saveText, saveTextWeb]) {
    assert.equal(typeof variant.saveTextFile, 'function');
  }
  // saveTextFile.native loads its modules lazily, but is asserted from source like the other native variants.
  assert.match(
    readFileSync(join(SRC, 'utils/saveTextFile.native.ts'), 'utf8'),
    /export async function saveTextFile/,
  );

  const share = await import('../../src/utils/shareText');
  const shareWeb = await import('../../src/utils/shareText.web');
  for (const variant of [share, shareWeb]) {
    assert.equal(typeof variant.shareText, 'function');
  }
  // shareText.native loads react-native's Share, which Node cannot import.
  assert.match(
    readFileSync(join(SRC, 'utils/shareText.native.ts'), 'utf8'),
    /export async function shareText/,
  );

  const health = await import('../../src/health');
  const healthWeb = await import('../../src/health/index.web');
  for (const variant of [health, healthWeb]) {
    for (const name of [
      'getPlatformHealthProvider',
      'syncCompletedWorkout',
      'retryPendingHealthSyncs',
      'enqueueCompletedWorkoutSync',
    ] as const) {
      assert.equal(typeof variant[name], 'function', `health variant is missing ${name}`);
    }
  }

  const rest = await import('../../src/utils/restNotifications');
  const restWeb = await import('../../src/utils/restNotifications.web');
  for (const variant of [rest, restWeb]) {
    for (const name of [
      'initRestNotifications',
      'scheduleRestNotification',
      'cancelRestNotification',
    ] as const) {
      assert.equal(typeof variant[name], 'function', `rest variant is missing ${name}`);
    }
  }

  const reminders = await import('../../src/utils/workoutReminders');
  const remindersWeb = await import('../../src/utils/workoutReminders.web');
  for (const variant of [reminders, remindersWeb]) {
    for (const name of ['workoutRemindersSupported', 'syncWorkoutReminders'] as const) {
      assert.equal(typeof variant[name], 'function', `reminders variant is missing ${name}`);
    }
  }

  // Glass surfaces: the base file is the optical material (Android and Node); the iOS and web
  // variants import native or DOM-only code, so their entry points are asserted from source.
  for (const relativePath of [
    'components/glass/GlassSurface.tsx',
    'components/glass/GlassSurface.ios.tsx',
    'components/glass/GlassSurface.web.tsx',
    'components/glass/GlassGroup.tsx',
    'components/glass/GlassGroup.ios.tsx',
  ]) {
    const source = readFileSync(join(SRC, relativePath), 'utf8');
    const name = relativePath.includes('GlassGroup') ? 'GlassGroup' : 'GlassSurface';
    assert.match(
      source,
      new RegExp(`export function ${name}\\b`),
      `${relativePath} must export ${name}`,
    );
  }

  // The Android and iOS variants load native modules (rest-alarm / expo-notifications)
  // that Node cannot import, so assert their exported entry points from source.
  for (const relativePath of [
    'utils/restNotifications.android.ts',
    'utils/restNotifications.ios.ts',
    'utils/workoutReminders.ios.ts',
    'utils/workoutReminders.android.ts',
  ]) {
    const source = readFileSync(join(SRC, relativePath), 'utf8');
    const names = relativePath.includes('workoutReminders')
      ? ['workoutRemindersSupported', 'syncWorkoutReminders']
      : ['initRestNotifications', 'scheduleRestNotification', 'cancelRestNotification'];
    for (const name of names) {
      assert.ok(source.includes(name), `${relativePath} must expose ${name}`);
    }
  }
});

test('base dispatch modules contain no runtime platform selection (ARCH-08)', () => {
  const bases = [
    'database/db.ts',
    'health/index.ts',
    'utils/pickBackup.ts',
    'utils/saveBackup.ts',
    'utils/saveTextFile.ts',
    'utils/shareText.ts',
    'utils/importer/pickCsv.ts',
    'utils/restNotifications.ts',
    'utils/workoutReminders.ts',
    'components/glass/GlassSurface.tsx',
    'components/glass/GlassGroup.tsx',
  ];

  for (const relativePath of bases) {
    const source = readFileSync(join(SRC, relativePath), 'utf8');
    assert.ok(
      !/typeof document/.test(source),
      `${relativePath} must not detect the DOM at runtime; use a *.web.ts module`,
    );
    assert.ok(
      !/await import\(['"]\.\/[^'"]+\.web['"]\)/.test(source),
      `${relativePath} must not dynamically select the web variant; Metro resolves it`,
    );
  }

  // restNotifications keeps an Expo Go runtime probe by design (behavior, not
  // module selection); the pure dispatch bases must not branch on Platform.OS.
  for (const relativePath of bases.filter(path => path !== 'utils/restNotifications.ts')) {
    const source = readFileSync(join(SRC, relativePath), 'utf8');
    assert.ok(
      !/Platform\.OS/.test(source),
      `${relativePath} must not branch on Platform.OS to choose an implementation`,
    );
  }
});

test('re-exporting base files stay Node-safe (no react-native import)', () => {
  for (const relativePath of ['utils/saveTextFile.ts', 'utils/shareText.ts']) {
    const source = readFileSync(join(SRC, relativePath), 'utf8');
    assert.ok(
      !/from ['"]react-native['"]/.test(source),
      `${relativePath} must not import react-native; put native code in a .native.ts variant`,
    );
  }
});
