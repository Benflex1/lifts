import assert from 'node:assert/strict';
import test from 'node:test';
import { GLASS_MATERIALS, resolveGlassMaterial } from '../../src/components/glass/materials';
import { buildDisplacementField } from '../../src/components/glass/refraction';

function pixel(field: { data: Uint8ClampedArray }, width: number, x: number, y: number) {
  const index = (y * width + x) * 4;
  return { r: field.data[index], g: field.data[index + 1] };
}

test('every material turns opaque when the user reduces transparency', () => {
  for (const material of GLASS_MATERIALS) {
    for (const backdrop of [true, false]) {
      const resolved = resolveGlassMaterial(material, { reduceTransparency: true, backdrop });
      assert.match(resolved.backgroundColor, /^#[0-9A-F]{6}FF$/i, `${material} (${backdrop})`);
    }
  }
});

test('regular glass stays translucent, and denser where nothing blurs the backdrop', () => {
  const alpha = (hex: string) => parseInt(hex.slice(7, 9), 16);
  const withBackdrop = resolveGlassMaterial('regular', {
    reduceTransparency: false,
    backdrop: true,
  });
  const without = resolveGlassMaterial('regular', { reduceTransparency: false, backdrop: false });
  assert.ok(alpha(withBackdrop.backgroundColor) < 255);
  assert.ok(alpha(without.backgroundColor) < 255);
  assert.ok(alpha(without.backgroundColor) > alpha(withBackdrop.backgroundColor));
});

test('materials carry a rim light lit from the upper left with a lower-right echo', () => {
  for (const material of GLASS_MATERIALS) {
    const { boxShadow } = resolveGlassMaterial(material, {
      reduceTransparency: false,
      backdrop: true,
    });
    assert.match(boxShadow, /inset 1px 1px 0/, `${material} rim`);
    assert.match(boxShadow, /inset -1px -1px 0/, `${material} echo`);
  }
});

test('a zero-sized surface builds an empty field with a finite scale', () => {
  const field = buildDisplacementField(0, 0, 0, 16, 8);
  assert.equal(field.data.length, 0);
  assert.ok(Number.isFinite(field.scale));
});

test('the centre of the glass reads the backdrop unbent', () => {
  const field = buildDisplacementField(200, 100, 20, 16, 10);
  assert.deepEqual(pixel(field, 200, 100, 50), { r: 128, g: 128 });
});

test('the rim reads the backdrop from further inside, along the inward normal', () => {
  const field = buildDisplacementField(200, 100, 20, 16, 10);
  const left = pixel(field, 200, 0, 50);
  const right = pixel(field, 200, 199, 50);
  const top = pixel(field, 200, 100, 0);
  assert.ok(left.r > 128, 'left edge pulls right');
  assert.equal(left.g, 128);
  assert.ok(right.r < 128, 'right edge pulls left');
  assert.ok(top.g > 128, 'top edge pulls down');
  assert.equal(top.r, 128);
});

test('the pull is strongest at the very edge and fades to nothing at the bezel', () => {
  const field = buildDisplacementField(200, 100, 20, 16, 10);
  const at = (x: number) => pixel(field, 200, x, 50).r - 128;
  assert.ok(at(0) > at(4) && at(4) > at(10), 'falls off going inwards');
  assert.equal(at(20), 0, 'no pull past the bezel');
});

test('a small surface clamps its bezel and never encodes NaN', () => {
  const field = buildDisplacementField(24, 24, 12, 40, 8);
  assert.equal(field.data.length, 24 * 24 * 4);
  for (let index = 0; index < field.data.length; index += 4) {
    assert.ok(field.data[index] > 0 && field.data[index + 1] > 0, `pixel ${index / 4}`);
  }
});
