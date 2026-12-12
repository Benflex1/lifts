import React, { useCallback, useEffect, useRef } from 'react';
import type { View } from 'react-native';
import type { GlassMaterial } from './materials';
import { OpticalGlass, type GlassSurfaceProps } from './OpticalGlass';
import { buildDisplacementField } from './refraction';
import { useAccessibilityPrefs } from './useAccessibilityPrefs';

export type { GlassSurfaceProps } from './OpticalGlass';

/**
 * Web: the optical material over a blurred backdrop. In Chromium, glass marked
 * `lens` also bends what passes behind its rim, through an SVG displacement map
 * used as a `backdrop-filter`; other browsers keep the blur alone.
 */

const supports = (property: string, value: string) =>
  typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports(property, value);

const BACKDROP =
  supports('backdrop-filter', 'blur(1px)') || supports('-webkit-backdrop-filter', 'blur(1px)');

function isChromium(): boolean {
  if (typeof navigator === 'undefined') return false;
  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } })
    .userAgentData?.brands;
  return Boolean(brands?.some(({ brand }) => /Chromium|Google Chrome|Microsoft Edge/.test(brand)));
}

const REFRACTION = BACKDROP && isChromium();

/** Frost (blur radius, px) and colour lift per material. */
const FROST: Record<GlassMaterial, number> = { regular: 18, clear: 6, chalk: 10, live: 14 };
const SATURATION = 1.7;

const SVG_NS = 'http://www.w3.org/2000/svg';
let defs: SVGDefsElement | null = null;
const lensFilters = new Map<string, string>();

function lensDefs(): SVGDefsElement {
  if (defs) return defs;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.style.pointerEvents = 'none';
  defs = document.createElementNS(SVG_NS, 'defs');
  svg.appendChild(defs);
  document.body.appendChild(svg);
  return defs;
}

function displacementImage(width: number, height: number, radius: number) {
  const bezel = Math.max(8, Math.min(28, Math.min(width, height) * 0.36));
  const field = buildDisplacementField(width, height, radius, bezel, bezel * 0.6);
  const canvas = document.createElement('canvas');
  canvas.width = field.width;
  canvas.height = field.height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const image = context.createImageData(field.width, field.height);
  image.data.set(field.data);
  context.putImageData(image, 0, 0);
  return { url: canvas.toDataURL('image/png'), scale: field.scale };
}

/** One SVG filter per glass size, built once and shared. Returns its id, or null. */
function lensFilter(width: number, height: number, radius: number, material: GlassMaterial) {
  const key = `${width}x${height}r${radius}${material}`;
  const known = lensFilters.get(key);
  if (known) return known;
  const map = displacementImage(width, height, Math.min(radius, width / 2, height / 2));
  if (!map) return null;
  const id = `lifts-lens-${lensFilters.size}`;
  const filter = document.createElementNS(SVG_NS, 'filter');
  filter.setAttribute('id', id);
  filter.setAttribute('x', '0');
  filter.setAttribute('y', '0');
  filter.setAttribute('width', '100%');
  filter.setAttribute('height', '100%');
  filter.setAttribute('color-interpolation-filters', 'sRGB');
  const blur = document.createElementNS(SVG_NS, 'feGaussianBlur');
  blur.setAttribute('in', 'SourceGraphic');
  blur.setAttribute('stdDeviation', String(FROST[material] / 2));
  blur.setAttribute('result', 'frost');
  const image = document.createElementNS(SVG_NS, 'feImage');
  image.setAttribute('href', map.url);
  image.setAttribute('x', '0');
  image.setAttribute('y', '0');
  image.setAttribute('width', String(width));
  image.setAttribute('height', String(height));
  image.setAttribute('preserveAspectRatio', 'none');
  image.setAttribute('result', 'map');
  const displace = document.createElementNS(SVG_NS, 'feDisplacementMap');
  displace.setAttribute('in', 'frost');
  displace.setAttribute('in2', 'map');
  displace.setAttribute('scale', map.scale.toFixed(2));
  displace.setAttribute('xChannelSelector', 'R');
  displace.setAttribute('yChannelSelector', 'G');
  displace.setAttribute('result', 'bent');
  const saturate = document.createElementNS(SVG_NS, 'feColorMatrix');
  saturate.setAttribute('in', 'bent');
  saturate.setAttribute('type', 'saturate');
  saturate.setAttribute('values', String(SATURATION));
  filter.append(blur, image, displace, saturate);
  lensDefs().appendChild(filter);
  lensFilters.set(key, id);
  return id;
}

function setBackdrop(node: HTMLElement, value: string | null) {
  for (const property of ['backdrop-filter', '-webkit-backdrop-filter']) {
    if (value) node.style.setProperty(property, value);
    else node.style.removeProperty(property);
  }
}

export function GlassSurface({
  material = 'regular',
  radius = 22,
  lens = false,
  ref,
  ...rest
}: GlassSurfaceProps) {
  const { reduceTransparency } = useAccessibilityPrefs();
  const backdrop = BACKDROP && !reduceTransparency;
  const nodeRef = useRef<HTMLElement | null>(null);

  const setRefs = useCallback(
    (instance: View | null) => {
      nodeRef.current = instance as unknown as HTMLElement | null;
      if (typeof ref === 'function') ref(instance);
      else if (ref) (ref as React.RefObject<View | null>).current = instance;
    },
    [ref],
  );

  useEffect(() => {
    const node = nodeRef.current;
    if (!node || !backdrop) return;
    const frost = `blur(${FROST[material]}px) saturate(${SATURATION})`;
    if (!(lens && REFRACTION)) {
      setBackdrop(node, frost);
      return () => setBackdrop(node, null);
    }
    let applied = '';
    const apply = () => {
      // Layout size, not the transformed box: a pressed (swollen) glass keeps its map.
      const width = Math.round(node.offsetWidth);
      const height = Math.round(node.offsetHeight);
      if (!width || !height) return;
      const id = lensFilter(width, height, radius, material);
      const value = id ? `url(#${id})` : frost;
      if (value !== applied) {
        setBackdrop(node, value);
        applied = value;
      }
    };
    apply();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply);
    observer?.observe(node);
    return () => {
      observer?.disconnect();
      setBackdrop(node, null);
    };
  }, [backdrop, lens, material, radius]);

  return (
    <OpticalGlass {...rest} ref={setRefs} material={material} radius={radius} backdrop={backdrop} />
  );
}
