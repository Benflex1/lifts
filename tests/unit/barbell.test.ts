import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  addCustomBar,
  barOptions,
  MAX_CUSTOM_BARS,
  parseCustomBars,
  removeCustomBar,
  resolveSelectedBar,
  STANDARD_BARS,
  validateCustomBarForm,
  CustomBar,
} from '../../src/workout/barbell';
import { isMergedOnRestore } from '../../src/utils/settings';

const bar = (id: string, weightKg = 25, name = 'Trap bar'): CustomBar => ({ id, name, weightKg });
const manyBars = (n: number) => Array.from({ length: n }, (_, i) => bar(`b${i}`));

describe('parseCustomBars', () => {
  it('returns [] for null, malformed JSON and non-arrays', () => {
    assert.deepEqual(parseCustomBars(null), []);
    assert.deepEqual(parseCustomBars('{nope'), []);
    assert.deepEqual(parseCustomBars('{"id":"a"}'), []);
    assert.deepEqual(parseCustomBars('[null, 3, "x"]'), []);
  });

  it('drops invalid weights and names', () => {
    const raw = JSON.stringify([
      bar('zero', 0),
      bar('big', 101),
      { id: 'nan', name: 'x', weightKg: null },
      bar('empty', 20, '   '),
      bar('long', 20, 'x'.repeat(25)),
      { id: 'str', name: 'x', weightKg: '20' },
      bar('ok', 100),
    ]);
    assert.deepEqual(
      parseCustomBars(raw).map(b => b.id),
      ['ok'],
    );
  });

  it('drops entries without or with duplicate ids and trims names', () => {
    const raw = JSON.stringify([
      { name: 'No id', weightKg: 10 },
      bar('', 10),
      bar('a', 10, '  EZ bar '),
      bar('a', 12, 'Dupe'),
    ]);
    assert.deepEqual(parseCustomBars(raw), [{ id: 'a', name: 'EZ bar', weightKg: 10 }]);
  });

  it('keeps at most 12', () => {
    assert.equal(parseCustomBars(JSON.stringify(manyBars(20))).length, MAX_CUSTOM_BARS);
  });
});

describe('addCustomBar and removeCustomBar', () => {
  it('adds a trimmed bar', () => {
    assert.deepEqual(addCustomBar([], bar('a', 10, ' EZ ')), [bar('a', 10, 'EZ')]);
  });
  it('returns the same array at the cap, for invalid bars and duplicate ids', () => {
    const full = manyBars(MAX_CUSTOM_BARS);
    assert.equal(addCustomBar(full, bar('new')), full);
    const one = [bar('a')];
    assert.equal(addCustomBar(one, bar('b', 0)), one);
    assert.equal(addCustomBar(one, bar('b', 20, '')), one);
    assert.equal(addCustomBar(one, bar('a', 11)), one);
  });
  it('removes by id', () => {
    assert.deepEqual(removeCustomBar([bar('a'), bar('b')], 'a'), [bar('b')]);
    const one = [bar('a')];
    assert.equal(removeCustomBar(one, 'zzz'), one);
  });
});

describe('barOptions', () => {
  it('lists the standard bars of the unit', () => {
    assert.deepEqual(
      barOptions('kg', []).map(o => o.weight),
      [20, 15, 10],
    );
    assert.deepEqual(STANDARD_BARS.lb, [45, 35, 15]);
  });
  it('appends custom bars converted to the unit', () => {
    const options = barOptions('lb', [bar('t', 25)]);
    const last = options[options.length - 1];
    assert.equal(last.label, 'Trap bar · 55.1');
    assert.equal(last.weight, 55.1);
    assert.equal(last.customId, 't');
    assert.equal(barOptions('kg', [bar('t', 25.04)])[3].weight, 25);
  });
});

describe('resolveSelectedBar', () => {
  const custom = [bar('t', 25)];
  it('keeps a custom bar selected by id after the unit changes', () => {
    const before = barOptions('kg', custom)[3];
    const after = resolveSelectedBar(barOptions('lb', custom), before);
    assert.equal(after.customId, 't');
    assert.equal(after.weight, 55.1);
  });
  it('falls back to the first standard bar when the custom bar was removed', () => {
    const before = barOptions('kg', custom)[3];
    assert.equal(resolveSelectedBar(barOptions('kg', []), before).weight, 20);
  });
  it('keeps a standard bar by weight and defaults to the first otherwise', () => {
    const options = barOptions('kg', custom);
    assert.equal(resolveSelectedBar(options, options[1]).weight, 15);
    assert.equal(resolveSelectedBar(options, null).weight, 20);
    assert.equal(resolveSelectedBar(barOptions('lb', custom), options[1]).weight, 45);
  });
});

describe('validateCustomBarForm', () => {
  it('converts a weight typed in the unit to kg, accepting a comma', () => {
    assert.deepEqual(validateCustomBarForm(' Trap ', '55,1', 'lb'), {
      ok: true,
      name: 'Trap',
      weightKg: 24.99,
    });
    assert.deepEqual(validateCustomBarForm('EZ', '10', 'kg'), {
      ok: true,
      name: 'EZ',
      weightKg: 10,
    });
  });
  it('rejects bad names and weights after conversion', () => {
    assert.deepEqual(validateCustomBarForm('  ', '10', 'kg'), { ok: false, error: 'name' });
    assert.deepEqual(validateCustomBarForm('x'.repeat(25), '10', 'kg'), {
      ok: false,
      error: 'name',
    });
    for (const text of ['', '0', 'abc']) {
      assert.deepEqual(validateCustomBarForm('a', text, 'kg'), { ok: false, error: 'weight' });
    }
    assert.deepEqual(validateCustomBarForm('a', '101', 'kg'), { ok: false, error: 'weight' });
    // 220 lb is 99.79 kg, valid; 221 lb is 100.24 kg, invalid.
    assert.equal(validateCustomBarForm('a', '220', 'lb').ok, true);
    assert.deepEqual(validateCustomBarForm('a', '221', 'lb'), { ok: false, error: 'weight' });
  });
});

describe('restore', () => {
  it('custom_bars is not specially merged', () => {
    assert.equal(isMergedOnRestore('custom_bars'), false);
  });
});
