import fs from 'node:fs';
import path from 'node:path';

export const REPO_ROOT = path.resolve(__dirname, '..', '..');

/**
 * Repo-relative files whose text all goes through the catalog. The coverage
 * test scans each one for literal user-visible text.
 */
export const TRANSLATED_FILES: string[] = [
  'App.tsx',
  'src/screens/WorkoutScreen.tsx',
  'src/screens/activeWorkout/WorkoutHeader.tsx',
  'src/screens/activeWorkout/WorkoutOptionsMenu.tsx',
  'src/components/RestTimerOverlay.tsx',
  'src/components/ExerciseUnitSheet.tsx',
  'src/components/GoalModal.tsx',
  'src/components/PinnedNoteModal.tsx',
  'src/screens/analytics/StrengthStandardsCard.tsx',
  'src/screens/history/HistoryCalendar.tsx',
];

/**
 * Files that never show text (the glass kit, glyphs, drawing-only components).
 * An entry ending in `/**` covers everything under that directory.
 */
export const UNTRANSLATED_EXCLUSIONS: string[] = [
  'src/components/glass/**',
  'src/components/glyphs.tsx',
  'src/components/SetBead.tsx',
  'src/components/LiveDot.tsx',
  'src/components/RestRing.tsx',
  'src/components/ScrollEdgeFade.tsx',
  'src/components/ConfettiCelebration.tsx',
];

/**
 * Flip to `true` once every screen is translated: the "files still to
 * translate" test then fails while any `.tsx` file under `src/` is in neither list.
 */
export const ENFORCE_ALL_FILES_TRANSLATED = false;

function isExcluded(file: string): boolean {
  return UNTRANSLATED_EXCLUSIONS.some(entry =>
    entry.endsWith('/**') ? file.startsWith(entry.slice(0, -2)) : file === entry,
  );
}

function listTsx(dir: string, out: string[]): void {
  for (const entry of fs.readdirSync(path.join(REPO_ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) listTsx(rel, out);
    else if (entry.name.endsWith('.tsx')) out.push(rel);
  }
}

/** Every `.tsx` file under `src/` that is neither translated nor excluded, sorted. */
export function untranslatedFiles(): string[] {
  const all: string[] = [];
  listTsx('src', all);
  return all.filter(file => !TRANSLATED_FILES.includes(file) && !isExcluded(file)).sort();
}
