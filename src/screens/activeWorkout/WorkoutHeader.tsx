import React from 'react';
import { Text, View } from 'react-native';
import { AppTouchable } from '../../components/ui';
import { ChevronDown, MoreHorizontal } from 'lucide-react-native';
import { useWorkoutClock } from '../../context/WorkoutContext';
import { formatTimer } from '../../utils/calculator';
import { WeightUnit, formatWeight } from '../../utils/units';
import { colors } from '../../theme';
import { styles } from '../activeWorkoutStyles';
import { GlassSurface } from '../../components/glass/GlassSurface';
import { ScrollEdgeFade } from '../../components/ScrollEdgeFade';
import { useI18n } from '../../i18n';

/**
 * Renders the ticking workout duration without re-rendering the whole logger every
 * second. The duration button lives here so its accessibility value follows the
 * clock without re-rendering the header.
 */
const LiveWorkoutClock: React.FC<{ onPress: () => void }> = ({ onPress }) => {
  const { t } = useI18n();
  const elapsedSeconds = useWorkoutClock();
  const formatted = formatTimer(elapsedSeconds);

  return (
    <AppTouchable
      style={styles.metricColumn}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('logger.workoutDuration')}
      accessibilityHint={t('logger.durationHint')}
      accessibilityValue={{ text: formatted }}
    >
      <Text style={[styles.metricColValue, styles.metricClock]}>{formatted}</Text>
      <Text style={styles.metricColLabel}>{t('logger.duration')}</Text>
    </AppTouchable>
  );
};

export interface WorkoutHeaderProps {
  workoutName: string;
  gymName: string | null;
  showGym: boolean;
  isDeload: boolean;
  isFinishing: boolean;
  unit: WeightUnit;
  liveVolume: number;
  completedSetsCount: number;
  totalSetsCount: number;
  topInset: number;
  onMinimize: () => void;
  onOpenMenu: () => void;
  onFinish: () => void;
  onOpenDuration: () => void;
  /** Reports the floating header's height so the stream can start below it. */
  onHeightChange?: (height: number) => void;
}

/**
 * The logger's header floats over the exercise stream as one body of glass:
 * minimise, the session's name and gym, the menu and a chalk Finish on top;
 * the live clock (Arc), volume and sets in condensed numerals beneath; and a
 * thin Arc line along the bottom edge for sets done.
 */
export const WorkoutHeader: React.FC<WorkoutHeaderProps> = ({
  workoutName,
  gymName,
  showGym,
  isDeload,
  isFinishing,
  unit,
  liveVolume,
  completedSetsCount,
  totalSetsCount,
  topInset,
  onMinimize,
  onOpenMenu,
  onFinish,
  onOpenDuration,
  onHeightChange,
}) => {
  const { t } = useI18n();
  const top = Math.max(12, topInset + 6);
  const progress = totalSetsCount > 0 ? Math.round((completedSetsCount / totalSetsCount) * 100) : 0;
  return (
    <View
      style={[styles.headerFloat, { paddingTop: top }]}
      onLayout={event => onHeightChange?.(event.nativeEvent.layout.height)}
    >
      <ScrollEdgeFade edge="top" height={top + 48} />
      <GlassSurface material="regular" lens radius={28} style={styles.headerGlass}>
        <View style={styles.topBar}>
          <AppTouchable
            onPress={onMinimize}
            style={styles.barButton}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel={t('logger.minimize')}
            accessibilityRole="button"
          >
            <ChevronDown size={22} color={colors.textSoft} />
          </AppTouchable>

          <View style={styles.topBarTitleWrap}>
            <Text style={styles.topBarTitle} numberOfLines={1}>
              {workoutName}
            </Text>
            {isDeload ? (
              <Text style={[styles.topBarSubtitle, styles.topBarDeload]} numberOfLines={1}>
                {t('workout.deloadWeek')}
                {showGym && gymName ? ` · ${gymName}` : ''}
              </Text>
            ) : showGym && gymName ? (
              <Text style={styles.topBarSubtitle} numberOfLines={1}>
                {gymName}
              </Text>
            ) : null}
          </View>

          <AppTouchable
            onPress={onOpenMenu}
            style={styles.barButton}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            accessibilityLabel={t('logger.menu')}
            accessibilityRole="button"
          >
            <MoreHorizontal size={20} color={colors.textSoft} />
          </AppTouchable>

          <AppTouchable
            onPress={onFinish}
            style={[styles.finishBtn, isFinishing && styles.btnDisabled]}
            disabled={isFinishing}
            accessibilityRole="button"
            accessibilityLabel={t('logger.finishA11y')}
            accessibilityState={{ busy: isFinishing, disabled: isFinishing }}
          >
            <Text style={styles.finishBtnText}>
              {isFinishing ? t('logger.saving') : t('logger.finish')}
            </Text>
          </AppTouchable>
        </View>

        <View style={styles.metricsContainer}>
          <LiveWorkoutClock onPress={onOpenDuration} />
          <View style={styles.metricColumn}>
            <Text style={styles.metricColValue}>{formatWeight(liveVolume, unit)}</Text>
            <Text style={styles.metricColLabel}>{t('logger.volume')}</Text>
          </View>
          <View style={styles.metricColumn}>
            <Text style={styles.metricColValue}>
              {completedSetsCount}
              <Text style={styles.metricColValueMuted}> / {totalSetsCount}</Text>
            </Text>
            <Text style={styles.metricColLabel}>{t('logger.sets')}</Text>
          </View>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>
      </GlassSurface>
    </View>
  );
};
