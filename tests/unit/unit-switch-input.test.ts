import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = { id: filename, filename, loaded: true, exports } as NodeJS.Module;
}

mockModule('react-native', {
  TextInput: 'TextInput',
  StyleSheet: { create: (styles: unknown) => styles },
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Unit = 'kg' | 'lb';

/**
 * Renders a weight input the way the logger does: the parent stores every commit and feeds the
 * stored kg value back as `value`. Returns helpers to type, switch the unit and blur.
 */
async function renderWeight(initialUnit: Unit, initialKg = 0) {
  const { WeightInput } = await import('../../src/components/WeightInput');
  const commits: number[] = [];
  let stored = initialKg;
  let edited = initialKg > 0;
  let renderer!: TestRenderer.ReactTestRenderer;
  const element = (unit: Unit) =>
    React.createElement(WeightInput, {
      unit,
      value: stored,
      isEdited: edited,
      onCommit: (kg: number, isEdited?: boolean) => {
        commits.push(kg);
        stored = kg;
        edited = Boolean(isEdited);
      },
    });
  act(() => {
    renderer = TestRenderer.create(element(initialUnit));
  });
  const input = () => renderer.root.findByType('TextInput' as any);
  return {
    commits,
    input,
    switchTo: (unit: Unit) => act(() => renderer.update(element(unit))),
    unmount: () => act(() => renderer.unmount()),
  };
}

async function renderDistance(initialUnit: Unit) {
  const { DistanceInput } = await import('../../src/components/TrackedValueInput');
  const commits: (number | undefined)[] = [];
  let stored: number | undefined;
  let renderer!: TestRenderer.ReactTestRenderer;
  const element = (unit: Unit) =>
    React.createElement(DistanceInput, {
      unit,
      value: stored,
      onCommit: (meters: number | undefined) => {
        commits.push(meters);
        stored = meters;
      },
    });
  act(() => {
    renderer = TestRenderer.create(element(initialUnit));
  });
  const input = () => renderer.root.findByType('TextInput' as any);
  return {
    commits,
    input,
    switchTo: (unit: Unit) => act(() => renderer.update(element(unit))),
    unmount: () => act(() => renderer.unmount()),
  };
}

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

test('100 typed as lb, then the exercise switches to kg: 45.36 kg is stored, never 100', async () => {
  const field = await renderWeight('lb');
  act(() => field.input().props.onFocus({}));
  act(() => field.input().props.onChangeText('100'));
  field.switchTo('kg');
  assert.equal(field.input().props.value, '45.36');
  act(() => field.input().props.onBlur());
  assert.ok(field.commits.length > 0);
  assert.deepEqual(new Set(field.commits), new Set([45.36]));
  field.switchTo('kg'); // the parent re-renders with the stored value
  assert.equal(field.input().props.value, '45.36');
  field.unmount();
});

test('100 typed as kg, then the exercise switches to lb: 100 kg is stored and shown as 220.5', async () => {
  const field = await renderWeight('kg');
  act(() => field.input().props.onFocus({}));
  act(() => field.input().props.onChangeText('100'));
  field.switchTo('lb');
  assert.equal(field.input().props.value, '220.5');
  act(() => field.input().props.onBlur());
  assert.ok(field.commits.length > 0);
  assert.deepEqual(new Set(field.commits), new Set([100]));
  field.switchTo('lb'); // the parent re-renders with the stored value
  assert.equal(field.input().props.value, '220.5');
  field.unmount();
});

test('a pending debounce does not commit the typed digits in the new unit', async () => {
  const field = await renderWeight('lb');
  act(() => field.input().props.onFocus({}));
  act(() => field.input().props.onChangeText('100'));
  field.switchTo('kg');
  await act(() => wait(300));
  assert.deepEqual(new Set(field.commits), new Set([45.36]));
  field.unmount();
});

test('typing again after a unit switch reads the new digits in the new unit', async () => {
  const field = await renderWeight('lb');
  act(() => field.input().props.onFocus({}));
  act(() => field.input().props.onChangeText('100'));
  field.switchTo('kg');
  act(() => field.input().props.onChangeText('50'));
  act(() => field.input().props.onBlur());
  assert.deepEqual(field.commits, [45.36, 50]);
  field.unmount();
});

test('an empty weight field stays empty across a unit switch and commits no weight', async () => {
  const field = await renderWeight('lb');
  act(() => field.input().props.onFocus({}));
  field.switchTo('kg');
  assert.equal(field.input().props.value, '');
  assert.deepEqual(field.commits, []);
  act(() => field.input().props.onBlur());
  assert.ok(field.commits.every(kg => kg === 0));
  assert.equal(field.input().props.value, '');
  field.unmount();
});

test('5 typed as km, then the exercise switches to mi: 5000 m is stored and shown as 3.11', async () => {
  const field = await renderDistance('kg');
  act(() => field.input().props.onFocus({}));
  act(() => field.input().props.onChangeText('5'));
  field.switchTo('lb');
  assert.equal(field.input().props.value, '3.11');
  act(() => field.input().props.onBlur());
  assert.ok(field.commits.length > 0);
  assert.deepEqual(new Set(field.commits), new Set([5000]));
  field.switchTo('lb'); // the parent re-renders with the stored value
  assert.equal(field.input().props.value, '3.11');
  field.unmount();
});

test('3 typed as mi, then the exercise switches to km: 4828 m is stored and shown as 4.83', async () => {
  const field = await renderDistance('lb');
  act(() => field.input().props.onFocus({}));
  act(() => field.input().props.onChangeText('3'));
  field.switchTo('kg');
  assert.equal(field.input().props.value, '4.83');
  await act(() => wait(300));
  act(() => field.input().props.onBlur());
  assert.ok(field.commits.length > 0);
  assert.deepEqual(new Set(field.commits), new Set([4828]));
  field.unmount();
});

test('an empty distance field stays empty across a unit switch and commits no distance', async () => {
  const field = await renderDistance('kg');
  act(() => field.input().props.onFocus({}));
  field.switchTo('lb');
  assert.equal(field.input().props.value, '');
  assert.deepEqual(field.commits, []);
  act(() => field.input().props.onBlur());
  assert.ok(field.commits.every(meters => meters === undefined));
  field.unmount();
});

test('switching the unit back and forth mid-edit keeps the first stored value', async () => {
  const field = await renderWeight('kg');
  act(() => field.input().props.onFocus({}));
  act(() => field.input().props.onChangeText('100'));
  field.switchTo('lb');
  field.switchTo('kg');
  assert.equal(field.input().props.value, '100');
  act(() => field.input().props.onBlur());
  assert.deepEqual(new Set(field.commits), new Set([100]));
  field.unmount();
});
