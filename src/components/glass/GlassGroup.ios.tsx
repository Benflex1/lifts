import React from 'react';
import { View } from 'react-native';
import { GlassContainer } from 'expo-glass-effect';
import type { GlassGroupProps } from './GlassGroup';
import { SYSTEM_GLASS } from './GlassSurface.ios';

export type { GlassGroupProps } from './GlassGroup';

/** iOS 26+: glass bodies inside melt together as the system draws them. */
export function GlassGroup({ spacing, children, ...rest }: GlassGroupProps) {
  if (!SYSTEM_GLASS) return <View {...rest}>{children}</View>;
  return (
    <GlassContainer spacing={spacing} {...rest}>
      {children}
    </GlassContainer>
  );
}
