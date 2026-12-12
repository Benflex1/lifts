/**
 * Family names of the bundled display face (Barlow Semi Condensed, OFL).
 *
 * Names only, so the theme stays import-safe in Node; the font files are
 * registered at startup by `fontAssets.ts`. Each weight is its own family, so
 * styles using these names must not also set `fontWeight` (Android would
 * synthesise a fake bold, iOS would look for a face that does not exist).
 */
export const fonts = {
  display: {
    medium: 'LiftsDisplay-Medium',
    semibold: 'LiftsDisplay-SemiBold',
    bold: 'LiftsDisplay-Bold',
  },
} as const;
