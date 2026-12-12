import React from 'react';
import { StyleSheet, View } from 'react-native';
import { backgroundImage } from './glass/backgroundImage';

/**
 * A short fall to black behind the floating dock, so rows scrolling beneath the
 * glass dim before they reach it instead of colliding with its edge. It takes
 * no touches.
 */
export function ScrollEdgeFade({ height }: { height: number }) {
  return <View style={[styles.fade, { height }, FADE]} />;
}

const FADE = backgroundImage(
  'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.55) 45%, rgba(0,0,0,0.92) 100%)',
);

const styles = StyleSheet.create({
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    pointerEvents: 'none',
  },
});
