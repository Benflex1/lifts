// iOS rest-timer notifications via expo-notifications. Android uses the local
// rest-alarm module (restNotifications.android.ts) so its build carries no Firebase.
import { restNotificationContent, type RestScheduleOptions } from './restNotificationContent';
import type { Translate } from '../i18n';
import { WORKOUT_REMINDER_ID_PREFIX } from '../workout/reminderConstants';

type NotificationsModule = typeof import('expo-notifications');

let handlerConfigured = false;
let permissionRequested = false;
let lastScheduledId: string | null = null;
let notificationsModule: NotificationsModule | null = null;
let notificationsModuleLoaded = false;
// Schedules and cancels run one after another in call order. Without this a cancel (or a newer
// schedule) could finish while an older schedule is still awaiting, and that older one would then
// leave a stray notification behind.
let pending: Promise<unknown> = Promise.resolve();

function serialized<T>(task: () => Promise<T>): Promise<T> {
  const run = pending.then(task, task);
  pending = run.catch(() => {
    // A failed task must not stall the ones queued after it.
  });
  return run;
}

function getNotificationsModule(): NotificationsModule | null {
  if (notificationsModuleLoaded) {
    return notificationsModule;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- lazily loaded so Node tests can stub expo-notifications
    notificationsModule = require('expo-notifications');
  } catch (error) {
    if ((globalThis as any).__DEV__) {
      console.warn('[restNotifications] Failed to load expo-notifications module:', error);
    }
    notificationsModule = null;
  }

  notificationsModuleLoaded = true;
  return notificationsModule;
}

export async function initRestNotifications(): Promise<void> {
  const Notifications = getNotificationsModule();
  if (!Notifications) {
    return;
  }

  if (!handlerConfigured) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    handlerConfigured = true;
  }

  if (!permissionRequested) {
    permissionRequested = true;
    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      if (existingStatus !== 'granted') {
        await Notifications.requestPermissionsAsync({
          ios: {
            allowAlert: true,
            allowBadge: true,
            allowSound: true,
          },
        });
      }
    } catch (e) {
      console.warn('Failed to request notification permissions:', e);
    }
  }
}

export function scheduleRestNotification(
  endsAtMs: number,
  exerciseName?: string,
  // The sound option only changes when the engine arms the notification; `t` words its content.
  options?: RestScheduleOptions,
): Promise<string | null> {
  return serialized(() => scheduleNow(endsAtMs, exerciseName, options?.t));
}

export function cancelRestNotification(): Promise<void> {
  return serialized(cancelNow);
}

async function scheduleNow(
  endsAtMs: number,
  exerciseName?: string,
  t?: Translate,
): Promise<string | null> {
  const Notifications = getNotificationsModule();
  if (!Notifications) {
    return null;
  }

  await initRestNotifications();
  await cancelNow();

  const now = Date.now();
  const diffMs = endsAtMs - now;
  if (diffMs <= 1000) {
    return null;
  }

  try {
    const { title, body } = restNotificationContent(exerciseName, t);

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(endsAtMs),
      },
    });

    lastScheduledId = id;
    return id;
  } catch (e) {
    console.warn('Failed to schedule rest notification:', e);
    return null;
  }
}

async function cancelNow(): Promise<void> {
  const Notifications = getNotificationsModule();
  if (!Notifications) {
    lastScheduledId = null;
    return;
  }

  try {
    if (lastScheduledId) {
      await Notifications.cancelScheduledNotificationAsync(lastScheduledId).catch(() => {
        // Best-effort cancel: the notification may already be delivered or cleared.
      });
      lastScheduledId = null;
    }
    // A sweep for strays, leaving the workout reminders (scheduled days ahead) alone.
    const pendingRequests = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
    await Promise.all(
      pendingRequests
        .filter(request => !request.identifier.startsWith(WORKOUT_REMINDER_ID_PREFIX))
        .map(request =>
          Notifications.cancelScheduledNotificationAsync(request.identifier).catch(() => {
            // Best-effort cancel: see above.
          }),
        ),
    );
    await Notifications.dismissAllNotificationsAsync().catch(() => {
      // Best-effort cancel: see above.
    });
  } catch (e) {
    console.warn('Failed to cancel rest notification:', e);
  }
}

// Only Android has a native rest cue (see restNotifications.android.ts); here the app buzzes.
export function isRestCueNative(): boolean {
  return false;
}
