/**
 * Geometry of a selection lens that travels across equal options (segmented
 * controls, the dock). Pure, so it can be tested without a renderer.
 */

export interface LensFrame {
  x: number;
  width: number;
}

/** Where the lens sits over option `index` of `count`, in a track `width` wide with `inset` padding. */
export function lensFrame(index: number, count: number, width: number, inset: number): LensFrame {
  if (count <= 0) return { x: inset, width: 0 };
  const share = Math.max(0, width - inset * 2) / count;
  const clamped = Math.min(count - 1, Math.max(0, Math.round(index)));
  return { x: inset + share * clamped, width: share };
}
