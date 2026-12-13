import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  boolSetting,
  parseDefaultRestSeconds,
  parseHapticsEnabled,
  parseLocalePreference,
  parseOneRmFormula,
  parseRestSoundEnabled,
  parseShowRpeColumn,
  parseWeekStart,
  oneRmFormulaLabel,
} from '../../src/workout/preferences';
import { translate } from '../../src/i18n/translate';

const JUNK: (string | null)[] = [null, '', 'garbage', '{}'];

describe('1RM formula labels', () => {
  it('keeps the formula names and translates only Average', () => {
    const en = (key: 'settings.oneRmAverage') => translate('en', key);
    const de = (key: 'settings.oneRmAverage') => translate('de', key);
    assert.equal(oneRmFormulaLabel('epley', de), 'Epley');
    assert.equal(oneRmFormulaLabel('brzycki', de), 'Brzycki');
    assert.equal(oneRmFormulaLabel('average', en), 'Average');
    assert.equal(oneRmFormulaLabel('average', de), 'Durchschnitt');
  });
});

describe('preference parsers', () => {
  it('fall back to their defaults for missing or corrupt values', () => {
    for (const raw of JUNK) {
      assert.equal(parseShowRpeColumn(raw), false);
      assert.equal(parseDefaultRestSeconds(raw), 0);
      assert.equal(parseHapticsEnabled(raw), true);
      assert.equal(parseRestSoundEnabled(raw), false);
      assert.equal(parseOneRmFormula(raw), 'average');
      assert.equal(parseWeekStart(raw), 'monday');
      assert.equal(parseLocalePreference(raw), 'system');
    }
  });

  it('read valid stored values', () => {
    assert.equal(parseShowRpeColumn('true'), true);
    assert.equal(parseHapticsEnabled('false'), false);
    assert.equal(parseRestSoundEnabled('true'), true);
    assert.equal(parseOneRmFormula('epley'), 'epley');
    assert.equal(parseOneRmFormula('brzycki'), 'brzycki');
    assert.equal(parseWeekStart('sunday'), 'sunday');
    assert.equal(parseLocalePreference('de'), 'de');
    assert.equal(parseLocalePreference('en'), 'en');
  });

  it('accepts whole rest seconds from 0 to 3600 only', () => {
    assert.equal(parseDefaultRestSeconds('90'), 90);
    assert.equal(parseDefaultRestSeconds('3600'), 3600);
    assert.equal(parseDefaultRestSeconds('3601'), 0);
    assert.equal(parseDefaultRestSeconds('-5'), 0);
    assert.equal(parseDefaultRestSeconds('12.5'), 0);
  });

  it('serialises booleans', () => {
    assert.equal(boolSetting(true), 'true');
    assert.equal(boolSetting(false), 'false');
  });
});
