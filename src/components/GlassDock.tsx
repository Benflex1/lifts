import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, TouchableOpacity, type View } from 'react-native';
import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { colors } from '../theme';
import { bestEffortHaptic } from '../utils/haptics';
import { GlassSurface } from './glass/GlassSurface';
import { TravelLens } from './glass/TravelLens';
import { DOCK_HEIGHT, tabIndexAt } from './glass/lens';

export interface DockTab<K extends string> {
  key: K;
  label: string;
  icon: LucideIcon;
}

interface GlassDockProps<K extends string> {
  tabs: DockTab<K>[];
  selected: K;
  onSelect: (key: K) => void;
}

const INSET = 5;

/**
 * The app's navigation: one floating body of glass with a clear lens under the
 * selected tab. The lens travels to a newly selected tab, and a finger can
 * hold it and drag it across the dock, ticking a selection haptic at each tab
 * and choosing the one it is let go over.
 */
export function GlassDock<K extends string>({ tabs, selected, onSelect }: GlassDockProps<K>) {
  const [width, setWidth] = useState(0);
  const [dragX, setDragX] = useState<number | null>(null);
  const selectedIndex = Math.max(
    0,
    tabs.findIndex(tab => tab.key === selected),
  );
  const hoverIndex = dragX === null ? selectedIndex : tabIndexAt(dragX, width, tabs.length, INSET);

  // The responder is built once; it reads the latest layout and handlers through refs.
  const dockRef = useRef<View>(null);
  const live = useRef({ width, left: 0, tabs, onSelect, hover: selectedIndex });
  live.current.width = width;
  live.current.tabs = tabs;
  live.current.onSelect = onSelect;

  // Pan gestures report window coordinates, so the dock's own window x is the origin.
  const measure = () => {
    dockRef.current?.measureInWindow?.(x => {
      live.current.left = x;
    });
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
        onPanResponderGrant: (_event, gesture) => {
          measure();
          const state = live.current;
          state.hover = tabIndexAt(gesture.x0 - state.left, state.width, state.tabs.length, INSET);
        },
        onPanResponderMove: (_event, gesture) => {
          const state = live.current;
          const x = gesture.moveX - state.left;
          setDragX(x);
          const index = tabIndexAt(x, state.width, state.tabs.length, INSET);
          if (index !== state.hover) {
            state.hover = index;
            bestEffortHaptic(() => Haptics.selectionAsync());
          }
        },
        onPanResponderRelease: (_event, gesture) => {
          const state = live.current;
          const index = tabIndexAt(
            gesture.moveX - state.left,
            state.width,
            state.tabs.length,
            INSET,
          );
          setDragX(null);
          const tab = state.tabs[index];
          if (tab) state.onSelect(tab.key);
        },
        onPanResponderTerminate: () => setDragX(null),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads everything through refs
    [],
  );

  const select = (key: K) => {
    if (key !== selected) bestEffortHaptic(() => Haptics.selectionAsync());
    onSelect(key);
  };

  return (
    <GlassSurface
      material="regular"
      lens
      radius={DOCK_HEIGHT / 2}
      ref={dockRef}
      style={styles.dock}
      onLayout={event => {
        setWidth(event.nativeEvent.layout.width);
        measure();
      }}
      accessibilityRole="tablist"
      {...responder.panHandlers}
    >
      <TravelLens
        index={selectedIndex}
        count={tabs.length}
        width={width}
        inset={INSET}
        radius={DOCK_HEIGHT / 2 - INSET}
        dragX={dragX}
      />
      {tabs.map((tab, index) => {
        const active = index === hoverIndex;
        const Icon = tab.icon;
        return (
          <TouchableOpacity
            key={tab.key}
            style={styles.tab}
            onPress={() => select(tab.key)}
            activeOpacity={0.7}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: tab.key === selected }}
          >
            <Icon
              size={22}
              color={active ? colors.text : colors.textSecondary}
              strokeWidth={active ? 2.2 : 1.8}
            />
            <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  dock: {
    flexDirection: 'row',
    height: DOCK_HEIGHT,
    padding: INSET,
    alignSelf: 'stretch',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  label: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  labelActive: {
    color: colors.text,
    fontWeight: '600',
  },
});
