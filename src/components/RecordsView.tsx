import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ScrollView,
} from 'react-native';
import { ChevronRight, Search, Trophy, X } from 'lucide-react-native';
import { ExerciseRecordSummary, LiftHighlight, TrophyRoomSummary } from '../workout/trophy-room';
import { formatWeight, kgToDisplay, WeightUnit } from '../utils/units';
import { Gym } from '../types';
import { colors, radii, slate, type } from '../theme';
import { Chip, PRMark } from './ui';
import { createDebouncer } from '../utils/debounce';
import { formatDate } from '../utils/dates';
import { useI18n, type Translate, type TranslatePlural } from '../i18n';

const CATEGORIES = ['all', 'chest', 'back', 'legs', 'shoulders', 'arms', 'core'] as const;
const RECENT_LIMIT = 8;
const DAY_MS = 24 * 60 * 60 * 1000;
const SEARCH_DEBOUNCE_MS = 200;

interface RecordsViewProps {
  /** Records for the current gym, before category and search filters. */
  overview: TrophyRoomSummary | null;
  /** Records after category and search filters. */
  filtered: TrophyRoomSummary | null;
  unit: WeightUnit;
  gyms: Gym[];
  gymTrackingEnabled: boolean;
  selectedGymId: string | null;
  onSelectGym: (gymId: string | null) => void;
  category: string;
  onSelectCategory: (category: string) => void;
  search: string;
  onChangeSearch: (value: string) => void;
  onOpenRecord: (record: ExerciseRecordSummary) => void;
}

/** "Today", "Yesterday", "3 days ago", "2 weeks ago", otherwise a short date. */
function formatRelativeDay(
  iso: string,
  localeTag: string,
  t: Translate,
  tn: TranslatePlural,
  now: Date = new Date(),
): string {
  const date = new Date(iso);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(date)) / DAY_MS);
  if (days <= 0) return t('common.today');
  if (days === 1) return t('common.yesterday');
  if (days < 7) return tn('progress.relative.daysAgo', days);
  if (days < 28) {
    const weeks = Math.floor(days / 7);
    return tn('progress.relative.weeksAgo', weeks);
  }
  return formatDate(
    date,
    date.getFullYear() !== now.getFullYear() ? 'shortDateYear' : 'shortDate',
    localeTag,
  );
}

function recordDate(record: ExerciseRecordSummary): string | undefined {
  const dates = [
    record.bestWeight?.date,
    record.best1RM?.date,
    record.bestVolume?.date,
    record.bestReps?.date,
  ].filter((d): d is string => Boolean(d));
  return dates.sort().pop();
}

function headlineFor(
  record: ExerciseRecordSummary,
  unit: WeightUnit,
  t: Translate,
): { value: string; caption: string } {
  if (record.best1RM)
    return {
      value: formatWeight(record.best1RM.value, unit),
      caption: t('progress.records.captionE1rm'),
    };
  if (record.bestWeight)
    return {
      value: formatWeight(record.bestWeight.value, unit),
      caption: t('progress.records.captionHeaviest'),
    };
  if (record.bestReps)
    return { value: String(record.bestReps.value), caption: t('progress.records.captionReps') };
  return { value: '—', caption: '' };
}

function detailFor(record: ExerciseRecordSummary, unit: WeightUnit, t: Translate): string {
  if (record.bestWeight)
    return t('progress.records.detailHeaviest', {
      weight: formatWeight(record.bestWeight.value, unit),
      reps: record.bestWeight.reps,
    });
  if (record.bestReps)
    return t('progress.records.detailBestSet', {
      reps: t('common.repsCount', { count: record.bestReps.value }),
    });
  return t('progress.records.detailNone');
}

