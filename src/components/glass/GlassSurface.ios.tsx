import React from 'react';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { GlassMaterial } from './materials';
import { OpticalGlass, type GlassSurfaceProps } from './OpticalGlass';
import { useAccessibilityPrefs } from './useAccessibilityPrefs';

export type { GlassSurfaceProps } from './OpticalGlass';

function detectSystemGlass(): boolean {
  try {
    // Some iOS 26 betas report the design without the API; both must hold (expo/expo#40911).
    return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
}

/** True when iOS draws Liquid Glass itself (iOS 26+). */
export const SYSTEM_GLASS = detectSystemGlass();

const SYSTEM_TINTS: Record<GlassMaterial, string | undefined> = {
  regular: undefined,
  clear: undefined,
  chalk: 'rgba(245, 245, 242, 0.92)',
  live: 'rgba(120, 194, 255, 0.32)',
};

/**
 * iOS: system Liquid Glass on iOS 26+, unless the user reduced transparency;
 * the optical material otherwise.
 */
export function GlassSurface({
  material = 'regular',
  radius = 22,
  interactive = false,
  lens: _lens,
  flat: _flat,
  style,
  children,
  ref,
  ...rest
}: GlassSurfaceProps) {
  const { reduceTransparency } = useAccessibilityPrefs();
  if (!SYSTEM_GLASS || reduceTransparency) {
    return (
      <OpticalGlass
        material={material}
        radius={radius}
        flat={_flat}
        style={style}
        ref={ref}
        {...rest}
      >
        {children}
      </OpticalGlass>
    );
  }
  return (
    <GlassView
      ref={ref}
      {...rest}
      glassEffectStyle={material === 'clear' ? 'clear' : 'regular'}
      tintColor={SYSTEM_TINTS[material]}
      isInteractive={interactive}
      colorScheme="dark"
      style={[{ borderRadius: radius }, style]}
    >
      {children}
    </GlassView>
  );
}
