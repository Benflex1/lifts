/** Share of the rest still to run, for the draining ring: 1 at the start, 0 at the end. */
export function restRingFraction(remainingSeconds: number, totalSeconds: number): number {
  if (totalSeconds <= 0) return remainingSeconds > 0 ? 1 : 0;
  return Math.min(1, Math.max(0, remainingSeconds / totalSeconds));
}

/** The last three seconds of rest: the capsule turns amber as a get-ready cue. */
export function isRestWarning(remainingSeconds: number): boolean {
  return remainingSeconds > 0 && remainingSeconds <= 3;
}

/** Diameter of the draining ring, the tallest item of the capsule's main row. */
export const REST_RING_SIZE = 52;
/** Vertical padding inside the rest capsule. */
export const REST_OVERLAY_PADDING_VERTICAL = 10;
/** The "Next" row under the countdown: its top margin, top padding and one 13 pt text line. */
export const REST_OVERLAY_NEXT_UP_HEIGHT = 10 + 10 + 18;
/** Space kept between the rest capsule and a toast stacked above it. */
export const REST_OVERLAY_GAP = 12;

/** On-screen height of the rest capsule, with or without its "Next" row. */
export function restOverlayHeight(hasNextUp: boolean): number {
  return (
    REST_RING_SIZE +
    2 * REST_OVERLAY_PADDING_VERTICAL +
    (hasNextUp ? REST_OVERLAY_NEXT_UP_HEIGHT : 0)
  );
}
