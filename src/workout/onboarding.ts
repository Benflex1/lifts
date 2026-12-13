/**
 * Welcome flow rules. The flag lives in the settings table and is device-local (never in a backup,
 * see `src/utils/settings.ts`), so a restore on a fresh install does not hide the flow by itself.
 */
export const ONBOARDING_COMPLETED_KEY = 'onboarding_completed';

export interface OnboardingInput {
  /** The stored flag; `null` when it was never written. */
  completedFlag: string | null;
  /** Completed workouts already in the store. */
  workoutCount: number;
  /** Paused drafts the recovery UI offers. */
  draftCount: number;
}

export type OnboardingDecision = 'show' | 'mark-completed' | 'none';

/**
 * What to do at launch: show the flow on a fresh install, only write the flag for an install that
 * already has workouts, and leave everything alone otherwise (a draft means the person is mid-use).
 */
export function decideOnboarding(input: OnboardingInput): OnboardingDecision {
  if (input.completedFlag !== null) return 'none';
  if (input.workoutCount > 0) return 'mark-completed';
  if (input.draftCount > 0) return 'none';
  return 'show';
}

export function shouldShowOnboarding(input: OnboardingInput): boolean {
  return decideOnboarding(input) === 'show';
}

/** Default rest choices of the flow, in seconds; 0 is the value Settings uses for off. */
export const ONBOARDING_REST_CHOICES = [0, 90, 120, 180] as const;
