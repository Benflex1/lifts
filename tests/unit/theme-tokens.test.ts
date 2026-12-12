import assert from 'node:assert/strict';
import test from 'node:test';
import { colors, fonts, type } from '../../src/theme';
import { springConfig, springs } from '../../src/theme/motion';
import { fontGate } from '../../src/theme/fontGate';

/** WCAG 2.x relative luminance of a 6-digit hex colour. */
function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('springConfig converts angular frequency and damping ratio to Animated.spring physics', () => {
  assert.deepEqual(springConfig(16, 0.6), { stiffness: 256, damping: 19.2, mass: 1 });
  assert.deepEqual(springConfig(40, 1), { stiffness: 1600, damping: 80, mass: 1 });
});

test('motion presets carry the reference spring constants', () => {
  assert.deepEqual(springs.press, springConfig(16, 0.6));
  assert.deepEqual(springs.travel, springConfig(14, 0.75));
  assert.deepEqual(springs.drag, springConfig(40, 1));
  assert.deepEqual(springs.pop, springConfig(20, 0.45));
  assert.deepEqual(springs.sheet, springConfig(15, 0.9));
});

test('colour tokens stay 6-digit hex so callers can append an alpha suffix', () => {
  for (const [name, value] of Object.entries(colors)) {
    if (name === 'overlay') continue;
    assert.match(value, /^#[0-9A-F]{6}$/i, `${name} is ${value}`);
  }
});

test('the canvas is true black and text tokens keep workout-floor contrast', () => {
  assert.equal(colors.bg.toUpperCase(), '#000000');
  assert.ok(contrast(colors.text, colors.bg) >= 15, 'primary text');
  assert.ok(contrast(colors.textSecondary, colors.bg) >= 7, 'secondary text');
  assert.ok(contrast(colors.textMuted, colors.bg) >= 4.5, 'muted text');
  assert.ok(contrast(colors.textMuted, colors.surface) >= 4.5, 'muted text on a card');
  assert.ok(contrast(colors.live, colors.bg) >= 7, 'live accent');
  assert.ok(contrast(colors.onPrimary, colors.primary) >= 15, 'text on the primary action');
});

test('numbers use the display face with tabular figures', () => {
  assert.equal(type.number.fontFamily, fonts.display.semibold);
  assert.deepEqual(type.number.fontVariant, ['tabular-nums']);
  assert.equal(type.largeTitle.fontFamily, fonts.display.bold);
});

test('fontGate reports loaded, failed and timed-out font loads without throwing', async () => {
  assert.equal(await fontGate(() => Promise.resolve(), 1000), 'loaded');
  assert.equal(await fontGate(() => Promise.reject(new Error('corrupt asset')), 1000), 'failed');
  assert.equal(await fontGate(() => new Promise(() => {}), 10), 'timeout');
  assert.equal(
    await fontGate(() => {
      throw new Error('sync failure');
    }, 1000),
    'failed',
  );
});

test('slate content surfaces are solid, with a hairline edge lit from above', async () => {
  const { slate } = await import('../../src/theme');
  assert.match(slate.backgroundColor, /^#[0-9A-F]{6}$/i, 'opaque, never glass');
  assert.ok(slate.borderWidth > 0);
  assert.match(slate.boxShadow, /^inset 0 1px 0 0 /);
});
