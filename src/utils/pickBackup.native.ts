import * as DocumentPicker from 'expo-document-picker';
import { MAX_BACKUP_SIZE_BYTES } from './backup';
import { readNativeFileAsString } from './readNativeFile';
import { englishTranslate, type Translate } from '../i18n';
import { UserMessageError } from './invariant';

export async function pickBackupJson(t: Translate = englishTranslate): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/json', '*/*'],
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  if (asset.size !== undefined && asset.size > MAX_BACKUP_SIZE_BYTES) {
    throw new UserMessageError(t('data.backupTooLarge'));
  }

  const content = await readNativeFileAsString(asset.uri, {
    maxSizeBytes: MAX_BACKUP_SIZE_BYTES,
    t,
  });

  return content;
}
