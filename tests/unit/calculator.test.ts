import { afterEach, describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  calculate1RM,
  currentOneRmFormula,
  estimate1RM,
  setOneRmFormula,
} from '../../src/utils/calculator';

afterEach(() => setOneRmFormula('average'));

describe('estimate1RM', () => {
  it('returns each formula for an explicit choice', () => {
    assert.equal(estimate1RM(100, 5, 'epley'), 117);
    assert.equal(estimate1RM(100, 5, 'brzycki'), 113);
    assert.equal(estimate1RM(100, 5, 'average'), 115);
  });

  it('returns the weight for a single rep whatever the formula', () => {
    for (const formula of ['average', 'epley', 'brzycki'] as const) {
      assert.equal(estimate1RM(100, 1, formula), 100);
    }
  });

  it('falls back to Epley for Brzycki past 36 reps', () => {
    assert.equal(estimate1RM(100, 40, 'brzycki'), 233);
  });

  it('defaults to the average, bit for bit', () => {
    assert.equal(currentOneRmFormula(), 'average');
    for (const w of [60, 100, 142.5]) {
      for (const r of [1, 3, 5, 8, 12]) {
        assert.equal(estimate1RM(w, r), calculate1RM(w, r).average);
      }
    }
  });

  it('follows the module formula once it is set', () => {
    setOneRmFormula('epley');
    assert.equal(currentOneRmFormula(), 'epley');
    assert.equal(estimate1RM(100, 5), 117);
    setOneRmFormula('brzycki');
    assert.equal(estimate1RM(100, 5), 113);
  });

  it('lets an explicit formula override the module one', () => {
    setOneRmFormula('epley');
    assert.equal(estimate1RM(100, 5, 'brzycki'), 113);
  });
});
