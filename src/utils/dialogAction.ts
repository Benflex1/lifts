import { englishTranslate, type Translate } from '../i18n';
import { failureText } from './invariant';

/** Minimal shape of a dialog action needed to resolve its failure message. */
export interface DialogActionDescriptor {
  label: string;
  errorMessage?: string;
}

/**
 * Chooses the message shown when a dialog action rejects. Action-specific copy
 * wins; otherwise a translated generic sentence, with the thrown error (if it says
 * anything) beneath it as detail.
 */
export function getDialogActionErrorMessage(
  error: unknown,
  action: DialogActionDescriptor,
  t: Translate = englishTranslate,
): string {
  if (action.errorMessage) return action.errorMessage;
  const headline = t('dialogs.actionFailed');
  if (error instanceof Error && error.message) return failureText(error, headline);
  if (typeof error === 'string' && error.trim()) return failureText(error, headline);
  return headline;
}
