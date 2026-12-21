import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  AccessibilityRole,
  Modal,
  View,
  Text,
  TouchableOpacity,
  TouchableOpacityProps,
  StyleSheet,
  StyleProp,
  Platform,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, Trophy } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

/** Any icon-like component: a lucide icon or a local glyph taking size and colour. */
export type Glyph = LucideIcon | React.ComponentType<{ size?: number; color?: string }>;
import { colors, fonts, radii, spacing, type, HEADER_TOP_FALLBACK } from '../theme';
import { springs, swell } from '../theme/motion';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { GlassPressable } from './glass/GlassPressable';
import { GlassSurface } from './glass/GlassSurface';
import { TravelLens } from './glass/TravelLens';
import { useAccessibilityPrefs } from './glass/useAccessibilityPrefs';
import { sheetChrome } from './sheetChrome';
import { useI18n, type MessageKey } from '../i18n';

/**
 * Shared building blocks for the Lifts UI. Screens compose these instead of
 * restyling headers, chips and menus individually, which keeps spacing and
 * hierarchy consistent across the app. Controls are glass (they float and
 * respond to touch); content around them stays on solid slate.
 */

const useNativeDriver = Platform.OS !== 'web';

// ---------------------------------------------------------------------------
// AppTouchable
// ---------------------------------------------------------------------------

export type AppTouchableProps = Omit<
  TouchableOpacityProps,
  'accessibilityLabel' | 'accessibilityRole'
> & { accessibilityRole?: AccessibilityRole } & (
    | { accessibilityLabel: string }
    | {
        /** Dismiss scrims are intentionally invisible to screen readers. */
        accessible: false;
        accessibilityLabel?: string;
      }
  );

/**
 * The required-label primitive (A11Y-05). Interactive components compose this
 * instead of raw TouchableOpacity, so a missing label is a type error, and the
 * labelled surfaces restrict raw touchables in ESLint.
 */
export function AppTouchable({ accessibilityRole = 'button', ...rest }: AppTouchableProps) {
  return <TouchableOpacity accessibilityRole={accessibilityRole} {...rest} />;
}

// ---------------------------------------------------------------------------
// Screen header
// ---------------------------------------------------------------------------

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  right?: React.ReactNode;
  children?: React.ReactNode;
}

