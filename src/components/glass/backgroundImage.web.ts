import type { ViewStyle } from 'react-native';

/** Web: the gradient is a plain CSS `background-image`. */
export function backgroundImage(gradient: string | null): ViewStyle {
  return gradient ? ({ backgroundImage: gradient } as ViewStyle) : {};
}
