import { englishTranslate, type Translate } from '../i18n';

export function pausedWorkoutDialogTitle(t: Translate = englishTranslate): string {
  return t('logger.paused.dialogTitle');
}

export function pausedWorkoutDialogMessage(t: Translate = englishTranslate): string {
  return t('logger.paused.dialogMessage');
}

export function pausedWorkoutConfirmLabel(t: Translate = englishTranslate): string {
  return t('logger.paused.confirm');
}

export function pausedWorkoutModalTitle(t: Translate = englishTranslate): string {
  return t('logger.paused.modalTitle');
}

export function getPausedWorkoutCountLabel(count: number, t: Translate = englishTranslate): string {
  return t(count === 1 ? 'logger.paused.countLabel.one' : 'logger.paused.countLabel.other', {
    count,
  });
}

export function getPausedWorkoutModalSubtitle(
  count: number,
  t: Translate = englishTranslate,
): string {
  return t(count === 1 ? 'logger.paused.subtitle.one' : 'logger.paused.subtitle.other', { count });
}

/**
 * The name a new workout is created with: a given name, else its routine's name, else the
 * default in the language the person is using now. It is stored on the workout, so it does not
 * change when the language does.
 */
export function newWorkoutName(
  routineName: string | undefined,
  customName?: string,
  t: Translate = englishTranslate,
): string {
  return customName || (routineName ?? t('logger.quickWorkout'));
}