export function ScreenHeader({ title, subtitle, eyebrow, right, children }: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const top = insets.top > 0 ? insets.top + 10 : HEADER_TOP_FALLBACK;

  return (
    <View style={[styles.header, { paddingTop: top }]}>
      <View style={styles.headerRow}>
        <View style={styles.headerTitles}>
          {eyebrow ? (
            <Text style={styles.headerEyebrow} numberOfLines={1}>
              {eyebrow}
            </Text>
          ) : null}
          <Text style={styles.headerTitle} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ? <View style={styles.headerRight}>{right}</View> : null}
      </View>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Glass button
// ---------------------------------------------------------------------------

type ButtonTone = 'chalk' | 'glass' | 'danger';

interface GlassButtonProps {
  label: string;
  onPress: () => void;
  icon?: Glyph;
  tone?: ButtonTone;
  size?: 'md' | 'lg';
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * A capsule of glass with a label. Chalk is the primary action (black text on
 * chalk glass); glass is the secondary; danger keeps a red label on glass.
 */
export function GlassButton({
  label,
  onPress,
  icon: Icon,
  tone = 'glass',
  size = 'md',
  disabled,
  accessibilityLabel,
  accessibilityHint,
  style,
}: GlassButtonProps) {
  const ink = tone === 'chalk' ? colors.onPrimary : tone === 'danger' ? colors.danger : colors.text;
  const height = size === 'lg' ? 54 : 44;
  return (
    <GlassPressable
      material={tone === 'chalk' ? 'chalk' : 'clear'}
      radius={height / 2}
      swell={size === 'lg' ? swell.large : swell.medium}
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      style={[styles.button, { minHeight: height }, style]}
    >
      {Icon ? (
        <Icon
          size={size === 'lg' ? 18 : 16}
          color={ink}
          fill={tone === 'chalk' ? ink : 'transparent'}
        />
      ) : null}
      <Text
        style={[styles.buttonText, size === 'lg' && styles.buttonTextLarge, { color: ink }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </GlassPressable>
  );
}

// ---------------------------------------------------------------------------
// Icon button
// ---------------------------------------------------------------------------

type Tone = 'default' | 'primary' | 'danger' | 'ghost';

interface IconButtonProps {
  icon: Glyph;
  onPress: () => void;
  accessibilityLabel: string;
  tone?: Tone;
  size?: number;
  iconSize?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({
  icon: Icon,
  onPress,
  accessibilityLabel,
  tone = 'default',
  size = 40,
  iconSize = 19,
  disabled,
  style,
}: IconButtonProps) {
  const material = tone === 'primary' ? 'chalk' : tone === 'ghost' ? null : 'clear';
  const iconColor =
    tone === 'primary' ? colors.onPrimary : tone === 'danger' ? colors.danger : colors.textSoft;

  return (
    <GlassPressable
      material={material}
      radius={size / 2}
      swell={swell.small}
      onPress={onPress}
      disabled={disabled}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      accessibilityLabel={accessibilityLabel}
      style={[styles.iconButton, { width: size, height: size }, style]}
    >
      <Icon size={iconSize} color={iconColor} />
    </GlassPressable>
  );
}

// ---------------------------------------------------------------------------
// Segmented control
// ---------------------------------------------------------------------------

interface SegmentOption<T extends string> {
  key: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (key: T) => void;
  style?: StyleProp<ViewStyle>;
  /** Names the group for screen readers, e.g. what the options choose between. */
  accessibilityLabel?: string;
}

const SEGMENT_INSET = 3;
const SEGMENT_HEIGHT = 40;

/** Options on a glass track; the selection is a lens that travels between them. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  const [width, setWidth] = useState(0);
  const selectedIndex = Math.max(
    0,
    options.findIndex(option => option.key === value),
  );

  return (
    <GlassSurface
      material="regular"
      radius={SEGMENT_HEIGHT / 2}
      flat
      style={[styles.segmented, style]}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
    >
      <TravelLens
        index={selectedIndex}
        count={options.length}
        width={width}
        inset={SEGMENT_INSET}
        radius={(SEGMENT_HEIGHT - SEGMENT_INSET * 2) / 2}
      />
      {options.map(option => {
        const selected = option.key === value;
        return (
          <TouchableOpacity
            key={option.key}
            style={styles.segment}
            onPress={() => onChange(option.key)}
            activeOpacity={0.7}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
          >
            <Text
              style={[styles.segmentText, selected && styles.segmentTextActive]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </GlassSurface>
  );
}

// ---------------------------------------------------------------------------
// Chip
// ---------------------------------------------------------------------------

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  leading?: React.ReactNode;
  size?: 'md' | 'sm';
  accessibilityLabel?: string;
}

/** A filter capsule: clear glass at rest, chalk glass when selected. */
export function Chip({
  label,
  selected,
  onPress,
  leading,
  size = 'md',
  accessibilityLabel,
}: ChipProps) {
  const small = size === 'sm';
  return (
    <GlassPressable
      material={selected ? 'chalk' : small ? null : 'clear'}
      radius={radii.pill}
      swell={swell.small}
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: Boolean(selected) }}
      style={[styles.chip, small && styles.chipSm, small && !selected && styles.chipSmIdle]}
    >
      {leading}
      <Text
        style={[styles.chipText, small && styles.chipTextSm, selected && styles.chipTextActive]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </GlassPressable>
  );
}

// ---------------------------------------------------------------------------
// Section header
// ---------------------------------------------------------------------------

interface SectionHeaderProps {
  title: string;
  meta?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({ title, meta, actionLabel, onAction, style }: SectionHeaderProps) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={styles.sectionTitleRow}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
        {meta ? <Text style={styles.sectionMeta}>{meta}</Text> : null}
      </View>
      {actionLabel && onAction ? (
        <GlassPressable
          material="clear"
          radius={radii.pill}
          swell={swell.small}
          onPress={onAction}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityLabel={actionLabel}
          style={styles.sectionAction}
        >
          <Text style={styles.sectionActionText}>{actionLabel}</Text>
        </GlassPressable>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Action sheet
// ---------------------------------------------------------------------------

export interface SheetAction {
  key: string;
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  destructive?: boolean;
  /** Marks the option that is currently in effect. */
  selected?: boolean;
}

// Safety net in case iOS never reports the dismissal of the sheet's modal.
const IOS_DISMISS_FALLBACK_MS = 600;

interface ActionSheetProps {
  visible: boolean;
  title?: string;
  subtitle?: string;
  actions: SheetAction[];
  onClose: () => void;
}

/** A floating glass sheet that rises on the sheet spring and lists actions. */
export function ActionSheet({ visible, title, subtitle, actions, onClose }: ActionSheetProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useAccessibilityPrefs();
  const progress = useRef(new Animated.Value(0)).current;
  // iOS cannot present another modal until this one has fully dismissed, so the chosen action
  // runs from onDismiss there. Other platforms run it immediately.
  const pendingActionRef = useRef<(() => void) | null>(null);

  const runPendingAction = () => {
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    action?.();
  };

  useEffect(() => {
    if (visible) {
      progress.setValue(0);
      if (reduceMotion) {
        Animated.timing(progress, { toValue: 1, duration: 160, useNativeDriver }).start();
      } else {
        Animated.spring(progress, { toValue: 1, ...springs.sheet, useNativeDriver }).start();
      }
      return;
    }
    if (Platform.OS === 'ios' && pendingActionRef.current) {
      const fallback = setTimeout(runPendingAction, IOS_DISMISS_FALLBACK_MS);
      return () => clearTimeout(fallback);
    }
  }, [visible, progress, reduceMotion]);

  const handleSelect = (action: SheetAction) => {
    if (Platform.OS === 'ios') {
      pendingActionRef.current = action.onPress;
      onClose();
    } else {
      onClose();
      action.onPress();
    }
  };

  const sheetTranslate = reduceMotion
    ? 0
    : progress.interpolate({ inputRange: [0, 1], outputRange: [420, 0] });
  const scrimOpacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(visible);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      onDismiss={runPendingAction}
    >
      <View ref={modalA11yRef} accessibilityViewIsModal style={styles.sheetRoot}>
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.sheetBackdrop, { opacity: scrimOpacity }]}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={onClose}
            accessible={false}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheetWrap,
            { paddingBottom: Math.max(spacing.md, insets.bottom + spacing.xs) },
            { transform: [{ translateY: sheetTranslate }] },
          ]}
        >
          <GlassSurface material="regular" lens radius={radii.xxl} style={styles.sheet}>
            <View style={styles.sheetHandle} />
            {title ? (
              <View style={styles.sheetTitleWrap}>
                <Text style={styles.sheetTitle} numberOfLines={1}>
                  {title}
                </Text>
                {subtitle ? (
                  <Text style={styles.sheetSubtitle} numberOfLines={2}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {actions.map((action, idx) => {
              const Icon = action.icon;
              return (
                <TouchableOpacity
                  key={action.key}
                  style={[styles.sheetItem, idx > 0 && styles.sheetItemDivider]}
                  onPress={() => handleSelect(action)}
                  activeOpacity={0.6}
                  accessibilityRole="button"
                  accessibilityLabel={action.label}
                  accessibilityState={action.selected ? { selected: true } : undefined}
                >
                  <Icon size={20} color={action.destructive ? colors.danger : colors.textSoft} />
                  <Text
                    style={[styles.sheetItemText, action.destructive && { color: colors.danger }]}
                    numberOfLines={1}
                  >
                    {action.label}
                  </Text>
                  {action.selected ? <Check size={18} color={colors.primary} /> : null}
                </TouchableOpacity>
              );
            })}
          </GlassSurface>
          <GlassPressable
            material="regular"
            radius={radii.pill}
            swell={swell.large}
            onPress={onClose}
            accessibilityLabel={t('common.cancel')}
            style={styles.sheetCancel}
          >
            <Text style={styles.sheetCancelText}>{t('common.cancel')}</Text>
          </GlassPressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// PR mark
// ---------------------------------------------------------------------------

type PRRankLevel = 1 | 2 | 3;

/** Accent per record rank: gold for a new best, quieter metals for 2nd and 3rd best. */
export const PR_RANK_COLORS: Record<PRRankLevel, string> = {
  1: '#F2C14E',
  2: '#AEB7C4',
  3: '#D4925B',
};

const PR_RANK_LABEL_KEYS = {
  1: 'dialogs.prMark.record',
  2: 'dialogs.prMark.second',
  3: 'dialogs.prMark.third',
} as const satisfies Record<PRRankLevel, MessageKey>;

interface PRMarkProps {
  rank: PRRankLevel;
  size?: number;
}

/** A tinted trophy disc; the one visual used for personal records across the app. */
export function PRMark({ rank, size = 28 }: PRMarkProps) {
  const { t } = useI18n();
  const color = PR_RANK_COLORS[rank];
  return (
    <View
      accessibilityLabel={t(PR_RANK_LABEL_KEYS[rank])}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color + '1F',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: color + '59',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Trophy size={Math.round(size * 0.52)} color={color} strokeWidth={2.2} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.bg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerTitles: {
    flex: 1,
  },
  headerEyebrow: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textSecondary,
    marginBottom: 2,
  },
  headerTitle: {
    ...type.largeTitle,
  },
  headerSubtitle: {
    ...type.subhead,
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingBottom: 4,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  buttonTextLarge: {
    fontSize: 17,
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmented: {
    flexDirection: 'row',
    height: SEGMENT_HEIGHT,
    padding: SEGMENT_INSET,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  segmentTextActive: {
    color: colors.text,
    fontWeight: '600',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
    paddingVertical: 8,
    paddingHorizontal: 15,
  },
  chipSm: {
    minHeight: 30,
    paddingVertical: 5,
    paddingHorizontal: 12,
  },
  chipSmIdle: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.textSoft,
  },
  chipTextSm: {
    fontSize: 13,
  },
  chipTextActive: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...type.title,
  },
  sectionMeta: {
    fontFamily: fonts.display.medium,
    fontSize: 18,
    color: colors.textMuted,
  },
  sectionAction: {
    minHeight: 32,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  sectionActionText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetBackdrop: {
    backgroundColor: colors.overlay,
  },
  sheetWrap: {
    paddingHorizontal: 10,
    gap: spacing.sm,
  },
  sheet: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  sheetHandle: sheetChrome.handle,
  sheetTitleWrap: {
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.xs,
  },
  sheetTitle: {
    ...type.headline,
  },
  sheetSubtitle: {
    ...type.caption,
    marginTop: 2,
  },
  sheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 52,
    paddingHorizontal: spacing.xs,
  },
  sheetItemDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#FFFFFF14',
  },
  sheetItemText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    color: colors.text,
  },
  sheetCancel: {
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetCancelText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
});
