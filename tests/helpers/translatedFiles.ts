import fs from 'node:fs';
import path from 'node:path';
import { scanSource } from './i18nGuard';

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
  // The catalog files are the translations themselves.
  'src/i18n/messages/**',
  'src/i18n/catalog.ts',
];

/**
 * Flip to `true` once every screen is translated: the "files still to
 * translate" test then fails while any in-scope file under `src/` has a violation.
 */
export const ENFORCE_ALL_FILES_TRANSLATED = false;

function isExcluded(file: string): boolean {
  return UNTRANSLATED_EXCLUSIONS.some(entry =>
    entry.endsWith('/**') ? file.startsWith(entry.slice(0, -2)) : file === entry,
  );
}

function listSources(dir: string, out: string[]): void {
  for (const entry of fs.readdirSync(path.join(REPO_ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) listSources(rel, out);
    else if (/\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(rel);
  }
}

/**
 * Every `.ts` / `.tsx` file under `src/` that is neither translated nor
 * excluded and still has at least one guard violation, with its violation
 * count, most violations first. Pure-logic files with no human text never appear.
 */
export function untranslatedFiles(): Array<{ file: string; count: number }> {
  const all: string[] = [];
  listSources('src', all);
  return all
    .filter(file => !TRANSLATED_FILES.includes(file) && !isExcluded(file))
    .map(file => ({
      file,
      count: scanSource(file, fs.readFileSync(path.join(REPO_ROOT, file), 'utf8')).length,
    }))
    .filter(entry => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.file.localeCompare(b.file));
}
