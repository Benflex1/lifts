import React from 'react';
import { StyleSheet, View } from 'react-native';
import { backgroundImage } from './glass/backgroundImage';

/**
 * A short fall to black at a screen edge behind floating glass (the dock, the
 * logger's header), so rows scrolling beneath dim before they reach it instead
 * of colliding with its edge. It takes no touches.
 */
export function ScrollEdgeFade({
  height,
  edge = 'bottom',
}: {
  height: number;
  edge?: 'top' | 'bottom';
}) {
  return (
    <View
      style={[styles.fade, edge === 'top' ? styles.top : styles.bottom, { height }, FADES[edge]]}
    />
  );
}

const FADES = {
  bottom: backgroundImage(
    'linear-gradient(to bottom, rgba(0,0,0,0) 0%, rgba(0,0,0,0.55) 45%, rgba(0,0,0,0.92) 100%)',
  ),
  top: backgroundImage(
    'linear-gradient(to top, rgba(0,0,0,0) 0%, rgba(0,0,0,0.7) 45%, rgba(0,0,0,1) 100%)',
  ),
};

const styles = StyleSheet.create({
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    pointerEvents: 'none',
  },
  top: {
    top: 0,
  },
  bottom: {
    bottom: 0,
  },
});
