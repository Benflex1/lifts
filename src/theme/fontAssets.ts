import { fonts } from './fonts';

/**
 * Bundled font files keyed by the family names in `fonts.ts`. Imported only by
 * the app root (Metro resolves the asset requires); the theme itself stays
 * import-safe in Node tests.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- Metro asset requires */
export const fontAssets = {
  [fonts.display.medium]: require('../../assets/fonts/BarlowSemiCondensed-Medium.ttf'),
  [fonts.display.semibold]: require('../../assets/fonts/BarlowSemiCondensed-SemiBold.ttf'),
  [fonts.display.bold]: require('../../assets/fonts/BarlowSemiCondensed-Bold.ttf'),
};
/* eslint-enable @typescript-eslint/no-require-imports */
