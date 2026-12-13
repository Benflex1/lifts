import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = { id: filename, filename, loaded: true, exports } as NodeJS.Module;
}

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let settings: Record<string, unknown> = {};
let weighIns: { date: string; weightKg: number }[] = [];
let statsById: Record<string, number> = {};
let statsFail = false;
const statsCalls: string[] = [];

mockModule('react-native', {
  View: 'View',
  Text: 'Text',
  StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
  Platform: { OS: 'web', select: (o: Record<string, unknown>) => o.web ?? o.default },
});
mockModule('lucide-react-native', new Proxy({}, { get: (_target, name) => name }));
mockModule('../../src/database/db', {
  getExerciseStats: async (id: string) => {
    statsCalls.push(id);
    if (statsFail) throw new Error('db down');
    return { global: { estimated1RM: statsById[id] ?? 0 } };
  },
});
mockModule('../../src/context/SettingsContext', { useSettings: () => settings });
mockModule('../../src/hooks/useBodyWeightLog', {
  useBodyWeightLog: () => ({ entries: weighIns, reload: async () => {} }),
});
mockModule('../../src/hooks/useReloadOnActivate', { useReloadOnActivate: () => {} });

const { StrengthStandardsCard } = require('../../src/screens/analytics/StrengthStandardsCard');
const { setErrorSink } = require('../../src/utils/errorReporting');

async function render() {
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(React.createElement(StrengthStandardsCard));
  });
  return renderer;
}

const texts = (r: TestRenderer.ReactTestRenderer) =>
  r.root.findAll(n => (n.type as unknown) === 'Text').map(n => n.children.join(''));
const bars = (r: TestRenderer.ReactTestRenderer) =>
  r.root.findAll(n => n.props.accessibilityRole === 'progressbar');

test.beforeEach(() => {
  settings = { unit: 'kg', bodyWeightEnabled: false, oneRmFormula: 'average' };
  weighIns = [];
  statsById = {};
  statsFail = false;
  statsCalls.length = 0;
});

test('without a body weight it shows the reference caption and 80 kg thresholds', async () => {
  statsById = { 'Barbell_Bench_Press_-_Medium_Grip': 110 };
  const r = await render();
  const all = texts(r);
  assert.ok(all.includes('General 1RM standards for an adult male (~80 kg bodyweight):'));
  assert.ok(all.includes('Your best 1RM: 110 kg'));
  assert.ok(all.includes('Intermediate'));
  assert.ok(all.includes('Beg: 60 kg • Int: 100 kg • Adv: 135 kg'));
  assert.ok(all.includes('Your best 1RM: —'));
  assert.ok(all.includes('Untrained'));
  const label = bars(r)[0].props.accessibilityLabel as string;
  assert.equal(label, 'Bench Press: Intermediate. 25 kg to go to Advanced.');
});

test('with body weight tracking it scales to the latest weigh-in in the app unit', async () => {
  settings = { unit: 'lb', bodyWeightEnabled: true, oneRmFormula: 'average' };
  weighIns = [
    { date: '2026-01-01', weightKg: 70 },
    { date: '2026-02-01', weightKg: 100 },
  ];
  const r = await render();
  const all = texts(r);
  assert.ok(all.includes('Scaled to your body weight (220.5 lb) · male reference standards'));
  assert.ok(all.some(line => line.startsWith('Beg: 165.3 lb')));
});

test('a failed load still renders the card with dashes and reports the error', async () => {
  statsFail = true;
  const reported: unknown[] = [];
  setErrorSink((error: Error) => reported.push(error));
  try {
    const r = await render();
    assert.equal(texts(r).filter(line => line === 'Your best 1RM: —').length, 4);
    assert.equal(reported.length, 1);
  } finally {
    setErrorSink(null);
  }
});

test('changing the 1RM formula reloads the stats', async () => {
  const r = await render();
  const before = statsCalls.length;
  settings = { ...settings, oneRmFormula: 'epley' };
  await act(async () => {
    r.update(React.createElement(StrengthStandardsCard));
  });
  assert.ok(statsCalls.length > before);
});
