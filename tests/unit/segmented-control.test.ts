import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { installReactNativeMock, loadRNTL } from '../helpers/rntlHarness';

installReactNativeMock();

const { SegmentedControl } =
  require('../../src/components/ui') as typeof import('../../src/components/ui');
const { render } = loadRNTL();

const options = [
  { key: 'weight', label: 'Top set' },
  { key: '1rm', label: 'Est. 1RM' },
];

test('SegmentedControl names its tab group when a label is given', async () => {
  const view = await render(
    React.createElement(SegmentedControl, {
      options,
      value: 'weight',
      onChange: () => {},
      accessibilityLabel: 'Goal measured by',
    }),
  );
  assert.equal(view.getByLabelText('Goal measured by').props.accessibilityRole, 'tablist');
  assert.ok(view.getByLabelText('Top set'));
});

test('SegmentedControl keeps working without a group label', async () => {
  const view = await render(
    React.createElement(SegmentedControl, { options, value: 'weight', onChange: () => {} }),
  );
  const group = view.toJSON() as { props: Record<string, unknown> };
  assert.equal(group.props.accessibilityRole, 'tablist');
  assert.equal(group.props.accessibilityLabel, undefined);
  assert.ok(view.getByLabelText('Est. 1RM'));
});
