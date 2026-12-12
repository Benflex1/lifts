import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DOCK_CLEARANCE,
  DOCK_HEIGHT,
  dockBottom,
  tabIndexAt,
} from '../../src/components/glass/lens';

test('a drag maps to the tab under the finger', () => {
  assert.equal(tabIndexAt(170, 320, 4), 2);
  assert.equal(tabIndexAt(79, 320, 4), 0);
  assert.equal(tabIndexAt(81, 320, 4), 1);
});

test('a drag that ends outside the dock selects the nearest tab', () => {
  assert.equal(tabIndexAt(-20, 320, 4), 0);
  assert.equal(tabIndexAt(400, 320, 4), 3);
});

test('an unmeasured dock or empty tab list never yields an out-of-range index', () => {
  assert.equal(tabIndexAt(50, 0, 4), 0);
  assert.equal(tabIndexAt(50, 320, 0), 0);
});

test('the dock floats above the home indicator and never touches the screen edge', () => {
  assert.equal(dockBottom(0), 12);
  assert.ok(dockBottom(34) >= 20 && dockBottom(34) <= 34);
});

test('scrolling content can always clear the floating dock', () => {
  for (const inset of [0, 20, 34, 48]) {
    assert.ok(DOCK_CLEARANCE >= dockBottom(inset) + DOCK_HEIGHT + 16, `inset ${inset}`);
  }
});

import React from 'react';
import type { LucideIcon } from 'lucide-react-native';
import { installReactNativeMock, loadRNTL, mockModule } from '../helpers/rntlHarness';
import { shellClearance, CAPSULE_HEIGHT, SHELL_GAP } from '../../src/components/glass/lens';

installReactNativeMock({ PanResponder: { create: () => ({ panHandlers: {} }) } });
mockModule('expo-haptics', { selectionAsync: async () => {} });
const rntl = loadRNTL();
const { GlassDock } =
  require('../../src/components/GlassDock') as typeof import('../../src/components/GlassDock');

// The dock takes Lucide icons; a stub that renders nothing stands in for one.
const Icon = (() => null) as unknown as LucideIcon;
const TABS = [
  { key: 'workout', label: 'Workout', icon: Icon },
  { key: 'history', label: 'History', icon: Icon },
  { key: 'exercises', label: 'Exercises', icon: Icon },
  { key: 'analytics', label: 'Progress', icon: Icon },
] as const;

test('scrolling content also clears a session capsule floating above the dock', () => {
  assert.equal(shellClearance(false), DOCK_CLEARANCE);
  for (const inset of [0, 20, 34, 48]) {
    assert.ok(
      shellClearance(true) >= dockBottom(inset) + DOCK_HEIGHT + SHELL_GAP + CAPSULE_HEIGHT + 16,
      `inset ${inset}`,
    );
  }
});

test('the dock keeps each destination a labelled tab and marks only the current one', async () => {
  const view = await rntl.render(
    React.createElement(GlassDock, {
      tabs: [...TABS],
      selected: 'history',
      onSelect: () => {},
    }),
  );
  for (const tab of TABS) {
    const node = view.getByLabelText(tab.label);
    assert.equal(node.props.accessibilityRole, 'tab');
    assert.equal(node.props.accessibilityState?.selected, tab.key === 'history');
  }
  await view.unmount();
});

test('tapping a dock tab selects its destination', async () => {
  const picked: string[] = [];
  const view = await rntl.render(
    React.createElement(GlassDock, {
      tabs: [...TABS],
      selected: 'workout',
      onSelect: (key: string) => picked.push(key),
    }),
  );
  await rntl.fireEvent.press(view.getByLabelText('Progress'));
  assert.deepEqual(picked, ['analytics']);
  await view.unmount();
});