function BigLift({ label, lift, unit }: { label: string; lift?: LiftHighlight; unit: WeightUnit }) {
  const { t } = useI18n();
  return (
    <View style={styles.bigLift}>
      <Text style={styles.bigLiftLabel}>{label}</Text>
      <Text style={styles.bigLiftValue} numberOfLines={1}>
        {lift ? kgToDisplay(lift.oneRMKg, unit) : '—'}
      </Text>
      <Text style={styles.bigLiftSub} numberOfLines={1}>
        {lift
          ? `${kgToDisplay(lift.weightKg, unit)} × ${lift.reps}`
          : t('progress.records.notLogged')}
      </Text>
    </View>
  );
}

interface RecordRowProps {
  record: ExerciseRecordSummary;
  unit: WeightUnit;
  showDivider: boolean;
  isFirst: boolean;
  isLast: boolean;
  onOpen: (record: ExerciseRecordSummary) => void;
}

/**
 * Memoized so a search or filter change only re-renders rows whose own props
 * changed (boundary rows), instead of the whole records list.
 */
export const RecordRow = React.memo(function RecordRow({
  record,
  unit,
  showDivider,
  isFirst,
  isLast,
  onOpen,
}: RecordRowProps) {
  // Subscribing here re-renders the memoized row when the language changes.
  const { t, tn, formatLocale } = useI18n();
  const headline = headlineFor(record, unit, t);
  const date = recordDate(record);
  return (
    <TouchableOpacity
      style={[
        styles.listRow,
        styles.listRowCard,
        showDivider && styles.listRowDivider,
        isFirst && styles.listRowFirst,
        isLast && styles.listRowLast,
      ]}
      onPress={() => onOpen(record)}
      activeOpacity={0.7}
      testID="record-row"
      accessibilityRole="button"
      accessibilityLabel={t('progress.records.rowA11y', { name: record.exerciseName })}
    >
      <View style={styles.listRowText}>
        <Text style={styles.listName} numberOfLines={1}>
          {record.exerciseName}
        </Text>
        <Text style={styles.listDetail} numberOfLines={1}>
          {detailFor(record, unit, t)}
          {date ? ` · ${formatRelativeDay(date, formatLocale, t, tn)}` : ''}
        </Text>
      </View>
      <View style={styles.listValueWrap}>
        <Text style={styles.listValue}>{headline.value}</Text>
        <Text style={styles.listCaption}>{headline.caption}</Text>
      </View>
      <ChevronRight size={16} color={colors.textFaint} />
    </TouchableOpacity>
  );
});

