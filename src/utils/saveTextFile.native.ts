/** Writes `contents` to the cache directory and opens the share sheet for the file. */
export async function saveTextFile(
  filename: string,
  mimeType: string,
  contents: string,
): Promise<void> {
  const FileSystem = await import('expo-file-system/legacy');
  const Sharing = await import('expo-sharing');
  const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!baseDir) {
    throw new Error('Storage is unavailable on this device');
  }
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('File sharing is unavailable on this device');
  }
  const cacheDir = baseDir.endsWith('/') ? baseDir : `${baseDir}/`;
  const uri = `${cacheDir}${filename}`;
  await FileSystem.writeAsStringAsync(uri, contents, { encoding: FileSystem.EncodingType.UTF8 });
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: filename });
}
