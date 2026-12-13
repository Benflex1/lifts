import * as DocumentPicker from 'expo-document-picker';
import { readNativeFileAsString } from '../readNativeFile';
import { englishTranslate, type Translate } from '../../i18n';
import { UserMessageError } from '../invariant';

const MAX_CSV_SIZE_BYTES = 50 * 1024 * 1024; // 50 MiB

export async function pickCsvFile(
  t: Translate = englishTranslate,
): Promise<{ name: string; content: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  if (asset.size !== undefined && asset.size > MAX_CSV_SIZE_BYTES) {
    throw new UserMessageError(t('data.csvTooLarge'));
  }

  const content = await readNativeFileAsString(asset.uri, {
    maxSizeBytes: MAX_CSV_SIZE_BYTES,
    t,
  });

  return {
    name: asset.name || 'workout_data.csv',
    content,
  };
}