export function RecordsView({
  overview,
  filtered,
  unit,
  gyms,
  gymTrackingEnabled,
  selectedGymId,
  onSelectGym,
  category,
  onSelectCategory,
  search,
  onChangeSearch,
  onOpenRecord,
}: RecordsViewProps) {
  const { t, tn, formatLocale } = useI18n();
  const hasRecord = (record: ExerciseRecordSummary) =>
    Boolean(record.bestWeight || record.bestReps);
  const overviewRecords = overview?.records.filter(hasRecord) ?? [];

  const [searchText, setSearchText] = useState(search);
  const onChangeSearchRef = useRef(onChangeSearch);
  useEffect(() => {
    onChangeSearchRef.current = onChangeSearch;
  }, [onChangeSearch]);

  // Keystrokes update the input immediately but only commit after a short
  // pause, so typing filters an existing list instead of recomputing history.
  const debouncer = useMemo(
    () => createDebouncer<string>(SEARCH_DEBOUNCE_MS, value => onChangeSearchRef.current(value)),
    [],
  );
  useEffect(() => () => debouncer.cancel(), [debouncer]);

  // Keep the input in sync when the committed search changes externally.
  useEffect(() => {
    setSearchText(prev => (prev === search ? prev : search));
  }, [search]);

  const handleSearchChange = (text: string) => {
    setSearchText(text);
    debouncer.schedule(text);
  };

  const handleClearSearch = () => {
    debouncer.cancel();
    setSearchText('');
    onChangeSearchRef.current('');
  };

  if (!overview || overviewRecords.length === 0) {
    return (
      <View style={styles.emptyCard}>
        <PRMark rank={1} size={56} />
        <Text style={styles.emptyTitle}>{t('progress.records.emptyTitle')}</Text>
        <Text style={styles.emptyText}>{t('progress.records.emptyText')}</Text>
      </View>
    );
  }

  const big = overview.sbdBreakdown;
  const hasBigThree = Boolean(big.squat || big.bench || big.deadlift);

  const recent = overviewRecords
    .map(record => ({ record, date: recordDate(record) }))
    .filter((item): item is { record: ExerciseRecordSummary; date: string } => Boolean(item.date))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, RECENT_LIMIT);

  const thirtyDaysAgo = new Date(Date.now() - 30 * DAY_MS).toISOString();
  const recentCount = recent.filter(item => item.date >= thirtyDaysAgo).length;
  const records = (filtered?.records ?? []).filter(hasRecord);

  const listHeader = (
    <View>
      {hasBigThree && (
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View>
              <Text style={styles.heroEyebrow}>{t('progress.records.bigThree')}</Text>
              <View style={styles.heroTotalRow}>
                <Text style={styles.heroTotal}>{kgToDisplay(overview.sbdTotalKg, unit)}</Text>
                <Text style={styles.heroUnit}>{unit}</Text>
              </View>
            </View>
            <View style={styles.heroBadge}>
              <Trophy size={14} color={colors.gold} />
              <Text style={styles.heroBadgeText}>{t('progress.records.estimated1rm')}</Text>
            </View>
          </View>
          <View style={styles.bigLiftRow}>
            <BigLift label={t('progress.records.squat')} lift={big.squat} unit={unit} />
            <View style={styles.bigLiftDivider} />
            <BigLift label={t('progress.records.bench')} lift={big.bench} unit={unit} />
            <View style={styles.bigLiftDivider} />
            <BigLift label={t('progress.records.deadlift')} lift={big.deadlift} unit={unit} />
          </View>
        </View>
      )}

      {/* Recent PRs */}
      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>{t('progress.records.recent')}</Text>
        {recentCount > 0 && (
          <Text style={styles.sectionMeta}>
            {t('progress.records.recentCount', { count: recentCount })}
          </Text>
        )}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.recentRow}
        style={styles.recentScroll}
      >
        {recent.map(({ record, date }) => {
          const headline = headlineFor(record, unit, t);
          return (
            <TouchableOpacity
              key={record.exerciseId}
              style={styles.recentCard}
              onPress={() => onOpenRecord(record)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={t('progress.records.recentA11y', {
                name: record.exerciseName,
                value: headline.value,
                caption: headline.caption,
                date: formatRelativeDay(date, formatLocale, t, tn),
              })}
            >
              <View style={styles.recentTop}>
                <PRMark rank={1} size={26} />
                <Text style={styles.recentDate}>
                  {formatRelativeDay(date, formatLocale, t, tn)}
                </Text>
              </View>
              <Text style={styles.recentName} numberOfLines={2}>
                {record.exerciseName}
              </Text>
              <Text style={styles.recentValue} numberOfLines={1}>
                {headline.value}
                <Text style={styles.recentCaption}> {headline.caption}</Text>
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* All records */}
      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>{t('progress.records.all')}</Text>
        <Text style={styles.sectionMeta}>
          {tn('progress.records.exerciseCount', overviewRecords.length)}
        </Text>
      </View>

      <View style={styles.searchRow}>
        <Search size={16} color={colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder={t('progress.records.search')}
          placeholderTextColor={colors.textMuted}
          value={searchText}
          onChangeText={handleSearchChange}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {searchText.length > 0 && (
          <TouchableOpacity
            onPress={handleClearSearch}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={t('exercises.clearSearch')}
          >
            <X size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={styles.chipScroll}
        keyboardShouldPersistTaps="handled"
      >
        {CATEGORIES.map(cat => (
          <Chip
            key={cat}
            size="sm"
            label={t(`progress.records.category.${cat}` as const)}
            selected={category === cat}
            onPress={() => onSelectCategory(cat)}
          />
        ))}
        {gymTrackingEnabled && gyms.length > 1 && (
          <>
            <View style={styles.chipDivider} />
            <Chip
              size="sm"
              label={t('exercises.allGyms')}
              selected={selectedGymId === null}
              onPress={() => onSelectGym(null)}
            />
            {gyms.map(gym => (
              <Chip
                key={gym.id}
                size="sm"
                label={gym.name}
                selected={selectedGymId === gym.id}
                onPress={() => onSelectGym(gym.id)}
              />
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );

  return (
    <FlatList
      data={records}
      keyExtractor={item => item.exerciseId}
      renderItem={({ item, index }) => (
        <RecordRow
          record={item}
          unit={unit}
          showDivider={index > 0}
          isFirst={index === 0}
          isLast={index === records.length - 1}
          onOpen={onOpenRecord}
        />
      )}
      ListHeaderComponent={listHeader}
      ListEmptyComponent={
        <View style={styles.noMatch}>
          <Text style={styles.emptyText}>{t('progress.records.noMatch')}</Text>
        </View>
      }
      contentContainerStyle={styles.listContent}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={12}
      maxToRenderPerBatch={12}
      windowSize={7}
    />
  );
}

const styles = StyleSheet.create({
  heroCard: {
    ...slate,
    borderRadius: radii.xl,
    padding: 18,
    marginBottom: 24,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 18,
  },
  heroEyebrow: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  heroTotalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    marginTop: 2,
  },
  heroTotal: {
    ...type.number,
    color: colors.text,
    fontSize: 44,
  },
  heroUnit: {
    color: colors.textSecondary,
    fontSize: 18,
    fontWeight: '700',
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.gold + '1A',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  heroBadgeText: {
    color: colors.gold,
    fontSize: 12,
    fontWeight: '700',
  },
  bigLiftRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.lg,
    paddingVertical: 12,
  },
  bigLiftDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderStrong,
  },
  bigLift: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  bigLiftLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  bigLiftValue: {
    ...type.number,
    color: colors.text,
    fontSize: 22,
    marginTop: 2,
  },
  bigLiftSub: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  sectionMeta: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  recentScroll: {
    marginHorizontal: -16,
    marginBottom: 24,
  },
  recentRow: {
    gap: 10,
    paddingHorizontal: 16,
  },
  recentCard: {
    ...slate,
    width: 148,
    borderRadius: radii.lg,
    padding: 12,
  },
  recentTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  recentDate: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  recentName: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 17,
    minHeight: 34,
  },
  recentValue: {
    ...type.number,
    color: colors.text,
    fontSize: 18,
    marginTop: 6,
  },
  recentCaption: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 44,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    paddingVertical: 0,
  },
  chipScroll: {
    marginHorizontal: -16,
    marginBottom: 12,
    flexGrow: 0,
  },
  chipRow: {
    gap: 8,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  chipDivider: {
    width: 1,
    height: 18,
    backgroundColor: colors.borderStrong,
    marginHorizontal: 2,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 120,
  },
  listCard: {
    ...slate,
    borderRadius: radii.xl,
    overflow: 'hidden',
  },
  listRowCard: {
    backgroundColor: colors.surface,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  listRowFirst: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
  },
  listRowLast: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: radii.xl,
    borderBottomRightRadius: radii.xl,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 13,
    paddingLeft: 16,
    paddingRight: 12,
  },
  listRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
  },
  listRowText: {
    flex: 1,
  },
  listName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  listDetail: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  listValueWrap: {
    alignItems: 'flex-end',
  },
  listValue: {
    ...type.number,
    color: colors.text,
    fontSize: 16,
  },
  listCaption: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  noMatch: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyCard: {
    ...slate,
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 28,
    borderRadius: radii.xl,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
    marginTop: 16,
    marginBottom: 6,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
