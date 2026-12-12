import React from 'react';
import { View, type ViewProps } from 'react-native';

export interface GlassGroupProps extends ViewProps {
  /** Distance at which glass bodies inside start to melt together (iOS 26 system glass). */
  spacing?: number;
}

/**
 * Holds glass bodies that belong together, such as the dock and the live
 * session capsule. On iOS 26 the system melts them into one shape
 * (`GlassGroup.ios.tsx`); elsewhere it is a plain container.
 */
export function GlassGroup({ spacing: _spacing, children, ...rest }: GlassGroupProps) {
  return <View {...rest}>{children}</View>;
}
