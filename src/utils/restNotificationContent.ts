import { englishTranslate, type Translate } from '../i18n';

/** Options of `scheduleRestNotification`; `t` is the translator for the notification text. */
export interface RestScheduleOptions {
  sound: boolean;
  t?: Translate;
}

export function restNotificationContent(
  exerciseName?: string,
  t: Translate = englishTranslate,
): { title: string; body: string } {
  return {
    title: t('rest.notification.title'),
    body: exerciseName
      ? t('rest.notification.bodyExercise', { exercise: exerciseName })
      : t('rest.notification.body'),
  };
}
