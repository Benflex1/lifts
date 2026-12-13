import React from 'react';
import { View, Text, TextInput, FlatList, ActivityIndicator, ScrollView } from 'react-native';
import { History, Search, X } from 'lucide-react-native';
import { Workout } from '../types';
import { WorkoutEditModal } from '../components/WorkoutEditModal';
import { RoutineEditorModal } from '../components/RoutineEditorModal';
import { WorkoutStartModal } from '../components/WorkoutStartModal';
import { colors } from '../theme';
import { GlassSurface } from '../components/glass/GlassSurface';
import { useI18n } from '../i18n';
import { ActionSheet, AppTouchable, Chip, ScreenHeader, SegmentedControl } from '../components/ui';
import { UndoToast } from '../components/UndoToast';
import { HistoryCalendar } from './history/HistoryCalendar';
import { HistoryCard } from './history/HistoryCard';
import { useHistoryController } from './history/useHistoryController';
import { styles } from './historyStyles';
import { useDockInset } from '../navigation/dockInset';

interface HistoryScreenProps {
  workoutUpdate?: Workout | null;
}

/**
 * ARCH-12: composition only. Screen state and handlers live in `useHistoryController`;
 * each list row is the extracted `HistoryCard`.
 */
const HistoryScreenInner: React.FC<HistoryScreenProps> = ({ workoutUpdate = null }) => {
  const dockInset = useDockInset();
  const { t } = useI18n();
  const {
    header,
    search,
    gymFilter,
    viewMode,
    calendar,
    list,
    undoToast,
    actionSheet,
    editModal,
    routineEditor,
    startModal,
  } = useHistoryController({
    workoutUpdate,
  });

  return (
    <View style={styles.container}>
      <ScreenHeader title="History" subtitle={header.subtitle}>
        <SegmentedControl
          options={[
            { key: 'list', label: t('history.viewList') },
            { key: 'calendar', label: t('history.viewCalendar') },
          ]}
          value={viewMode.value}
          onChange={viewMode.onChange}
          style={styles.viewToggle}
        />
      </ScreenHeader>

      <GlassSurface material="regular" lens radius={24} style={styles.searchRow}>
        <Search size={18} color={colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          placeholder={t('history.searchPlaceholder')}
          placeholderTextColor={colors.textMuted}
          value={search.query}
          onChangeText={search.onChangeQuery}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          accessibilityLabel={t('history.searchA11y')}
        />
        {search.query.length > 0 && (
          <AppTouchable
            onPress={search.onClear}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={t('history.clearSearchA11y')}
          >
            <X size={16} color={colors.textSecondary} />
          </AppTouchable>
        )}
      </GlassSurface>

      {gymFilter.visible && (
        <View style={styles.gymFilterSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.gymFilterScroll}
            keyboardShouldPersistTaps="handled"
          >
            <Chip
              label="All Gyms"
              selected={gymFilter.selectedGymId === null}
              onPress={() => gymFilter.onSelectGym(null)}
              accessibilityLabel="Show all gyms"
            />
            {gymFilter.gyms.map(gym => (
              <Chip
                key={gym.id}
                label={gym.name}
                selected={gymFilter.selectedGymId === gym.id}
                onPress={() => gymFilter.onSelectGym(gym.id)}
                accessibilityLabel={`Show ${gym.name} workouts`}
                leading={<View style={[styles.gymSwatch, { backgroundColor: gym.color }]} />}
              />
            ))}
          </ScrollView>
        </View>
      )}

      {calendar.visible && (
        <HistoryCalendar
          year={calendar.year}
          monthIndex={calendar.monthIndex}
          grid={calendar.grid}
          weekdays={calendar.weekdays}
          selectedDateKey={calendar.selectedDateKey}
          onSelectDay={calendar.onSelectDay}
          onPreviousMonth={calendar.onPreviousMonth}
          onNextMonth={calendar.onNextMonth}
        />
      )}

      {list.loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          style={styles.scrollArea}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: dockInset },
            list.history.length === 0 && styles.emptyListContent,
          ]}
          keyboardShouldPersistTaps="handled"
          data={list.history}
          keyExtractor={item => item.id}
          // Cards are tall; render about a screen ahead rather than FlatList's default of ten.
          initialNumToRender={5}
          maxToRenderPerBatch={4}
          windowSize={5}
          renderItem={({ item }) => (
            <HistoryCard
              item={item}
              isExpanded={list.expandedId === item.id}
              detail={list.details[item.id]}
              prSummary={list.prs[item.id]}
              isLoadingDetail={list.loadingDetailId === item.id}
              gymTrackingEnabled={list.gymTrackingEnabled}
              gym={list.gymById.get(item.gymId)}
              unit={list.unit}
              onToggleExpand={list.onToggleExpand}
              onOpenMenu={list.onOpenMenu}
              onEditWorkout={list.onEditWorkout}
              onShowSetPR={list.onShowSetPR}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <View style={styles.emptyIcon}>
                <History size={26} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>
                {list.emptyMessage === 'search'
                  ? t('history.emptySearch', { query: search.query.trim() })
                  : list.emptyMessage === 'date'
                    ? t('history.emptyDate')
                    : list.emptyMessage === 'gym'
                      ? t('history.emptyGym')
                      : t('history.emptyNone')}
              </Text>
              <Text style={styles.emptySub}>
                Finished workouts show up here with every set, PR and note.
              </Text>
            </View>
          }
        />
      )}

      <UndoToast
        key={undoToast.toastKey}
        visible={undoToast.visible}
        message={undoToast.message}
        actionLabel={undoToast.actionLabel}
        bottomOffset={dockInset}
        onUndo={undoToast.onUndo}
        onExpire={undoToast.onExpire}
      />

      <ActionSheet {...actionSheet} />

      <WorkoutEditModal {...editModal} />

      <RoutineEditorModal {...routineEditor} />

      <WorkoutStartModal {...startModal} />
    </View>
  );
};

/** Memoized so hidden (kept-alive) tabs skip re-rendering when the app shell updates. */
export const HistoryScreen = React.memo(HistoryScreenInner);
