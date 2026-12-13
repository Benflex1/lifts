import { restNotificationContent, type RestScheduleOptions } from './restNotificationContent';

let lastWebTimer: ReturnType<typeof setTimeout> | null = null;

export async function initRestNotifications(): Promise<void> {
  if (
    typeof window !== 'undefined' &&
    'Notification' in window && // i18n-ignore: DOM API property name, not shown
    Notification.permission === 'default'
  ) {
    try {
      await Notification.requestPermission();
    } catch {
      // Intentional: the in-app timer remains the fallback when permission cannot be requested.
    }
  }
}

export async function scheduleRestNotification(
  endsAtMs: number,
  exerciseName?: string,
  options?: RestScheduleOptions,
): Promise<string | null> {
  await cancelRestNotification();
  const diffMs = endsAtMs - Date.now();
  if (diffMs <= 1000) return null;

  if (
    typeof window !== 'undefined' &&
    'Notification' in window && // i18n-ignore: DOM API property name, not shown
    Notification.permission === 'granted'
  ) {
    lastWebTimer = setTimeout(() => {
      try {
        const { title, body } = restNotificationContent(exerciseName, options?.t);
        new Notification(title, { body, icon: '/favicon.png' });
      } catch {
        // Intentional: a blocked or unsupported notification must not break the timer.
      }
    }, diffMs);
    return 'web-timer';
  }
  return null;
}

export async function cancelRestNotification(): Promise<void> {
  if (lastWebTimer) {
    clearTimeout(lastWebTimer);
    lastWebTimer = null;
  }
}

// Only Android has a native rest cue (see restNotifications.android.ts); here the app buzzes.
export function isRestCueNative(): boolean {
  return false;
}
