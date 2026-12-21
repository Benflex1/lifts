import React, { useState } from 'react';
import { Modal, View, Text, ScrollView, StyleSheet, ActivityIndicator, Switch } from 'react-native';
import { AppTouchable } from './ui';
import {
  X,
  FileSpreadsheet,
  CheckCircle2,
  Calendar,
  Dumbbell,
  Layers,
  MapPin,
  AlertTriangle,
  ArrowRight,
  Search,
  Plus,
  Edit3,
} from 'lucide-react-native';
import { Exercise, Gym } from '../types';
import { CsvImportPreview } from '../utils/importer/types';
import { ExercisePickerModal } from './ExercisePickerModal';
import { colors } from '../theme';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { useI18n, type MessageKey } from '../i18n';
import { equipmentLabel } from '../workout/exercise-options';
import { sheetChrome } from './sheetChrome';

interface CsvImportModalProps {
  visible: boolean;
  preview: CsvImportPreview | null;
  fileName: string;
  gyms: Gym[];
  selectedGymId: string;
  onSelectGymId: (id: string) => void;
  skipDuplicates: boolean;
  onToggleSkipDuplicates: (skip: boolean) => void;
  onConfirmImport: () => Promise<void>;
  onClose: () => void;
  isImporting: boolean;
  onAssignExercise?: (rawName: string, exercise: Exercise) => void;
  onSetCustomExercise?: (rawName: string) => void;
}

/** One sentence per singular/plural pair, so a line that counts exercises and sets stays whole. */
function sampleMetaKey(exercises: number, sets: number): MessageKey {
  if (exercises === 1) {
    return sets === 1 ? 'data.import.sampleMeta.oneOne' : 'data.import.sampleMeta.oneMany';
  }
  return sets === 1 ? 'data.import.sampleMeta.manyOne' : 'data.import.sampleMeta.manyMany';
}

