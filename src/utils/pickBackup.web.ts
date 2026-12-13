import { MAX_BACKUP_SIZE_BYTES } from './backup';
import { englishTranslate, type Translate } from '../i18n';
import { UserMessageError } from './invariant';

export async function pickBackupJson(t: Translate = englishTranslate): Promise<string | null> {
  if (typeof document === 'undefined') return null;

  return new Promise<string | null>((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';

    let resolved = false;

    input.onchange = async () => {
      resolved = true;
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }

      if (file.size > MAX_BACKUP_SIZE_BYTES) {
        reject(new UserMessageError(t('data.backupTooLarge')));
        return;
      }

      try {
        const text = await file.text();
        resolve(text);
      } catch (e) {
        reject(e);
      }
    };

    window.addEventListener(
      'focus',
      () => {
        setTimeout(() => {
          if (!resolved && (!input.files || input.files.length === 0)) {
            resolve(null);
          }
        }, 500);
      },
      { once: true },
    );

    input.click();
  });
}
