import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Chalk (`colors.primary`) is near white, so anything drawn on it must use dark
 * ink. This scan pairs every chalk style with its text styles by the project's
 * naming convention (`fooBtn` → `fooBtnText` or `fooText`, `chipActive` → `chipTextActive`)
 * and checks the ink.
 */
const DARK_INK = new Set(['colors.onPrimary', 'colors.onAccent', 'colors.black', 'colors.bg']);
const BLOCK = /\n {2}([A-Za-z]+): \{\n([\s\S]*?)\n {2}\},/g;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(entry => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry) && !entry.includes('exercise-assets') ? [path] : [];
  });
}

test('text styles paired with chalk surfaces use dark ink', () => {
  const problems: string[] = [];
  for (const file of sourceFiles('src')) {
    const source = readFileSync(file, 'utf8');
    const blocks = new Map<string, string>();
    for (const match of source.matchAll(BLOCK)) blocks.set(match[1], match[2]);
    for (const [name, body] of blocks) {
      if (!/backgroundColor: colors\.primary,/.test(body)) continue;
      const state = /(Active|Selected|Checked)$/.exec(name)?.[1];
      const base = state ? name.slice(0, -state.length) : name;
      // `presetChipActive` pairs with `presetTextActive`, `primaryBtn` with `primaryText`.
      const stem = base.replace(/(Btn|Button|Chip|Pill)$/, '');
      const exact = [`${name}Text`, `${name}Label`];
      const inks = exact.some(key => blocks.has(key)) ? exact : [`${stem}Text`, `${stem}Label`];
      for (const [other, otherBody] of blocks) {
        const pairs = state
          ? other.startsWith(stem) && /Text|Label/.test(other) && other.includes(state)
          : inks.includes(other);
        if (!pairs) continue;
        const ink = /\bcolor: ([^,\n]+)/.exec(otherBody)?.[1];
        if (ink && !DARK_INK.has(ink)) problems.push(`${file}: ${name} → ${other} uses ${ink}`);
      }
    }
  }
  assert.deepEqual(problems, []);
});
