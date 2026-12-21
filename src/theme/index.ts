/**
 * Lifts design tokens — the "Obsidian" identity.
 *
 * A true-black canvas, solid slate surfaces for content, glass for what floats
 * above it, chalk-white ink and condensed display numerals. Colour carries
 * meaning only: Arc (`live`) marks anything running, gold marks records, red
 * marks destructive actions. Everything else is monochrome.
 *
 * Colors are plain 6-digit hex strings so callers can append a 2-digit alpha
 * suffix (e.g. `colors.primary + '26'`) for tinted fills.
 */

import { fonts } from './fonts';

export { fonts } from './fonts';

export const colors = {
  // Canvas and solid surfaces, darkest to lightest. Content sits on slate; glass floats above.
  bg: '#000000',
  surfaceSunken: '#09090A',
  surface: '#111113',
  surfaceAlt: '#18181B',
  surfaceHigh: '#202024',
  control: '#2A2A2F',

  // Hairlines
  border: '#1C1C20',
  borderStrong: '#2A2A30',

  // Ink
  text: '#F5F5F2', // i18n-ignore: colour token
  textSoft: '#DCDCD8',
  textSecondary: '#A1A1A6',
  textMuted: '#808086',
  textFaint: '#4C4C52',
  white: '#FFFFFF',
  black: '#000000',
  onPrimary: '#000000',
  onAccent: '#000000',

  // Primary action: chalk. Primary buttons are chalk glass with black text.
  primary: '#F5F5F2',
  primaryPressed: '#D6D6D2',
  primaryLight: '#FFFFFF',
  primarySoft: '#1F1F21',

  // Arc: the one chromatic accent, reserved for live state (session, rest, progress).
  live: '#78C2FF',
  liveSoft: '#0D2233',

  // Semantic accents
  success: '#5BD99B',
  successLight: '#A6F0C8',
  successSoft: '#0D2A1E',

  warning: '#F5B544',
  gold: '#F2C14E',
  goldLight: '#F8DE95',
  warningSoft: '#2A200E',
  /** Hairline around amber notices: warning at 30% over warningSoft. */
  warningBorder: '#674D1E',
  /** Hairline around gold record panels: gold at 30% over warningSoft. */
  goldBorder: '#665021',

  danger: '#FF5F57',
  dangerLight: '#FFA8A3',
  dangerSoft: '#2C1211',

  purple: '#A994FF',
  purpleLight: '#CFC4FF',
  purpleSoft: '#1C1730',
  purpleBorder: '#4A3D8C',

  overlay: 'rgba(0, 0, 0, 0.72)',
} as const;

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

/**
 * Slate: the solid surface for content (cards, rows, wells). Never glass; a
 * hairline edge and a single lit pixel along the top give it its cut.
 */
export const slate = {
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.border,
  boxShadow: 'inset 0 1px 0 0 rgba(255, 255, 255, 0.05)',
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  xxl: 30,
  pill: 999,
} as const;

const TABULAR: 'tabular-nums'[] = ['tabular-nums'];

/**
 * Type scale. Display styles use the bundled condensed face and set no
 * fontWeight (the weight is the font file); text styles use the system face.
 */
export const type = {
  display: {
    fontFamily: fonts.display.bold,
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -0.4,
    fontVariant: TABULAR,
    color: colors.text,
  },
  largeTitle: {
    fontFamily: fonts.display.bold,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.2,
    color: colors.text,
  },
  title: {
    fontFamily: fonts.display.semibold,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.1,
    color: colors.text,
  },
  headline: { fontSize: 17, fontWeight: '600' as const, letterSpacing: -0.2, color: colors.text },
  body: { fontSize: 15, fontWeight: '400' as const, color: colors.text },
  subhead: { fontSize: 13, fontWeight: '500' as const, color: colors.textSecondary },
  caption: { fontSize: 12, fontWeight: '500' as const, color: colors.textMuted },
  /** Small sentence-case label (column headers, field names). */
  label: { fontSize: 12, fontWeight: '600' as const, color: colors.textMuted },
  /** Kept for existing callers; now a quiet sentence-case label rather than tracked caps. */
  overline: { fontSize: 12, fontWeight: '600' as const, color: colors.textMuted },
  /** Numerals that matter: weights, reps, timers, stats. Size is set at the call site. */
  number: {
    fontFamily: fonts.display.semibold,
    fontVariant: TABULAR,
    color: colors.text,
  },
} as const;

/** Top padding for screen headers when a safe-area inset is unavailable. */
export const HEADER_TOP_FALLBACK = 54;
