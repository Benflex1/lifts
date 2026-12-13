import { computeRemaining } from './timer';
import type { MessageKey } from '../i18n/catalog';

/** A running rest countdown. `endsAt` is wall-clock epoch ms, so it survives backgrounding. */
export interface RestCountdown {
  endsAt: number;
  totalSeconds: number;
  exerciseName?: string;
}

export type RestAlarmAction =
  { kind: 'arm'; endsAt: number; exerciseName?: string } | { kind: 'cancel' } | { kind: 'none' };

/**
 * Moves a running rest by `deltaSeconds`, keeping `totalSeconds` in step so the progress bar
 * does not jump back. Returns null when no time is left after the change.
 */
export function shiftRestCountdown(
  countdown: RestCountdown,
  deltaSeconds: number,
  now: number,
): RestCountdown | null {
  const endsAt = countdown.endsAt + deltaSeconds * 1000;
  if (computeRemaining(endsAt, now) <= 0) return null;
  return { ...countdown, endsAt, totalSeconds: Math.max(1, countdown.totalSeconds + deltaSeconds) };
}

/**
 * The OS rest alarm follows app visibility. While the app is on screen the in-app countdown
 * alerts the user, so the alarm is armed only as the app goes to the background and cancelled
 * when it returns. Arming at the start would also post a second alert over the open app; that is
 * accepted only for the iOS rest-end sound, where the notification is the sound.
 *
 * With `alwaysArmed` (the rest-end sound on iOS) the alarm is armed for the whole rest instead, so
 * returning to the app must not cancel it.
 */
export function restAlarmForAppState(
  nextState: string,
  countdown: RestCountdown | null,
  now: number,
  options?: { alwaysArmed?: boolean },
): RestAlarmAction {
  if (nextState === 'active') return options?.alwaysArmed ? { kind: 'none' } : { kind: 'cancel' };
  if (nextState === 'background' && countdown && computeRemaining(countdown.endsAt, now) > 0) {
    return { kind: 'arm', endsAt: countdown.endsAt, exerciseName: countdown.exerciseName };
  }
  return { kind: 'none' };
}

export interface RestArmingPolicy {
  /** Arm the OS alarm when a rest starts or changes, instead of waiting for backgrounding. */
  armAtRestStart: boolean;
  /** Keep the alarm armed when the app returns to the foreground (see restAlarmForAppState). */
  alwaysArmed: boolean;
  /** Passed to scheduleRestNotification as `{ sound }`. */
  sound: boolean;
}

/**
 * Android's native cue is armed for every rest and carries the sound flag. iOS arms at rest start
 * only for the rest-end sound, so the notification sounds in the foreground too. Web never arms
 * early: a notification would pop up over the open page, and a tone plays in the page instead.
 */
export function restArmingPolicy(input: {
  cueNative: boolean;
  soundEnabled: boolean;
  os: string;
}): RestArmingPolicy {
  if (input.cueNative) {
    return { armAtRestStart: true, alwaysArmed: false, sound: input.soundEnabled };
  }
  const iosSound = input.os === 'ios' && input.soundEnabled;
  return { armAtRestStart: iosSound, alwaysArmed: iosSound, sound: iosSound };
}

/**
 * What to do when a rest reaches zero in the app: the finish buzz, and the web tone when the sound
 * is on. Nothing on resume (long after the end), in the background, twice, or where the native cue
 * plays it.
 */
export function restFinishFeedback(input: {
  soundEnabled: boolean;
  alreadyFinished: boolean;
  expiredRecently: boolean;
  foreground: boolean;
  cueNative: boolean;
}): { buzz: boolean; tone: boolean } {
  const buzz =
    !input.alreadyFinished && input.expiredRecently && input.foreground && !input.cueNative;
  return { buzz, tone: buzz && input.soundEnabled };
}

/**
 * The rest-end sound works differently per platform, so its settings subtitle does too: Android's
 * native cue beeps the countdown, iOS plays the notification sound, the web plays a tone in the page.
 */
export function restSoundSubtitleKey(platform: string): MessageKey {
  if (platform === 'ios') return 'settings.restSoundSubtitleIos';
  if (platform === 'web') return 'settings.restSoundSubtitleWeb';
  return 'settings.restSoundSubtitleAndroid';
}
