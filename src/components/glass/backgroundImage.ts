import type { ViewStyle } from 'react-native';

/**
 * A CSS gradient as a view background. React Native draws it natively through
 * `experimental_backgroundImage`; the web variant maps it to `backgroundImage`.
 * See docs/platform-dispatch.md.
 */
export function backgroundImage(gradient: string | null): ViewStyle {
  return gradient ? { experimental_backgroundImage: gradient } : {};
}
