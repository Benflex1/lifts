/** Downloads `contents` as a file through a temporary anchor. */
export async function saveTextFile(
  filename: string,
  mimeType: string,
  contents: string,
): Promise<void> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('Browser file downloads are unavailable');
  }
  const blob = new Blob([contents], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
