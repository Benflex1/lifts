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
  'src/screens/HistoryScreen.tsx',
  'src/screens/history/HistoryCard.tsx',
  'src/screens/history/historyLogic.ts',
  'src/screens/history/useHistoryController.ts',
  'src/screens/history/calendarLogic.ts',
  'src/screens/history/pendingDelete.ts',
  'src/components/WorkoutEditModal.tsx',
  'src/components/WorkoutStartModal.tsx',
  'src/workout/workout-edit.ts',
];

export interface Exclusion {
  /** A file, or a directory prefix ending in `/` or `/**`. */
  path: string;
  reason: string;
}

/** Files and directories the guard skips, each with the reason it needs no translation. */
export const UNTRANSLATED_EXCLUSION_LIST: Exclusion[] = [
  { path: 'src/components/glass/**', reason: 'glass kit: surfaces and chrome, no text' },
  { path: 'src/components/glyphs.tsx', reason: 'drawn icons, no text' },
  { path: 'src/components/SetBead.tsx', reason: 'drawn set marker, no text' },
  { path: 'src/components/LiveDot.tsx', reason: 'animated dot, no text' },
  { path: 'src/components/RestRing.tsx', reason: 'drawn progress ring, no text' },
  { path: 'src/components/ScrollEdgeFade.tsx', reason: 'gradient overlay, no text' },
  { path: 'src/components/ConfettiCelebration.tsx', reason: 'particle animation, no text' },
  { path: 'src/i18n/messages/**', reason: 'the message files are the translations' },
  { path: 'src/i18n/catalog.ts', reason: 'merges the message files' },
  {
    path: 'src/database/',
    reason: 'storage layer and SQL; user-facing failure text is produced by the UI layer',
  },
];

/** Plain list of the excluded paths. */
export const UNTRANSLATED_EXCLUSIONS: string[] = UNTRANSLATED_EXCLUSION_LIST.map(e => e.path);

/**
 * Flip to `true` once every screen is translated: the "files still to
 * translate" test then fails while any in-scope file under `src/` has a violation.
 */
export const ENFORCE_ALL_FILES_TRANSLATED = false;

export function isExcluded(file: string): boolean {
  return UNTRANSLATED_EXCLUSIONS.some(entry =>
    entry.endsWith('/**')
      ? file.startsWith(entry.slice(0, -2))
      : entry.endsWith('/')
        ? file.startsWith(entry)
        : file === entry,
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
