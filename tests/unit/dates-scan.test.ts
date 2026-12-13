import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(__dirname, '../../src');
const ALLOWED = path.join(SRC, 'utils', 'dates.ts');
// Locale-dependent formatting belongs in src/utils/dates.ts. `toLocaleLowerCase('en-US')` (slugs)
// is not matched; number formatting goes through `formatNumber`, so `toLocaleString(` is banned.
const FORBIDDEN = /toLocale(?:Date|Time)?String\(/;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

describe('date formatting scan', () => {
  it('keeps locale-dependent date and number formatting inside src/utils/dates.ts', () => {
    const violations: string[] = [];
    for (const file of sourceFiles(SRC)) {
      if (file === ALLOWED) continue;
      fs.readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          if (FORBIDDEN.test(line)) {
            violations.push(`${path.relative(SRC, file)}:${index + 1}: ${line.trim()}`);
          }
        });
    }
    assert.deepEqual(violations, []);
  });
});
