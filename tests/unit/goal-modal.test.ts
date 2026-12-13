import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { installReactNativeMock, loadRNTL, mockModule } from '../helpers/rntlHarness';

installReactNativeMock({ KeyboardAvoidingView: 'View' });
mockModule('../../src/components/ui', {
  SegmentedControl: (props: {
    options: { key: string; label: string }[];
    onChange: (key: string) => void;
    accessibilityLabel?: string;
  }) =>
    React.createElement(
      'View',
      { accessibilityRole: 'tablist', accessibilityLabel: props.accessibilityLabel },
      props.options.map(option =>
        React.createElement('TouchableOpacity', {
          key: option.key,
          accessibilityLabel: option.label,
          onPress: () => props.onChange(option.key),
        }),
      ),
    ),
});

const { GoalModal } =
  require('../../src/components/GoalModal') as typeof import('../../src/components/GoalModal');
const { render, fireEvent } = loadRNTL();

async function open(props: Partial<React.ComponentProps<typeof GoalModal>> = {}) {
  const calls = { saved: [] as unknown[], cleared: 0, closed: 0 };
  const view = await render(
    React.createElement(GoalModal, {
      visible: true,
      exerciseName: 'Bench Press',
      unit: 'kg',
      onSave: goal => calls.saved.push(goal),
      onClear: () => {
        calls.cleared += 1;
      },
      onClose: () => {
        calls.closed += 1;
      },
      ...props,
    }),
  );
  return { calls, view };
}

test('Save is disabled with a hint until a positive weight is typed', async () => {
  const { calls, view } = await open();
  assert.equal(view.getByLabelText('Save').props.accessibilityState.disabled, true);
  assert.ok(view.getByText('Enter a weight above zero.'));

  const input = view.getByLabelText('Target weight in kg');
  await fireEvent(input, 'focus');
  await fireEvent.changeText(input, '0');
  await fireEvent(input, 'blur');
  assert.equal(view.getByLabelText('Save').props.accessibilityState.disabled, true);

  await fireEvent(input, 'focus');
  await fireEvent.changeText(input, '100');
  await fireEvent(input, 'blur');
  assert.equal(view.getByLabelText('Save').props.accessibilityState.disabled, false);
  assert.equal(view.queryByText('Enter a weight above zero.'), null);

  await fireEvent.press(view.getByLabelText('Save'));
  assert.equal(calls.saved.length, 1);
  const saved = calls.saved[0] as { targetKg: number; metric: string; createdAt: string };
  assert.equal(saved.targetKg, 100);
  assert.equal(saved.metric, 'weight');
  assert.ok(!Number.isNaN(Date.parse(saved.createdAt)));
  assert.equal(calls.closed, 1);
});

test('the target typed in lb is stored in kg and the metric choice is kept', async () => {
  const { calls, view } = await open({ unit: 'lb' });
  await fireEvent.press(view.getByLabelText('Est. 1RM'));
  const input = view.getByLabelText('Target weight in lb');
  await fireEvent(input, 'focus');
  await fireEvent.changeText(input, '225');
  await fireEvent(input, 'blur');
  await fireEvent.press(view.getByLabelText('Save'));
  const saved = calls.saved[0] as { targetKg: number; metric: string };
  assert.equal(saved.metric, '1rm');
  assert.equal(saved.targetKg, 102.06);
});

test('an existing goal is loaded, keeps its date on save, and Clear removes it', async () => {
  const goal = { targetKg: 80, metric: '1rm' as const, createdAt: '2026-01-02T03:04:05.000Z' };
  const { calls, view } = await open({ goal });
  assert.equal(view.getByLabelText('Save').props.accessibilityState.disabled, false);
  await fireEvent.press(view.getByLabelText('Save'));
  assert.deepEqual(calls.saved[0], goal);

  await fireEvent.press(view.getByLabelText('Clear goal'));
  assert.equal(calls.cleared, 1);
  assert.equal(calls.closed, 2);
});

test('the metric control is labelled as a group', async () => {
  const { view } = await open();
  assert.equal(view.getByLabelText('Goal measured by').props.accessibilityRole, 'tablist');
});

test('Save uses the typed target even before the input commits it', async () => {
  const goal = { targetKg: 80, metric: 'weight' as const, createdAt: '2026-01-02T03:04:05.000Z' };
  const { calls, view } = await open({ goal });
  const input = view.getByLabelText('Target weight in kg');
  await fireEvent(input, 'focus');
  await fireEvent.changeText(input, '120');
  // No timer advance and no blur: the input's debounced commit has not run yet.
  await fireEvent.press(view.getByLabelText('Save'));
  assert.deepEqual(calls.saved[0], { ...goal, targetKg: 120 });
  await fireEvent(input, 'blur');
});

test('a new goal can be saved right after typing', async () => {
  const { calls, view } = await open({ unit: 'lb' });
  const input = view.getByLabelText('Target weight in lb');
  await fireEvent(input, 'focus');
  await fireEvent.changeText(input, '225');
  assert.equal(view.getByLabelText('Save').props.accessibilityState.disabled, false);
  await fireEvent.press(view.getByLabelText('Save'));
  assert.equal((calls.saved[0] as { targetKg: number }).targetKg, 102.06);
  await fireEvent(input, 'blur');
});
