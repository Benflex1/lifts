import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, TextInput, FlatList, StyleSheet, ActivityIndicator } from 'react-native';
import { AppTouchable } from '../components/ui';
import { Search, X, Plus } from 'lucide-react-native';
import { Exercise, ExerciseGymScope } from '../types';
import { reportError } from '../utils/errorReporting';
import { getExerciseGymScope } from '../database/db';
import { useSettings } from '../context/SettingsContext';
import { useExerciseCatalog } from '../hooks/useExerciseCatalog';
import { useGymProfiles } from '../hooks/useGymProfiles';
import { ALL_FILTER, MUSCLE_GROUPS, EQUIPMENT_LIST } from '../workout/exercise-options';
import { CustomExerciseModal, CustomExerciseSaveMode } from '../components/CustomExerciseModal';
import { ExerciseScopeModal } from '../components/ExerciseScopeModal';
import { ExerciseDetailModal } from '../components/ExerciseDetailModal';

import { colors } from '../theme';
import { ExerciseFilterBar } from '../components/ExerciseFilterBar';
import { IconButton, ScreenHeader } from '../components/ui';
import {
  EXERCISE_LIST_PERFORMANCE_PROPS,
  ExerciseListRow,
  ExerciseSectionHeader,
} from '../components/ExerciseListRow';
import { useExerciseUsage } from '../hooks/useExerciseUsage';
import { useReloadOnActivate } from '../hooks/useReloadOnActivate';
import { useI18n } from '../i18n';
import { buildExerciseListRows } from '../utils/exercise-sections';
import { useStableCallback } from '../hooks/useStableCallback';
import { GlassSurface } from '../components/glass/GlassSurface';
import { useDockInset } from '../navigation/dockInset';

