import React from 'react';
import { OpticalGlass, type GlassSurfaceProps } from './OpticalGlass';

export type { GlassSurfaceProps } from './OpticalGlass';

/**
 * A body of glass. Android and the Node test entry draw the optical material;
 * iOS 26+ uses system Liquid Glass (`GlassSurface.ios.tsx`) and the web adds a
 * blurred, refracting backdrop (`GlassSurface.web.tsx`). See
 * docs/platform-dispatch.md.
 */
export function GlassSurface(props: GlassSurfaceProps) {
  return <OpticalGlass {...props} />;
}
