import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  addCustomBar,
  barOptions,
  CUSTOM_BARS_KEY,
  customBarWeightLimit,
  MAX_CUSTOM_BARS,
  mergeCustomBars,
  parseCustomBars,
  removeCustomBar,
  resolveSelectedBar,
  STANDARD_BARS,
  validateCustomBarForm,
  CustomBar,
} from '../../src/workout/barbell';
import { isMergedOnRestore, SETTING_MERGERS } from '../../src/utils/settings';
import { translate } from '../../src/i18n/translate';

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

describe('customBarWeightLimit', () => {
  it('is 100 in kg', () => {
    assert.equal(customBarWeightLimit('kg'), 100);
  });

  it('is the largest one-decimal lb weight the form accepts, and the error names it', () => {
    const max = customBarWeightLimit('lb');
    assert.equal(max, 220.4);
    assert.equal(validateCustomBarForm('a', String(max), 'lb').ok, true);
    assert.deepEqual(validateCustomBarForm('a', String(max + 0.1), 'lb'), {
      ok: false,
      error: 'weight',
    });
    assert.equal(
      translate('en', 'plates.barWeightInvalid', { max, unit: 'lb' }),
      'Enter a weight above 0 and up to 220.4 lb.',
    );
    assert.equal(
      translate('de', 'plates.barWeightInvalid', { max, unit: 'lb' }),
      'Gib ein Gewicht über 0 und bis 220.4 lb ein.',
    );
  });
});

describe('mergeCustomBars (restore)', () => {
  const json = (bars: unknown) => JSON.stringify(bars);

  it('is registered as the restore merger for custom_bars', () => {
    assert.equal(CUSTOM_BARS_KEY, 'custom_bars');
    assert.equal(isMergedOnRestore(CUSTOM_BARS_KEY), true);
    assert.equal(SETTING_MERGERS[CUSTOM_BARS_KEY], mergeCustomBars);
  });

  it('keeps the bars on this device first and adds incoming bars with new ids', () => {
    const merged = mergeCustomBars(
      json([bar('a', 25, 'Mine'), bar('b', 10)]),
      json([bar('a', 30, 'Theirs'), bar('c', 15)]),
    );
    assert.deepEqual(parseCustomBars(merged), [bar('a', 25, 'Mine'), bar('b', 10), bar('c', 15)]);
  });

  it('takes the incoming bars when this device has none', () => {
    assert.deepEqual(parseCustomBars(mergeCustomBars(undefined, json([bar('a')]))), [bar('a')]);
  });

  it('caps the result at MAX_CUSTOM_BARS, existing bars first', () => {
    const existing = manyBars(MAX_CUSTOM_BARS - 1);
    const incoming = [bar('x1'), bar('x2'), bar('x3')];
    const merged = parseCustomBars(mergeCustomBars(json(existing), json(incoming)));
    assert.equal(merged.length, MAX_CUSTOM_BARS);
    assert.deepEqual(merged, [...existing, bar('x1')]);
  });

  it('drops invalid incoming bars and treats a malformed side as empty', () => {
    assert.deepEqual(
      parseCustomBars(
        mergeCustomBars(json([bar('a')]), json([bar('b', 500), { id: 'c' }, bar('d')])),
      ),
      [bar('a'), bar('d')],
    );
    assert.deepEqual(parseCustomBars(mergeCustomBars('not json', json([bar('a')]))), [bar('a')]);
    assert.deepEqual(parseCustomBars(mergeCustomBars(json([bar('a')]), '{"x":1}')), [bar('a')]);
    assert.equal(mergeCustomBars('nope', 'nope'), '[]');
  });
});
