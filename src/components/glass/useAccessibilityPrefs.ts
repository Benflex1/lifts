import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

export interface AccessibilityPrefs {
  /** Springs settle at once; only fades remain. */
  reduceMotion: boolean;
  /** Glass draws opaque (iOS setting; false elsewhere). */
  reduceTransparency: boolean;
}

/**
 * One app-wide subscription to the system's motion and transparency settings,
 * shared by every glass surface instead of one listener per instance.
 */
let current: AccessibilityPrefs = { reduceMotion: false, reduceTransparency: false };
const listeners = new Set<() => void>();
let started = false;

function update(patch: Partial<AccessibilityPrefs>) {
  const next = { ...current, ...patch };
  if (
    next.reduceMotion === current.reduceMotion &&
    next.reduceTransparency === current.reduceTransparency
  ) {
    return;
  }
  current = next;
  listeners.forEach(listener => listener());
}

function watch(
  query: (() => Promise<boolean>) | undefined,
  event: 'reduceMotionChanged' | 'reduceTransparencyChanged',
  key: keyof AccessibilityPrefs,
) {
  try {
    query?.()
      .then(value => update({ [key]: Boolean(value) }))
      .catch(() => {
        // Intentional: an unsupported query keeps the default.
      });
    AccessibilityInfo.addEventListener?.(event, (value: boolean) =>
      update({ [key]: Boolean(value) }),
    );
  } catch {
    // Intentional: platforms without the setting keep the default.
  }
}

function start() {
  if (started) return;
  started = true;
  const info = AccessibilityInfo as Partial<typeof AccessibilityInfo> | undefined;
  if (!info) return;
  watch(info.isReduceMotionEnabled?.bind(info), 'reduceMotionChanged', 'reduceMotion');
  watch(
    info.isReduceTransparencyEnabled?.bind(info),
    'reduceTransparencyChanged',
    'reduceTransparency',
  );
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const snapshot = () => current;

export function useAccessibilityPrefs(): AccessibilityPrefs {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
