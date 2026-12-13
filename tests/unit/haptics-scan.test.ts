import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';

/**
 * Touch haptics honour the Settings switch only when they run through
 * `bestEffortHaptic`. The rest-end alert is not touch feedback and keeps
 * calling expo-haptics directly so it works with the switch off.
 */

const SRC_ROOT = join(__dirname, '..', '..', 'src');
const REST_ALERT_FILE = 'context/workout/useRestTimerEngine.ts';
const HAPTIC_CALL = /\bHaptics\.(impactAsync|notificationAsync|selectionAsync)\(/g;
const WRAPPER = 'bestEffortHaptic(';

function walk(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (/\.tsx?$/.test(entry.name)) files.push(full);
  }
  return files;
}

/** Offsets of every `bestEffortHaptic(` call paired with the offset of its closing paren. */
function wrapperRanges(source: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  let index = source.indexOf(WRAPPER);
  while (index !== -1) {
    const open = index + WRAPPER.length - 1;
    let depth = 0;
    let close = source.length;
    for (let cursor = open; cursor < source.length; cursor += 1) {
      const char = source[cursor];
      if (char === '(') depth += 1;
      else if (char === ')') {
        depth -= 1;
        if (depth === 0) {
          close = cursor;
          break;
        }
      }
    }
    ranges.push([open, close]);
    index = source.indexOf(WRAPPER, index + 1);
  }
  return ranges;
}

test('every touch haptic call in src runs inside bestEffortHaptic', () => {
  const offenders: string[] = [];

  for (const file of walk(SRC_ROOT)) {
    const relativePath = relative(SRC_ROOT, file).split('\\').join('/');
    if (relativePath === REST_ALERT_FILE) continue;
    const source = readFileSync(file, 'utf8');
    const ranges = wrapperRanges(source);

    for (const match of source.matchAll(HAPTIC_CALL)) {
      const at = match.index ?? 0;
      if (!ranges.some(([open, close]) => at > open && at < close)) {
        const line = source.slice(0, at).split('\n').length;
        offenders.push(`${relativePath}:${line} ${match[0]} is not wrapped in bestEffortHaptic`);
      }
    }
  }

  assert.deepEqual(offenders, [], `unwrapped haptics:\n${offenders.join('\n')}`);
});
