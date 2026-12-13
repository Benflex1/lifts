import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ExercisePodium, PodiumEntry, PRMetric } from '../workout/pr';
import { formatWeight, WeightUnit } from '../utils/units';
import { distanceUnitFor, formatDistance, formatSetDuration } from '../workout/tracking';
import { colors, radii } from '../theme';
import { PRMark, SegmentedControl } from './ui';
import { useI18n, type MessageKey } from '../i18n';
import { formatDate } from '../utils/dates';

interface ExercisePodiumViewProps {
  podium: ExercisePodium | null;
  unit: WeightUnit;
  isBodyweight?: boolean;
  gymTrackingEnabled?: boolean;
}

const METRIC_OPTIONS: { key: PRMetric; labelKey: MessageKey }[] = [
  { key: 'weight', labelKey: 'exercises.podiumWeight' },
  { key: '1rm', labelKey: 'exercises.podiumE1rm' },
  { key: 'volume', labelKey: 'exercises.podiumVolume' },
  { key: 'reps', labelKey: 'exercises.podiumReps' },
  { key: 'distance', labelKey: 'exercises.podiumDistance' },
  { key: 'duration', labelKey: 'exercises.podiumTime' },
];

const RANK_LABELS: Record<1 | 2 | 3, MessageKey> = {
  1: 'exercises.rankBest',
  2: 'exercises.rankSecond',
  3: 'exercises.rankThird',
};

/** Top three sets for one exercise, ranked by the selected metric. */
export const ExercisePodiumView: React.FC<ExercisePodiumViewProps> = ({
  podium,
  unit,
  isBodyweight = false,
  gymTrackingEnabled = false,
}) => {
  const { formatLocale, t, tn } = useI18n();
  const [selectedMetric, setSelectedMetric] = useState<PRMetric>(isBodyweight ? 'reps' : 'weight');

  if (!podium) return null;

  const options = METRIC_OPTIONS.filter(option => podium[option.key].length > 0).map(option => ({
    key: option.key,
    label: t(option.labelKey),
  }));
  if (options.length === 0) return null;

  const metric = options.some(option => option.key === selectedMetric)
    ? selectedMetric
    : options[0].key;
  const entries = [1, 2, 3]
    .map(rank => podium[metric].find(entry => entry.rank === rank))
    .filter((entry): entry is PodiumEntry => Boolean(entry));

  const formatValue = (entry: PodiumEntry): { primary: string; secondary: string } => {
    if (entry.metric === 'weight') {
      return {
        primary: `${entry.trackingType === 'weighted_bodyweight' ? '+' : ''}${formatWeight(entry.weightKg, unit)}`,
        secondary: tn('exercises.podiumTimes', entry.reps),
      };
    }
    if (entry.metric === '1rm') {
      return {
        primary: formatWeight(entry.value, unit),
        secondary: `${formatWeight(entry.weightKg, unit)} × ${entry.reps}`,
      };
    }
    if (entry.metric === 'volume') {
      return {
        primary: formatWeight(entry.value, unit),
        secondary: `${formatWeight(entry.weightKg, unit)} × ${entry.reps}`,
      };
    }
    if (entry.metric === 'duration') {
      return {
        primary: formatSetDuration(entry.value),
        secondary: entry.distanceM ? formatDistance(entry.distanceM, distanceUnitFor(unit)) : '',
      };
    }
    if (entry.metric === 'distance') {
      return {
        primary: formatDistance(entry.value, distanceUnitFor(unit)),
        secondary: entry.durationSeconds ? formatSetDuration(entry.durationSeconds) : '',
      };
    }
    return { primary: tn('exercises.podiumRepCount', entry.value), secondary: '' };
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{t('exercises.podiumTitle')}</Text>
      </View>

      {options.length > 1 && (
        <SegmentedControl
          options={options}
          value={metric}
          onChange={setSelectedMetric}
          style={styles.metricSwitcher}
        />
      )}

      <View style={styles.list}>
        {entries.map((entry, idx) => {
          const value = formatValue(entry);
          const dateStr = entry.date ? formatDate(entry.date, 'shortDateYear', formatLocale) : '';
          const meta = [dateStr, gymTrackingEnabled ? entry.gymName : undefined]
            .filter(Boolean)
            .join(' · ');
          return (
            <View key={`${entry.rank}-${idx}`} style={[styles.row, idx > 0 && styles.rowDivider]}>
              <PRMark rank={entry.rank} size={32} />
              <View style={styles.rowText}>
                <View style={styles.valueRow}>
                  <Text style={[styles.value, entry.rank === 1 && styles.valueBest]}>
                    {value.primary}
                  </Text>
                  {value.secondary ? (
                    <Text style={styles.valueSecondary}>{value.secondary}</Text>
                  ) : null}
                </View>
                {meta ? <Text style={styles.meta}>{meta}</Text> : null}
              </View>
              <Text style={styles.rankLabel}>{t(RANK_LABELS[entry.rank])}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.xl,
    padding: 16,
    marginBottom: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  metricSwitcher: {
    marginBottom: 6,
  },
  list: {
    marginTop: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
  },
  rowText: {
    flex: 1,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  value: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  valueBest: {
    fontSize: 19,
  },
  valueSecondary: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  meta: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  rankLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
});
