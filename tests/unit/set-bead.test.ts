import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { installReactNativeMock, loadRNTL, mockModule } from '../helpers/rntlHarness';

const springs: Array<{ toValue: number; damping: number }> = [];
const noop = () => {};
installReactNativeMock({
  Animated: {
    View: 'AnimatedView',
    Value: class AnimatedValue {
      constructor(_value: number) {}
      setValue = noop;
    },
    spring: (_value: unknown, config: { toValue: number; damping: number }) => {
      springs.push(config);
      return { start: noop };
    },
    timing: () => ({ start: noop }),
  },
});
mockModule('../../src/components/ui', { AppTouchable: 'TouchableOpacity' });
const rntl = loadRNTL();
const { SetBead } =
  require('../../src/components/SetBead') as typeof import('../../src/components/SetBead');
const { springs: presets } =
  require('../../src/theme/motion') as typeof import('../../src/theme/motion');

test('the set bead is a labelled checkbox that reports its state and its press', async () => {
  let presses = 0;
  const view = await rntl.render(
    React.createElement(SetBead, {
      checked: false,
      onPress: () => {
        presses += 1;
      },
      accessibilityLabel: 'Complete set 1',
    }),
  );
  const bead = view.getByLabelText('Complete set 1');
  assert.equal(bead.props.accessibilityRole, 'checkbox');
  assert.equal(bead.props.accessibilityState?.checked, false);
  await rntl.fireEvent.press(bead);
  assert.equal(presses, 1);
  await view.unmount();
});

test('the bead pops on the pop spring only when a set becomes complete', async () => {
  springs.length = 0;
  const props = { onPress: noop, accessibilityLabel: 'Complete set 2' };
  const view = await rntl.render(React.createElement(SetBead, { ...props, checked: false }));
  assert.equal(springs.length, 0, 'no motion on first render');

  await view.rerender(React.createElement(SetBead, { ...props, checked: true }));
  assert.equal(springs.length, 1, 'pops once when checked');
  assert.equal(springs[0].toValue, 1);
  assert.equal(springs[0].damping, presets.pop.damping);

  await view.rerender(React.createElement(SetBead, { ...props, checked: false }));
  assert.equal(springs.length, 1, 'unchecking does not pop');
  await view.unmount();
});
