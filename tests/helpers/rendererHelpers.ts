import assert from 'node:assert/strict';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

/**
 * Small helpers for driving components rendered with react-test-renderer under the string-host
 * 'react-native' stubs: render inside act, read text, and press or edit by accessibility label.
 */

export type Renderer = TestRenderer.ReactTestRenderer;

export function render(element: React.ReactElement): Renderer {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  let renderer!: Renderer;
  act(() => {
    renderer = TestRenderer.create(element);
  });
  return renderer;
}

export async function renderAsync(element: React.ReactElement): Promise<Renderer> {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  let renderer!: Renderer;
  await act(async () => {
    renderer = TestRenderer.create(element);
  });
  return renderer;
}

export function textOf(node: unknown): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (node && typeof node === 'object' && 'children' in node) {
    return textOf((node as { children: unknown }).children);
  }
  return '';
}

export function allTexts(renderer: Renderer): string[] {
  return renderer.root.findAllByType('Text' as never).map(inst => textOf(inst));
}

export function byLabel(renderer: Renderer, label: string): TestRenderer.ReactTestInstance[] {
  return renderer.root.findAll(node => node.props?.accessibilityLabel === label);
}

export function pressByLabel(renderer: Renderer, label: string, index = 0): void {
  const nodes = byLabel(renderer, label).filter(node => typeof node.props.onPress === 'function');
  assert.ok(nodes.length > index, `no pressable with accessibility label "${label}"`);
  act(() => {
    nodes[index].props.onPress();
  });
}

export async function pressByLabelAsync(
  renderer: Renderer,
  label: string,
  index = 0,
): Promise<void> {
  const nodes = byLabel(renderer, label).filter(node => typeof node.props.onPress === 'function');
  assert.ok(nodes.length > index, `no pressable with accessibility label "${label}"`);
  await act(async () => {
    await nodes[index].props.onPress();
  });
}

export function changeByLabel(renderer: Renderer, label: string, text: string, index = 0): void {
  const nodes = byLabel(renderer, label).filter(
    node => typeof node.props.onChangeText === 'function',
  );
  assert.ok(nodes.length > index, `no input with accessibility label "${label}"`);
  act(() => {
    nodes[index].props.onChangeText(text);
  });
}

export function pressByText(renderer: Renderer, text: string): void {
  const textNode = renderer.root.findAllByType('Text' as never).find(inst => textOf(inst) === text);
  assert.ok(textNode, `no text "${text}"`);
  let node: TestRenderer.ReactTestInstance | null = textNode;
  while (node && typeof node.props?.onPress !== 'function') node = node.parent;
  assert.ok(node, `no pressable ancestor for "${text}"`);
  const target = node;
  act(() => {
    target.props.onPress();
  });
}

export function changeByPlaceholder(renderer: Renderer, placeholder: string, text: string): void {
  const nodes = renderer.root.findAll(
    node =>
      node.props?.placeholder === placeholder && typeof node.props.onChangeText === 'function',
  );
  assert.ok(nodes.length > 0, `no input with placeholder "${placeholder}"`);
  act(() => {
    nodes[0].props.onChangeText(text);
  });
}

export function valueByLabel(renderer: Renderer, label: string, index = 0): unknown {
  const nodes = byLabel(renderer, label).filter(node => 'value' in node.props);
  assert.ok(nodes.length > index, `no input with accessibility label "${label}"`);
  return nodes[index].props.value;
}

export async function flush(): Promise<void> {
  await act(async () => {
    await new Promise(resolve => setImmediate(resolve));
  });
}
