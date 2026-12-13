import { Share } from 'react-native';
import type { ShareTextResult } from './shareText.web';

export type { ShareTextResult } from './shareText.web';

/** Opens the system share sheet with `text`. */
export async function shareText(text: string): Promise<ShareTextResult> {
  try {
    await Share.share({ message: text });
    // A dismissed sheet resolves normally, so it counts as shared.
    return 'shared';
  } catch {
    return 'unavailable';
  }
}
