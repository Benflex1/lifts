import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { resolveGlassMaterial, type GlassMaterial } from './materials';
import { backgroundImage } from './backgroundImage';
import { useAccessibilityPrefs } from './useAccessibilityPrefs';

export interface GlassSurfaceProps extends ViewProps {
  material?: GlassMaterial;
  /** Corner radius; glass is always rounded. */
  radius?: number;
  /** Let system glass respond to touches itself (iOS 26). */
  interactive?: boolean;
  /** Bend what passes behind the rim (web, Chromium). For glass floating over moving content. */
  lens?: boolean;
  /** No outer lift shadow: for glass sitting inside other glass. */
  flat?: boolean;
  ref?: React.Ref<View>;
}

export interface OpticalGlassProps extends GlassSurfaceProps {
  /** The platform blurs the backdrop behind this surface, so its tint can be thinner. */
  backdrop?: boolean;
}

/**
 * Glass drawn from light alone: a tinted body, a rim lit from the upper left
 * with a lower-right echo, a fresnel glow inside the edge and a top sheen.
 * Every platform uses it where system glass is unavailable; all of it is static
 * native styling, so it costs nothing per frame.
 */
export function OpticalGlass({
  material = 'regular',
  radius = 22,
  interactive: _interactive,
  lens: _lens,
  flat = false,
  backdrop = false,
  style,
  children,
  ref,
  ...rest
}: OpticalGlassProps) {
  const { reduceTransparency } = useAccessibilityPrefs();
  const glass = resolveGlassMaterial(material, { reduceTransparency, backdrop, lift: !flat });
  return (
    <View
      ref={ref}
      {...rest}
      style={[
        {
          borderRadius: radius,
          backgroundColor: glass.backgroundColor,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: glass.borderColor,
          boxShadow: glass.boxShadow,
        },
        backgroundImage(glass.sheen),
        style,
      ]}
    >
      {children}
    </View>
  );
}
