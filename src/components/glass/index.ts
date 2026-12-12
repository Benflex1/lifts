/**
 * The glass kit: materials, bodies and the press motion shared by every
 * floating control. Glass marks what floats above content and what you touch;
 * content itself stays on solid slate.
 */
export { GlassSurface, type GlassSurfaceProps } from './GlassSurface';
export { GlassGroup, type GlassGroupProps } from './GlassGroup';
export { GlassPressable, type GlassPressableProps } from './GlassPressable';
export { TravelLens, type TravelLensProps } from './TravelLens';
export { lensFrame, type LensFrame } from './lens';
export { backgroundImage } from './backgroundImage';
export {
  GLASS_MATERIALS,
  resolveGlassMaterial,
  type GlassMaterial,
  type ResolvedGlass,
} from './materials';
export { useAccessibilityPrefs, type AccessibilityPrefs } from './useAccessibilityPrefs';
