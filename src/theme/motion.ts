/**
 * Spring presets for the glass motion system.
 *
 * The constants are the reference kit's (bilalgursen/liquid-glass, MIT), given
 * there as angular frequency ω and damping ratio ζ, and converted here to the
 * physical parameters `Animated.spring` takes: with mass 1, stiffness = ω² and
 * damping = 2ζω.
 */

export interface SpringPhysics {
  stiffness: number;
  damping: number;
  mass: 1;
}

export function springConfig(omega: number, zeta: number): SpringPhysics {
  return {
    stiffness: Math.round(omega * omega * 1000) / 1000,
    damping: Math.round(2 * zeta * omega * 1000) / 1000,
    mass: 1,
  };
}

export const springs = {
  /** Glass swelling under a finger and settling back. */
  press: springConfig(16, 0.6),
  /** A selection lens travelling between options. */
  travel: springConfig(14, 0.75),
  /** A lens following a finger. */
  drag: springConfig(40, 1),
  /** A bead or toast popping into place. */
  pop: springConfig(20, 0.45),
  /** A sheet rising and settling. */
  sheet: springConfig(15, 0.9),
} as const;

/** How much a pressed glass control grows, by size class. */
export const swell = {
  small: 1.08,
  medium: 1.04,
  large: 1.02,
} as const;

/** Short fades that accompany springs (ms). */
export const durations = {
  fast: 140,
  base: 200,
} as const;
