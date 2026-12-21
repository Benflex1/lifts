import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  carriedValue,
  distanceCodec,
  resolveUnitSwitch,
  weightCodec,
} from '../../src/workout/unitSwitch';

describe('resolveUnitSwitch', () => {
  it('reads weight text in the old unit and shows the stored kg in the new unit', () => {
    assert.deepEqual(resolveUnitSwitch('100', 'lb', 'kg', weightCodec), {
      commit: 45.36,
      text: '45.36',
    });
    assert.deepEqual(resolveUnitSwitch('100', 'kg', 'lb', weightCodec), {
      commit: 100,
      text: '220.5',
    });
    assert.deepEqual(resolveUnitSwitch('82,5', 'kg', 'lb', weightCodec), {
      commit: 82.5,
      text: '181.9',
    });
  });

  it('reads distance text in the old unit and shows the stored metres in the new unit', () => {
    assert.deepEqual(resolveUnitSwitch('5', 'kg', 'lb', distanceCodec), {
      commit: 5000,
      text: '3.11',
    });
    assert.deepEqual(resolveUnitSwitch('3', 'lb', 'kg', distanceCodec), {
      commit: 4828,
      text: '4.83',
    });
  });

  it('commits nothing for text without a number', () => {
    for (const text of ['', '  ', '.']) {
      assert.equal(resolveUnitSwitch(text, 'lb', 'kg', weightCodec), null);
      assert.equal(resolveUnitSwitch(text, 'kg', 'lb', distanceCodec), null);
    }
  });

  it('keeps the value an earlier switch committed while its text is unchanged', () => {
    const first = resolveUnitSwitch('100', 'kg', 'lb', weightCodec);
    assert.deepEqual(resolveUnitSwitch('220.5', 'lb', 'kg', weightCodec, first), {
      commit: 100,
      text: '100',
    });
    // Text typed after the switch is read in the unit it was typed in.
    assert.deepEqual(resolveUnitSwitch('220', 'lb', 'kg', weightCodec, first), {
      commit: 99.79,
      text: '99.79',
    });
  });
});

describe('carriedValue', () => {
  it('returns the carried value only while the text is the one the switch showed', () => {
    const carried = { commit: 100, text: '220.5' };
    assert.equal(carriedValue('220.5', carried), 100);
    assert.equal(carriedValue('220', carried), undefined);
    assert.equal(carriedValue('220.5', null), undefined);
  });
});

describe('distanceCodec', () => {
  it('shows nothing for zero metres, as the field does when not focused', () => {
    assert.equal(distanceCodec.format(0, 'kg'), '');
    assert.equal(distanceCodec.format(1500, 'kg'), '1.5');
  });
});
