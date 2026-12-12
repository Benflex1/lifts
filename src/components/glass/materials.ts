/**
 * Glass materials of the Obsidian identity.
 *
 * Glass is drawn as an object, not a filter: its body is a tint, and its light
 * comes from the bevel — a rim lit from the upper left with a fainter echo on
 * the lower right, a soft fresnel glow inside the edge and a top sheen. Where a
 * platform blurs and bends the backdrop (web, iOS system glass) the tint can be
 * thin; where nothing does (Android), it is denser so content passing beneath
 * stays quiet.
 */

export type GlassMaterial = 'regular' | 'clear' | 'chalk' | 'live';

export const GLASS_MATERIALS: readonly GlassMaterial[] = ['regular', 'clear', 'chalk', 'live'];

export interface GlassMaterialOptions {
  /** The user asked for less transparency: draw the body opaque. */
  reduceTransparency: boolean;
  /** The platform blurs and bends what lies behind the glass. */
  backdrop: boolean;
  /** Cast the outer lift shadow (default true; off for glass nested inside glass). */
  lift?: boolean;
}

export interface ResolvedGlass {
  /** 8-digit hex body tint. */
  backgroundColor: string;
  /** Hairline edge, the rim's fallback where inset shadows are not drawn. */
  borderColor: string;
  /** Rim light, echo, fresnel and lift, as a CSS box-shadow list. */
  boxShadow: string;
  /** Top reflection, as a CSS gradient, or null for none. */
  sheen: string | null;
}

interface MaterialSpec {
  tint: string;
  alphaBackdrop: number;
  alphaSolid: number;
  opaque: string;
  border: string;
  rim: string;
  sheen: string | null;
  lift: string;
}

const alphaHex = (alpha: number) =>
  Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();

const SPECS: Record<GlassMaterial, MaterialSpec> = {
  regular: {
    tint: '#1C1C20',
    alphaBackdrop: 0.58,
    alphaSolid: 0.9,
    opaque: '#1C1C20',
    border: '#FFFFFF17',
    rim: [
      'inset 1px 1px 0 0 rgba(255, 255, 255, 0.2)',
      'inset -1px -1px 0 0 rgba(255, 255, 255, 0.06)',
      'inset 0 0 18px 0 rgba(255, 255, 255, 0.035)',
    ].join(', '),
    sheen:
      'linear-gradient(180deg, rgba(255, 255, 255, 0.075) 0%, rgba(255, 255, 255, 0.015) 45%, rgba(255, 255, 255, 0) 70%, rgba(255, 255, 255, 0.025) 100%)',
    lift: '0 12px 32px -8px rgba(0, 0, 0, 0.7)',
  },
  clear: {
    tint: '#FFFFFF',
    alphaBackdrop: 0.06,
    alphaSolid: 0.085,
    opaque: '#242428',
    border: '#FFFFFF1F',
    rim: [
      'inset 1px 1px 0 0 rgba(255, 255, 255, 0.3)',
      'inset -1px -1px 0 0 rgba(255, 255, 255, 0.09)',
      'inset 0 0 12px 0 rgba(255, 255, 255, 0.05)',
    ].join(', '),
    sheen:
      'linear-gradient(180deg, rgba(255, 255, 255, 0.09) 0%, rgba(255, 255, 255, 0) 55%, rgba(255, 255, 255, 0.03) 100%)',
    lift: '0 6px 18px -6px rgba(0, 0, 0, 0.55)',
  },
  chalk: {
    tint: '#F5F5F2',
    alphaBackdrop: 0.94,
    alphaSolid: 1,
    opaque: '#F5F5F2',
    border: '#FFFFFF66',
    rim: [
      'inset 1px 1px 0 0 rgba(255, 255, 255, 0.95)',
      'inset -1px -1px 0 0 rgba(0, 0, 0, 0.14)',
      'inset 0 -10px 18px -10px rgba(0, 0, 0, 0.22)',
    ].join(', '),
    sheen:
      'linear-gradient(180deg, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0) 48%, rgba(0, 0, 0, 0.05) 100%)',
    lift: '0 8px 22px -10px rgba(0, 0, 0, 0.6)',
  },
  live: {
    tint: '#78C2FF',
    alphaBackdrop: 0.16,
    alphaSolid: 0.2,
    opaque: '#13283A',
    border: '#78C2FF40',
    rim: [
      'inset 1px 1px 0 0 rgba(170, 218, 255, 0.45)',
      'inset -1px -1px 0 0 rgba(120, 194, 255, 0.14)',
      'inset 0 0 16px 0 rgba(120, 194, 255, 0.1)',
    ].join(', '),
    sheen: 'linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0) 55%)',
    lift: '0 10px 28px -8px rgba(0, 0, 0, 0.65)',
  },
};

export function resolveGlassMaterial(
  material: GlassMaterial,
  { reduceTransparency, backdrop, lift = true }: GlassMaterialOptions,
): ResolvedGlass {
  const spec = SPECS[material];
  const backgroundColor = reduceTransparency
    ? `${spec.opaque}FF`
    : `${spec.tint}${alphaHex(backdrop ? spec.alphaBackdrop : spec.alphaSolid)}`;
  return {
    backgroundColor,
    borderColor: spec.border,
    boxShadow: lift ? `${spec.rim}, ${spec.lift}` : spec.rim,
    sheen: spec.sheen,
  };
}
