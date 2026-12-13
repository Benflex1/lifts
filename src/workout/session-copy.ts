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