const ExercisesScreenInner: React.FC = () => {
  const dockInset = useDockInset();
  const { t } = useI18n();
  const { gymTrackingEnabled, favouriteExerciseIds } = useSettings();
  const favouriteSet = useMemo(() => new Set(favouriteExerciseIds), [favouriteExerciseIds]);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState(ALL_FILTER);
  const [selectedEquipment, setSelectedEquipment] = useState(ALL_FILTER);
  const {
    exercises,
    loading: initialLoading,
    reload: reloadExercises,
  } = useExerciseCatalog({
    query: debouncedQuery,
    muscle: selectedMuscle,
    equipment: selectedEquipment,
  });

  // Usage loads on mount and whenever the tab is activated, not per keystroke.
  const { usage, reload: reloadUsage } = useExerciseUsage(true);
  useReloadOnActivate(() => void reloadUsage());

  // Sections only apply while the search text is empty.
  const rows = useMemo(
    () =>
      buildExerciseListRows(exercises, usage, favouriteExerciseIds, debouncedQuery, {
        favourites: t('exercises.sectionFavourites'),
        recent: t('exercises.sectionRecent'),
        rest: t('exercises.sectionAll'),
      }),
    [exercises, usage, favouriteExerciseIds, debouncedQuery, t],
  );

  // Selected exercise for detail view
  const [activeDetail, setActiveDetail] = useState<Exercise | null>(null);

  // Custom exercise modal (create & edit)
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);

  // Exercise scope management
  const { gyms, reload: reloadGyms } = useGymProfiles();
  const [exerciseScope, setExerciseScope] = useState<ExerciseGymScope | null>(null);
  const [showScopeModal, setShowScopeModal] = useState(false);
  const [scopeRefreshKey, setScopeRefreshKey] = useState(0);

  const handleOpenScope = async () => {
    if (!activeDetail) return;
    try {
      const [, scope] = await Promise.all([reloadGyms(), getExerciseGymScope(activeDetail.id)]);
      setExerciseScope(scope);
      setShowScopeModal(true);
    } catch (e) {
      reportError(e, { scope: 'exercises.scope-details' });
    }
  };

  const handleScopeSaved = (scope: ExerciseGymScope | null) => {
    setExerciseScope(scope);
    setScopeRefreshKey(k => k + 1);
  };

  useEffect(() => {
    if (!gymTrackingEnabled) setShowScopeModal(false);
  }, [gymTrackingEnabled]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 120);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleOpenAddCustom = () => {
    setEditingExercise(null);
    setShowCustomModal(true);
  };

  const onRowPress = useStableCallback((item: Exercise) => setActiveDetail(item));
  const onRowEdit = useStableCallback((item: Exercise) => handleOpenEditCustom(item));

  const handleOpenEditCustom = (exercise: Exercise) => {
    setEditingExercise(exercise);
    setShowCustomModal(true);
  };

  const closeCustomModal = () => {
    setShowCustomModal(false);
    setEditingExercise(null);
  };

  const handleCustomSaved = async (saved: Exercise, mode: CustomExerciseSaveMode) => {
    await reloadExercises();
    if (mode === 'deleted') {
      // The detail sheet that opened the editor shows an exercise that no longer exists.
      if (activeDetail?.id === saved.id) {
        setActiveDetail(null);
        setShowScopeModal(false);
      }
      return;
    }
    if (mode === 'created' || activeDetail?.id === saved.id) {
      setActiveDetail(saved);
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={t('exercises.title')}
        right={
          <IconButton
            icon={Plus}
            tone="primary"
            onPress={handleOpenAddCustom}
            accessibilityLabel={t('exercises.createCustom')}
          />
        }
      />

      {/* Search Bar */}
      <GlassSurface material="regular" lens radius={24} style={styles.searchRow}>
        <Search size={18} color={colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          placeholder={t('exercises.searchPlaceholder')}
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
        {searchQuery.length > 0 && (
          <AppTouchable
            onPress={() => setSearchQuery('')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={t('exercises.clearSearch')}
          >
            <X size={16} color={colors.textSecondary} />
          </AppTouchable>
        )}
      </GlassSurface>

      <ExerciseFilterBar
        muscles={MUSCLE_GROUPS}
        equipment={EQUIPMENT_LIST}
        selectedMuscle={selectedMuscle}
        selectedEquipment={selectedEquipment}
        onSelectMuscle={setSelectedMuscle}
        onSelectEquipment={setSelectedEquipment}
      />

      {/* Exercise List */}
      {initialLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={row => row.key}
          contentContainerStyle={[styles.listContent, { paddingBottom: dockInset }]}
          keyboardShouldPersistTaps="handled"
          {...EXERCISE_LIST_PERFORMANCE_PROPS}
          renderItem={({ item: row }) =>
            row.type === 'header' ? (
              <ExerciseSectionHeader title={row.title} />
            ) : (
              <ExerciseListRow
                exercise={row.exercise}
                onPress={onRowPress}
                onEdit={onRowEdit}
                favourite={favouriteSet.has(row.exercise.id)}
                showChevron
              />
            )
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>{t('exercises.empty')}</Text>
            </View>
          }
        />
      )}

      {/* Exercise Detail Modal */}
      <ExerciseDetailModal
        visible={activeDetail !== null}
        exercise={activeDetail}
        onClose={() => {
          setActiveDetail(null);
          setShowScopeModal(false);
        }}
        onEditCustom={handleOpenEditCustom}
        onEditScope={handleOpenScope}
        onHistoryTransferred={reloadExercises}
        refreshKey={scopeRefreshKey}
      />

      <ExerciseScopeModal
        visible={gymTrackingEnabled && showScopeModal && activeDetail !== null}
        exercise={activeDetail}
        gyms={gyms}
        scope={exerciseScope}
        onClose={() => setShowScopeModal(false)}
        onSaved={handleScopeSaved}
      />

      {/* Create / Edit Custom Exercise */}
      <CustomExerciseModal
        visible={showCustomModal}
        exercise={editingExercise}
        allowDelete
        onClose={closeCustomModal}
        onSaved={handleCustomSaved}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    height: 48,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    paddingVertical: 0,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 120,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 15,
  },
});

/** Memoized so hidden (kept-alive) tabs skip re-rendering when the app shell updates. */
export const ExercisesScreen = React.memo(ExercisesScreenInner);
