/** Share of the rest still to run, for the draining ring: 1 at the start, 0 at the end. */
export function restRingFraction(remainingSeconds: number, totalSeconds: number): number {
  if (totalSeconds <= 0) return remainingSeconds > 0 ? 1 : 0;
  return Math.min(1, Math.max(0, remainingSeconds / totalSeconds));
}

/** The last three seconds of rest: the capsule turns amber as a get-ready cue. */
export function isRestWarning(remainingSeconds: number): boolean {
  return remainingSeconds > 0 && remainingSeconds <= 3;
}
