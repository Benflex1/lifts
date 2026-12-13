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
mockModule('../../src/context/SettingsContext', { useSettings: () => ({ unit: 'kg' }) });

test('submitting before the debounce fires commits the typed value, then calls onSubmit', async () => {
  const { RepsInput } = await import('../../src/components/RepsInput');
  const events: string[] = [];
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(RepsInput, {
        value: 0,
        onCommit: (reps: number) => events.push(`commit(${reps})`),
        onSubmit: () => events.push('onSubmit'),
      }),
    );
  });
  const input = renderer.root.findByType('TextInput' as any);
  act(() => input.props.onFocus({}));
  act(() => input.props.onChangeText('100'));
  assert.deepEqual(events, []);
  act(() => input.props.onSubmitEditing());
  assert.deepEqual(events, ['commit(100)', 'onSubmit']);
  // The cancelled debounce must not commit a second time.
  await new Promise(resolve => setTimeout(resolve, 300));
  assert.deepEqual(events, ['commit(100)', 'onSubmit']);
  act(() => renderer.unmount());
});

test('submitting without an onSubmit still commits, as the Done key does today', async () => {
  const { WeightInput } = await import('../../src/components/WeightInput');
  const commits: number[] = [];
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(WeightInput, {
        unit: 'kg',
        value: 0,
        onCommit: (kg: number) => commits.push(kg),
      }),
    );
  });
  const input = renderer.root.findByType('TextInput' as any);
  act(() => input.props.onFocus({}));
  act(() => input.props.onChangeText('80'));
  act(() => input.props.onSubmitEditing());
  assert.deepEqual(commits, [80]);
  act(() => renderer.unmount());
});

test('an lb exercise under a kg app unit shows a stored 45.3592 kg as 100', async () => {
  const { WeightInput } = await import('../../src/components/WeightInput');
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(WeightInput, { unit: 'lb', value: 45.3592, onCommit: () => {} }),
    );
  });
  assert.equal(renderer.root.findByType('TextInput' as any).props.value, '100');
  act(() => renderer.unmount());
});

test('typing 100 in an lb exercise stores 45.36 kg, not 100', async () => {
  const { WeightInput } = await import('../../src/components/WeightInput');
  const commits: number[] = [];
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(WeightInput, {
        unit: 'lb',
        value: 0,
        onCommit: (kg: number) => commits.push(kg),
      }),
    );
  });
  const input = renderer.root.findByType('TextInput' as any);
  act(() => input.props.onFocus({}));
  act(() => input.props.onChangeText('100'));
  act(() => input.props.onSubmitEditing());
  assert.deepEqual(commits, [45.36]);
  act(() => renderer.unmount());
});
