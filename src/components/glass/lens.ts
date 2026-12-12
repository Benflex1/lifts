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

/** Which of `count` equal options lies under `x` in a track `width` wide; clamped to a valid index. */
export function tabIndexAt(x: number, width: number, count: number, inset = 0): number {
  if (count <= 0 || width <= 0) return 0;
  const share = Math.max(1e-3, width - inset * 2) / count;
  return Math.min(count - 1, Math.max(0, Math.floor((x - inset) / share)));
}

/** Height of the floating dock. */
export const DOCK_HEIGHT = 64;

/** Distance from the screen's bottom edge to the dock: above the home indicator, never flush. */
export function dockBottom(bottomInset: number): number {
  return Math.max(12, Math.round(bottomInset * 0.7));
}

/** Bottom padding that lets scrolling content clear the dock on any device. */
export const DOCK_CLEARANCE = 132;

/** Height of a session capsule (live workout or paused draft) floating above the dock. */
export const CAPSULE_HEIGHT = 56;
/** Space between floating shell pieces. */
export const SHELL_GAP = 8;

/** Bottom padding a scrolling screen needs so its last row clears every floating shell piece. */
export function shellClearance(hasCapsule: boolean): number {
  return DOCK_CLEARANCE + (hasCapsule ? CAPSULE_HEIGHT + SHELL_GAP : 0);
}
