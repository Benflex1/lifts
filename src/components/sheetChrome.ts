/**
 * Shared chrome for sheets, dialogs and menus.
 *
 * A sheet is regular glass: the same tint, rim light and top sheen as the
 * dock, drawn statically so every modal keeps its own layout and only takes
 * its material from here. Its body is opaque: a sheet holds rows and forms,
 * and the scrim already hides the screen, so nothing behind should ghost
 * through. The rim, fresnel and sheen carry the glass.
 */
import type { TextStyle, ViewStyle } from 'react-native';
import { colors, radii, spacing, type } from '../theme';
import { backgroundImage } from './glass/backgroundImage';
import { resolveGlassMaterial } from './glass/materials';

const glass = resolveGlassMaterial('regular', { reduceTransparency: true, backdrop: false });

const body = {
  backgroundColor: glass.backgroundColor,
  borderWidth: 1,
  borderColor: glass.borderColor,
  boxShadow: glass.boxShadow,
  ...backgroundImage(glass.sheen),
} satisfies ViewStyle;

export const sheetChrome = {
  /** Fills the modal and dims what lies behind it. */
  scrim: { flex: 1, backgroundColor: colors.overlay },
  /** A sheet rising from the bottom edge. */
  sheet: {
    ...body,
    borderTopLeftRadius: radii.xxl,
    borderTopRightRadius: radii.xxl,
    borderBottomWidth: 0,
  },
  /** A card floating in the middle of the screen. */
  dialog: { ...body, borderRadius: radii.xxl },
  /** Grabber at the top of a sheet that can be dragged. */
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: `${colors.white}2E`,
    marginBottom: spacing.md,
  },
  /** Sheet and dialog titles, in the condensed display face. */
  title: { ...type.title } satisfies TextStyle,
} as const satisfies Record<string, ViewStyle | TextStyle>;
