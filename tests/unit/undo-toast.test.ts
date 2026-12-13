import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = { id: filename, filename, loaded: true, exports } as NodeJS.Module;
}

const anim = { start: (cb?: () => void) => cb?.() };
mockModule('react-native', {
  View: 'View',
  Text: 'Text',
  Platform: { OS: 'ios' },
  StyleSheet: { create: (s: unknown) => s },
  Animated: {
    View: 'AnimatedView',
    Value: class {
      constructor(public v: number) {}
      setValue() {}
    },
    timing: () => anim,
    spring: () => anim,
    parallel: () => anim,
  },
});
mockModule('../../src/components/ui', { AppTouchable: 'AppTouchable' });
mockModule('../../src/components/glass/GlassSurface', { GlassSurface: 'GlassSurface' });
mockModule('../../src/components/glass/useAccessibilityPrefs', {
  useAccessibilityPrefs: () => ({ reduceMotion: false, reduceTransparency: false }),
});

const { UndoToast } =
  require('../../src/components/UndoToast') as typeof import('../../src/components/UndoToast');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function setup(message = 'Set 2 deleted') {
  const calls = { undo: 0, expire: 0 };
  const el = (msg: string) =>
    React.createElement(UndoToast, {
      visible: true,
      message: msg,
      onUndo: () => (calls.undo += 1),
      onExpire: () => (calls.expire += 1),
    });
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(el(message));
  });
  return { calls, renderer, el };
}

test('onExpire fires once after 5000 ms', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { calls, renderer } = setup();
    act(() => mock.timers.tick(4999));
    assert.equal(calls.expire, 0);
    act(() => mock.timers.tick(1));
    assert.equal(calls.expire, 1);
    act(() => mock.timers.tick(10000));
    assert.equal(calls.expire, 1);
    act(() => renderer.unmount());
  } finally {
    mock.timers.reset();
  }
});

test('pressing Undo calls onUndo and onExpire never fires', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { calls, renderer } = setup();
    const undo = renderer.root.findAll(n => n.props?.accessibilityLabel === 'Undo')[0];
    act(() => undo.props.onPress());
    assert.equal(calls.undo, 1);
    act(() => renderer.unmount());
    act(() => mock.timers.tick(10000));
    assert.equal(calls.expire, 0);
  } finally {
    mock.timers.reset();
  }
});

test('changing the message while visible restarts the timer', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { calls, renderer, el } = setup('Set 2 deleted');
    act(() => mock.timers.tick(3000));
    act(() => renderer.update(el('Set 3 deleted')));
    act(() => mock.timers.tick(3000));
    assert.equal(calls.expire, 0);
    act(() => mock.timers.tick(2000));
    assert.equal(calls.expire, 1);
    act(() => renderer.unmount());
  } finally {
    mock.timers.reset();
  }
});

test('has a polite live region and renders nothing when hidden', () => {
  const { renderer, el } = setup();
  assert.ok(renderer.root.findAll(n => n.props?.accessibilityLiveRegion === 'polite').length > 0);
  act(() => renderer.update(React.createElement(UndoToast, { ...el('x').props, visible: false })));
  assert.equal(renderer.toJSON(), null);
});
