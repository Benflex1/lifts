import { Share } from 'react-native';

export type ShareTextResult = 'shared' | 'copied' | 'unavailable';

/** Native entry point; Metro resolves shareText.web.ts on web. See docs/platform-dispatch.md. */
export async function shareText(text: string): Promise<ShareTextResult> {
  try {
    await Share.share({ message: text });
    // A dismissed sheet resolves normally, so it counts as shared.
    return 'shared';
  } catch {
    return 'unavailable';
  }
}
