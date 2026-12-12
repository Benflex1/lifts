import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { installReactNativeMock, loadRNTL } from '../helpers/rntlHarness';

installReactNativeMock();
const rntl = loadRNTL();
const { GlassPressable } =
  require('../../src/components/glass/GlassPressable') as typeof import('../../src/components/glass/GlassPressable');

function flatten(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flatten));
  return (style && typeof style === 'object' ? style : {}) as Record<string, unknown>;
}

test('the glass body and its press light sit beneath the content they carry', async () => {
  const view = await rntl.render(
    React.createElement(
      GlassPressable,
      { accessibilityLabel: 'Settings', onPress: () => {} },
      React.createElement('Icon', { testID: 'content' }),
    ),
  );
  const pressable = view.getByLabelText('Settings');
  const children = pressable.children.filter(
    (child): child is NonNullable<typeof child> & { props: Record<string, unknown> } =>
      typeof child === 'object' && child !== null,
  );
  const layers = children.filter(child => child.props.testID !== 'content');
  assert.equal(layers.length, 2, 'a glass body and a press light');
  for (const layer of layers) {
    assert.equal(flatten(layer.props.style).zIndex, -1);
  }
  await view.unmount();
});

test('a press reaches the handler and the control keeps its label and role', async () => {
  let presses = 0;
  const view = await rntl.render(
    React.createElement(GlassPressable, {
      accessibilityLabel: 'Start Push A',
      onPress: () => {
        presses += 1;
      },
    }),
  );
  const pressable = view.getByLabelText('Start Push A');
  assert.equal(pressable.props.accessibilityRole, 'button');
  await rntl.fireEvent.press(pressable);
  assert.equal(presses, 1);
  await view.unmount();
});