type AssignmentFilter = 'needs_review' | 'all' | 'matched';

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  visible,
  preview,
  fileName,
  gyms,
  selectedGymId,
  onSelectGymId,
  skipDuplicates,
  onToggleSkipDuplicates,
  onConfirmImport,
  onClose,
  isImporting,
  onAssignExercise,
  onSetCustomExercise,
}) => {
  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.
  const modalA11yRef = useModalAccessibility(visible);
  const { t, tn } = useI18n();
  const [assignmentFilter, setAssignmentFilter] = useState<AssignmentFilter>('needs_review');
  const [pickerTargetRawName, setPickerTargetRawName] = useState<string | null>(null);

  if (!visible || !preview) return null;

  const assignments = preview.exerciseAssignments || [];

  const unassignedCustomCount = assignments.filter(a => a.isCustom || !a.isAutoMatched).length;
  const matchedCount = assignments.filter(a => !a.isCustom && a.isAutoMatched).length;

  const displayedAssignments = assignments.filter(item => {
    if (assignmentFilter === 'needs_review') {
      return item.isCustom || !item.isAutoMatched;
    }
    if (assignmentFilter === 'matched') {
      return !item.isCustom && item.isAutoMatched;
    }
    return true;
  });

  return (
    <>
      <Modal
        visible={visible && pickerTargetRawName === null}
        animationType="slide"
        transparent={true}
        onRequestClose={isImporting ? undefined : onClose}
      >
        <View ref={modalA11yRef} accessibilityViewIsModal style={styles.overlay}>
          <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerTitleRow}>
                <FileSpreadsheet size={22} color={colors.primary} />
                <Text style={styles.headerTitle}>{t('data.import.title')}</Text>
              </View>
              <AppTouchable
                onPress={onClose}
                disabled={isImporting}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel={t('data.import.closeA11y')}
              >
                <X size={20} color={colors.textSecondary} />
              </AppTouchable>
            </View>

            <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
              {/* Source & File Badge */}
              <View style={styles.sourceCard}>
                <View style={styles.sourceInfo}>
                  <Text style={styles.fileNameText} numberOfLines={1}>
                    {fileName}
                  </Text>
                  <View style={styles.sourceBadge}>
                    <Text style={styles.sourceBadgeText}>
                      {t('data.import.detected', { format: preview.formatLabel })}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Metrics Overview */}
              <View style={styles.metricsGrid}>
                <View style={styles.metricBox}>
                  <Calendar size={18} color={colors.primary} />
                  <Text style={styles.metricVal}>
                    {skipDuplicates ? preview.newWorkoutsCount : preview.totalWorkouts}
                  </Text>
                  <Text style={styles.metricLabel}>{t('data.import.metricWorkouts')}</Text>
                </View>

                <View style={styles.metricBox}>
                  <Layers size={18} color={colors.success} />
                  <Text style={styles.metricVal}>{preview.totalSets}</Text>
                  <Text style={styles.metricLabel}>{t('data.import.metricSets')}</Text>
                </View>

                <View style={styles.metricBox}>
                  <Dumbbell size={18} color={colors.warning} />
                  <Text style={styles.metricVal}>{assignments.length}</Text>
                  <Text style={styles.metricLabel}>{t('data.import.metricExercises')}</Text>
                </View>
              </View>

              {/* Date Span */}
              {preview.dateRange && (
                <View style={styles.dateSpanCard}>
                  <Calendar size={16} color={colors.textSecondary} />
                  <Text style={styles.dateSpanText}>
                    {t('data.import.dateSpan', {
                      start: preview.dateRange.start,
                      end: preview.dateRange.end,
                    })}
                  </Text>
                </View>
              )}

              {/* Exercise Review & Assignment Card */}
              <View style={styles.sectionCard}>
                <View style={styles.sectionHeaderRow}>
                  <Dumbbell size={18} color={colors.primary} />
                  <Text style={styles.sectionTitle}>{t('data.import.libraryTitle')}</Text>
                </View>
                <Text style={styles.sectionSubtitle}>{t('data.import.librarySubtitle')}</Text>

                {/* Status Pills */}
                <View style={styles.mappingPillRow}>
                  <View
                    style={[
                      styles.statusPill,
                      { backgroundColor: colors.successSoft, borderColor: colors.successSoft },
                    ]}
                  >
                    <CheckCircle2 size={14} color={colors.success} />
                    <Text style={[styles.statusPillText, { color: colors.success }]}>
                      {t('data.import.matchedPill', { count: preview.matchedExercisesCount })}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.statusPill,
                      unassignedCustomCount > 0
                        ? { backgroundColor: colors.warningSoft, borderColor: colors.warningSoft }
                        : { backgroundColor: colors.surfaceAlt, borderColor: colors.borderStrong },
                    ]}
                  >
                    <Plus
                      size={14}
                      color={unassignedCustomCount > 0 ? colors.warning : colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.statusPillText,
                        {
                          color: unassignedCustomCount > 0 ? colors.warning : colors.textSecondary,
                        },
                      ]}
                    >
                      {t('data.import.customPill', { count: preview.newCustomExercisesCount })}
                    </Text>
                  </View>
                </View>

                {/* Filter Tabs */}
                <View style={styles.filterChipRow}>
                  {unassignedCustomCount > 0 && (
                    <AppTouchable
                      style={[
                        styles.filterChip,
                        assignmentFilter === 'needs_review' && styles.filterChipActiveWarning,
                      ]}
                      onPress={() => setAssignmentFilter('needs_review')}
                      accessibilityRole="button"
                      accessibilityLabel={t('data.import.filterReviewA11y')}
                      accessibilityState={{ selected: assignmentFilter === 'needs_review' }}
                    >
                      <AlertTriangle
                        size={13}
                        color={assignmentFilter === 'needs_review' ? colors.text : colors.warning}
                      />
                      <Text
                        style={[
                          styles.filterChipText,
                          assignmentFilter === 'needs_review'
                            ? styles.filterChipTextActive
                            : { color: colors.warning },
                        ]}
                      >
                        {t('data.import.filterReview', { count: unassignedCustomCount })}
                      </Text>
                    </AppTouchable>
                  )}

                  <AppTouchable
                    style={[
                      styles.filterChip,
                      assignmentFilter === 'all' && styles.filterChipActive,
                    ]}
                    onPress={() => setAssignmentFilter('all')}
                    accessibilityRole="button"
                    accessibilityLabel={t('data.import.filterAllA11y')}
                    accessibilityState={{ selected: assignmentFilter === 'all' }}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        assignmentFilter === 'all' && styles.filterChipTextActive,
                      ]}
                    >
                      {t('data.import.filterAll', { count: assignments.length })}
                    </Text>
                  </AppTouchable>

                  <AppTouchable
                    style={[
                      styles.filterChip,
                      assignmentFilter === 'matched' && styles.filterChipActive,
                    ]}
                    onPress={() => setAssignmentFilter('matched')}
                    accessibilityRole="button"
                    accessibilityLabel={t('data.import.filterMatchedA11y')}
                    accessibilityState={{ selected: assignmentFilter === 'matched' }}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        assignmentFilter === 'matched' && styles.filterChipTextActive,
                      ]}
                    >
                      {t('data.import.filterMatched', { count: matchedCount })}
                    </Text>
                  </AppTouchable>
                </View>

                {/* Assignment Items List */}
                <View style={styles.assignmentList}>
                  {displayedAssignments.length === 0 ? (
                    <View style={styles.emptyFilterBox}>
                      <Text style={styles.emptyFilterText}>
                        {assignmentFilter === 'needs_review'
                          ? t('data.import.allAssigned')
                          : t('data.import.noMatches')}
                      </Text>
                    </View>
                  ) : (
                    displayedAssignments.map(item => {
                      const isCustom = item.isCustom;
                      return (
                        <View
                          key={item.rawName}
                          style={[styles.assignmentCard, isCustom && styles.assignmentCardWarning]}
                        >
                          {/* Top: Raw Name & Tally */}
                          <View style={styles.assignmentTopRow}>
                            <Text style={styles.assignmentRawName} numberOfLines={1}>
                              {item.rawName}
                            </Text>
                            <Text style={styles.assignmentStatsBadge}>
                              {tn('data.import.assignmentStats', item.setCount, {
                                workouts: item.workoutCount,
                              })}
                            </Text>
                          </View>

                          {/* Middle: Mapping Status */}
                          <View style={styles.assignmentTargetRow}>
                            {isCustom ? (
                              <View style={styles.customTargetBadge}>
                                <Plus size={13} color={colors.warning} />
                                <Text style={styles.customTargetText}>
                                  {t('data.import.willCreateCustom', {
                                    equipment: equipmentLabel(
                                      item.assignedExercise.equipment || 'other',
                                      t,
                                    ),
                                  })}
                                </Text>
                              </View>
                            ) : (
                              <View style={styles.matchedTargetBadge}>
                                <CheckCircle2 size={13} color={colors.success} />
                                <Text style={styles.matchedTargetText} numberOfLines={1}>
                                  {item.assignedExercise.name}
                                </Text>
                                <View style={styles.equipmentTag}>
                                  <Text style={styles.equipmentTagText}>
                                    {item.assignedExercise.equipment
                                      ? equipmentLabel(item.assignedExercise.equipment, t)
                                      : t('data.import.equipmentAny')}
                                  </Text>
                                </View>
                              </View>
                            )}
                          </View>

                          {/* Bottom: Action Buttons */}
                          <View style={styles.assignmentActionsRow}>
                            {isCustom ? (
                              <>
                                <AppTouchable
                                  style={styles.actionBtnPrimary}
                                  onPress={() => setPickerTargetRawName(item.rawName)}
                                  accessibilityRole="button"
                                  accessibilityLabel={t('data.import.assignA11y', {
                                    name: item.rawName,
                                  })}
                                >
                                  <Search size={14} color={colors.onPrimary} />
                                  <Text style={styles.actionBtnPrimaryText}>
                                    {t('data.import.selectLibrary')}
                                  </Text>
                                </AppTouchable>

                                <View style={styles.actionBtnStatic}>
                                  <CheckCircle2 size={13} color={colors.textSecondary} />
                                  <Text style={styles.actionBtnStaticText}>
                                    {t('data.import.createCustom')}
                                  </Text>
                                </View>
                              </>
                            ) : (
                              <>
                                <AppTouchable
                                  style={styles.actionBtnSecondary}
                                  onPress={() => setPickerTargetRawName(item.rawName)}
                                  accessibilityRole="button"
                                  accessibilityLabel={t('data.import.changeA11y', {
                                    name: item.rawName,
                                  })}
                                >
                                  <Edit3 size={13} color={colors.primaryLight} />
                                  <Text style={styles.actionBtnSecondaryText}>
                                    {t('data.import.changeExercise')}
                                  </Text>
                                </AppTouchable>

                                {onSetCustomExercise && (
                                  <AppTouchable
                                    style={styles.actionBtnSubtle}
                                    onPress={() => onSetCustomExercise(item.rawName)}
                                    accessibilityRole="button"
                                    accessibilityLabel={t('data.import.makeCustomA11y', {
                                      name: item.rawName,
                                    })}
                                  >
                                    <Plus size={13} color={colors.textSecondary} />
                                    <Text style={styles.actionBtnSubtleText}>
                                      {t('data.import.makeCustom')}
                                    </Text>
                                  </AppTouchable>
                                )}
                              </>
                            )}
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              </View>

              {/* Gym Assignment */}
              {gyms.length > 0 && (
                <View style={styles.sectionCard}>
                  <View style={styles.sectionHeaderRow}>
                    <MapPin size={18} color={colors.primary} />
                    <Text style={styles.sectionTitle}>{t('data.import.gymTitle')}</Text>
                  </View>
                  <Text style={styles.sectionSubtitle}>{t('data.import.gymSubtitle')}</Text>
                  {preview.newGymNames.length > 0 && (
                    <Text style={styles.sectionSubtitle}>
                      {t('data.import.gymFromFile', { names: preview.newGymNames.join(', ') })}
                    </Text>
                  )}
                  <View style={styles.gymList}>
                    {gyms.map(gym => {
                      const isSelected = gym.id === selectedGymId;
                      return (
                        <AppTouchable
                          key={gym.id}
                          style={[styles.gymOption, isSelected && styles.gymOptionSelected]}
                          onPress={() => onSelectGymId(gym.id)}
                          disabled={isImporting}
                          accessibilityRole="radio"
                          accessibilityLabel={t('data.import.gymA11y', { name: gym.name })}
                          accessibilityState={{ selected: isSelected, disabled: isImporting }}
                        >
                          <View
                            style={[
                              styles.gymColorDot,
                              { backgroundColor: gym.color || colors.primary },
                            ]}
                          />
                          <Text
                            style={[
                              styles.gymOptionText,
                              isSelected && styles.gymOptionTextSelected,
                            ]}
                          >
                            {gym.name} {gym.isDefault ? t('data.import.gymDefaultTag') : ''}
                          </Text>
                          {isSelected && <CheckCircle2 size={16} color={colors.primary} />}
                        </AppTouchable>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Duplicate Handling Toggle */}
              {preview.duplicateWorkoutsCount > 0 && (
                <View style={styles.duplicateCard}>
                  <View style={styles.duplicateHeader}>
                    <AlertTriangle size={18} color={colors.warning} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.duplicateTitle}>
                        {tn('data.import.duplicatesFound', preview.duplicateWorkoutsCount)}
                      </Text>
                      <Text style={styles.duplicateSub}>{t('data.import.duplicatesSub')}</Text>
                    </View>
                    <Switch
                      value={skipDuplicates}
                      onValueChange={onToggleSkipDuplicates}
                      disabled={isImporting}
                      trackColor={{ false: colors.control, true: colors.primary }}
                      thumbColor={skipDuplicates ? colors.text : colors.textSecondary}
                    />
                  </View>
                  <Text style={styles.duplicateHint}>
                    {skipDuplicates
                      ? t('data.import.duplicatesSkip')
                      : t('data.import.duplicatesKeep')}
                  </Text>
                </View>
              )}

              {/* Sample Preview List */}
              {preview.sampleWorkouts.length > 0 && (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>
                    {tn('data.import.previewTitle', preview.sampleWorkouts.length)}
                  </Text>
                  {preview.sampleWorkouts.map((w, idx) => (
                    <View key={idx} style={styles.sampleItem}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.sampleName}>{w.name}</Text>
                        <Text style={styles.sampleMeta}>
                          {t(sampleMetaKey(w.exerciseCount, w.setCount), {
                            date: w.date,
                            exercises: w.exerciseCount,
                            sets: w.setCount,
                          })}
                        </Text>
                      </View>
                      <Text style={styles.sampleVol}>{Math.round(w.volumeKg)} kg</Text>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>

            {/* Footer Action Buttons */}
            <View style={styles.footer}>
              <AppTouchable
                style={styles.cancelBtn}
                onPress={onClose}
                disabled={isImporting}
                accessibilityRole="button"
                accessibilityLabel={t('data.import.cancelA11y')}
                accessibilityState={{ disabled: isImporting }}
              >
                <Text style={styles.cancelBtnText}>{t('common.cancel')}</Text>
              </AppTouchable>

              <AppTouchable
                style={[
                  styles.confirmBtn,
                  (isImporting || (skipDuplicates && preview.newWorkoutsCount === 0)) &&
                    styles.confirmBtnDisabled,
                ]}
                onPress={onConfirmImport}
                disabled={isImporting || (skipDuplicates && preview.newWorkoutsCount === 0)}
                accessibilityRole="button"
                accessibilityLabel={t('data.import.confirmA11y')}
                accessibilityState={{
                  disabled: isImporting || (skipDuplicates && preview.newWorkoutsCount === 0),
                  busy: isImporting,
                }}
              >
                {isImporting ? (
                  <ActivityIndicator size="small" color={colors.text} />
                ) : (
                  <>
                    <Text style={styles.confirmBtnText}>
                      {tn(
                        'data.import.confirm',
                        skipDuplicates ? preview.newWorkoutsCount : preview.totalWorkouts,
                      )}
                    </Text>
                    <ArrowRight size={18} color={colors.text} />
                  </>
                )}
              </AppTouchable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Exercise Picker Modal for manual exercise selection */}
      {pickerTargetRawName && onAssignExercise && (
        <ExercisePickerModal
          visible={pickerTargetRawName !== null}
          title={t('data.import.assignTitle', { name: pickerTargetRawName })}
          multiSelect={false}
          onClose={() => setPickerTargetRawName(null)}
          onSelectExercise={selectedExercise => {
            onAssignExercise(pickerTargetRawName, selectedExercise);
            setPickerTargetRawName(null);
          }}
        />
      )}
    </>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...sheetChrome.scrim,
    justifyContent: 'flex-end',
  },
  container: {
    ...sheetChrome.sheet,
    maxHeight: '92%',
    display: 'flex',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: colors.border,
  },
  body: {
    flexShrink: 1,
  },
  bodyContent: {
    padding: 18,
    gap: 14,
  },
  sourceCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  sourceInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fileNameText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    marginRight: 10,
  },
  sourceBadge: {
    backgroundColor: colors.primarySoft,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  sourceBadgeText: {
    color: colors.primaryLight,
    fontSize: 12,
    fontWeight: '700',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  metricBox: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    gap: 4,
  },
  metricVal: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  metricLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  dateSpanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceSunken,
    padding: 10,
    borderRadius: 8,
  },
  dateSpanText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  sectionCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  sectionSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 10,
    lineHeight: 18,
  },
  mappingPillRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  filterChipRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: colors.surfaceSunken,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipActiveWarning: {
    backgroundColor: colors.warning,
    borderColor: colors.warning,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  filterChipTextActive: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
  assignmentList: {
    gap: 10,
  },
  emptyFilterBox: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceSunken,
    borderRadius: 8,
  },
  emptyFilterText: {
    color: colors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },
  assignmentCard: {
    backgroundColor: colors.surfaceSunken,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 8,
  },
  assignmentCardWarning: {
    borderColor: colors.warningSoft,
    backgroundColor: colors.warningSoft,
  },
  assignmentTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  assignmentRawName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
    marginRight: 10,
  },
  assignmentStatsBadge: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    backgroundColor: colors.border,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  assignmentTargetRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  matchedTargetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  matchedTargetText: {
    color: colors.success,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  equipmentTag: {
    backgroundColor: colors.successSoft,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  equipmentTagText: {
    textTransform: 'capitalize',
    color: colors.successLight,
    fontSize: 10,
    fontWeight: '700',
  },
  customTargetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  customTargetText: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: '600',
  },
  assignmentActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  actionBtnPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    minHeight: 38,
  },
  actionBtnPrimaryText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  actionBtnSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.primary,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    minHeight: 38,
  },
  actionBtnSecondaryText: {
    color: colors.primaryLight,
    fontSize: 12,
    fontWeight: '600',
  },
  actionBtnSubtle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: colors.border,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    minHeight: 38,
  },
  actionBtnSubtleText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  actionBtnStatic: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  actionBtnStaticText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '500',
  },
  gymList: {
    gap: 8,
  },
  gymOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.surfaceSunken,
    gap: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  gymOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.surfaceAlt,
  },
  gymColorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  gymOptionText: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  gymOptionTextSelected: {
    color: colors.text,
    fontWeight: '700',
  },
  duplicateCard: {
    backgroundColor: colors.warningSoft,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.warningSoft,
  },
  duplicateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  duplicateTitle: {
    color: colors.warning,
    fontSize: 13,
    fontWeight: '700',
  },
  duplicateSub: {
    color: colors.textSoft,
    fontSize: 11,
    marginTop: 2,
  },
  duplicateHint: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 8,
  },
  sampleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
  },
  sampleName: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  sampleMeta: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  sampleVol: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    padding: 18,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 12,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    color: colors.textSoft,
    fontWeight: '600',
    fontSize: 14,
  },
  confirmBtn: {
    flex: 2,
    flexDirection: 'row',
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  confirmBtnDisabled: {
    backgroundColor: colors.control,
    opacity: 0.6,
  },
  confirmBtnText: {
    color: colors.onPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
});
