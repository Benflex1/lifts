import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import { X, Check, Layers, Trash2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { bestEffortHaptic } from '../utils/haptics';
import { getSupersetMetadata } from '../workout/supersets';
import { equipmentLabel, muscleLabel } from '../workout/exercise-options';
import { useI18n } from '../i18n';
import { colors } from '../theme';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';

export interface SupersetModalExerciseItem {
  id: string;
  name: string;
  category?: string;
  equipment?: string;
  supersetId?: string;
  targetSets?: number;
  setsCount?: number;
}

interface SupersetModalProps {
  visible: boolean;
  currentExerciseId: string | null;
  exercises: SupersetModalExerciseItem[];
  onClose: () => void;
  onSaveSuperset: (selectedExerciseIds: string[]) => void;
  onUngroupSuperset: (exerciseId: string) => void;
}

export const SupersetModal: React.FC<SupersetModalProps> = ({
  visible,
  currentExerciseId,
  exercises,
  onClose,
  onSaveSuperset,
  onUngroupSuperset,
}) => {
  const { t, tn } = useI18n();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Current exercise being edited
  const currentEx = useMemo(
    () => exercises.find(e => e.id === currentExerciseId),
    [exercises, currentExerciseId],
  );

  const isInExistingSuperset = Boolean(currentEx?.supersetId);

  // Group metadata to show badges for existing supersets
  const supersetMetaMap = useMemo(() => {
    return getSupersetMetadata(exercises, t);
  }, [exercises, t]);

  const currentGroupMeta = currentExerciseId ? supersetMetaMap.get(currentExerciseId) : undefined;

  // Initialize selection when modal opens
  useEffect(() => {
    if (!visible || !currentExerciseId) return;

    if (currentEx?.supersetId) {
      // Pre-select all members of this exercise's superset group
      const existingMembers = exercises
        .filter(e => e.supersetId === currentEx.supersetId)
        .map(e => e.id);
      setSelectedIds(new Set(existingMembers));
    } else {
      // Pre-select the current exercise
      setSelectedIds(new Set([currentExerciseId]));
    }
  }, [visible, currentExerciseId, currentEx?.supersetId, exercises]);

  const toggleExercise = (id: string) => {
    if (Platform.OS !== 'web') {
      bestEffortHaptic(() => Haptics.selectionAsync());
    }
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSave = () => {
    if (selectedIds.size < 2) return;
    if (Platform.OS !== 'web') {
      bestEffortHaptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
    }
    onSaveSuperset(Array.from(selectedIds));
    onClose();
  };

  const handleUngroup = () => {
    if (!currentExerciseId) return;
    if (Platform.OS !== 'web') {
      bestEffortHaptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
    }
    onUngroupSuperset(currentExerciseId);
    onClose();
  };

  const canSave = selectedIds.size >= 2;
  const isGiant = selectedIds.size >= 3;

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(visible);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View ref={modalA11yRef} accessibilityViewIsModal style={styles.overlay}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View
                style={[
                  styles.iconWrap,
                  {
                    backgroundColor: currentGroupMeta
                      ? `${currentGroupMeta.color}22`
                      : colors.purpleSoft,
                  },
                ]}
              >
                <Layers
                  size={18}
                  color={currentGroupMeta ? currentGroupMeta.color : colors.purple}
                />
              </View>
              <View>
                <Text style={styles.title}>
                  {isInExistingSuperset
                    ? currentGroupMeta?.label || t('superset.edit')
                    : t('superset.create')}
                </Text>
                <Text style={styles.subtitle}>{t('superset.subtitle')}</Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={t('superset.closeA11y')}
            >
              <X size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Exercise List */}
          <ScrollView
            style={styles.exerciseList}
            contentContainerStyle={styles.exerciseListContent}
          >
            {exercises.map(item => {
              const isSelected = selectedIds.has(item.id);
              const otherMeta = supersetMetaMap.get(item.id);
              const isOtherGroup =
                otherMeta && (!currentEx?.supersetId || otherMeta.groupId !== currentEx.supersetId);

              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.exerciseRow, isSelected && styles.exerciseRowSelected]}
                  onPress={() => toggleExercise(item.id)}
                  activeOpacity={0.7}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={t(
                    isSelected ? 'superset.rowSelectedA11y' : 'superset.rowNotSelectedA11y',
                    { name: item.name },
                  )}
                >
                  {/* Checkbox */}
                  <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                    {isSelected && <Check size={13} color={colors.text} strokeWidth={3} />}
                  </View>

                  {/* Exercise Info */}
                  <View style={styles.exerciseInfo}>
                    <Text style={[styles.exerciseName, isSelected && styles.exerciseNameSelected]}>
                      {item.name}
                    </Text>
                    <View style={styles.exerciseMetaRow}>
                      {Boolean(item.category || item.equipment) && (
                        <Text style={styles.exerciseMetaText}>
                          {[
                            item.category && muscleLabel(item.category, t),
                            item.equipment && equipmentLabel(item.equipment, t),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      )}
                      {Boolean(item.targetSets || item.setsCount) && (
                        <Text style={styles.exerciseSetsText}>
                          ·{' '}
                          {item.targetSets
                            ? tn('superset.setsPlanned', item.targetSets)
                            : tn('history.card.sets', item.setsCount ?? 0)}
                        </Text>
                      )}
                    </View>
                  </View>

                  {/* Group Tag / Badge if in another group */}
                  {isOtherGroup && !isSelected && (
                    <View style={[styles.otherGroupBadge, { borderColor: otherMeta.color }]}>
                      <Text style={[styles.otherGroupBadgeText, { color: otherMeta.color }]}>
                        {otherMeta.label}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Summary / Tip Banner */}
          <View style={styles.summaryBar}>
            <Text style={styles.summaryText}>
              {selectedIds.size === 0
                ? t('superset.tipEmpty')
                : selectedIds.size === 1
                  ? t('superset.tipOne')
                  : t(isGiant ? 'superset.summaryGiant' : 'superset.summarySuperset', {
                      count: selectedIds.size,
                    })}
            </Text>
          </View>

          {/* Bottom Actions */}
          <View style={styles.footerActions}>
            {isInExistingSuperset && (
              <TouchableOpacity
                style={styles.ungroupBtn}
                onPress={handleUngroup}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel={t('superset.ungroupA11y')}
              >
                <Trash2 size={16} color={colors.danger} />
                <Text style={styles.ungroupBtnText}>{t('superset.ungroup')}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
              disabled={!canSave}
              onPress={handleSave}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel={t(
                isInExistingSuperset ? 'superset.saveA11y' : 'superset.createA11y',
              )}
            >
              <Layers size={16} color={canSave ? colors.text : colors.textMuted} />
              <Text style={[styles.saveBtnText, !canSave && styles.saveBtnTextDisabled]}>
                {t(isInExistingSuperset ? 'superset.save' : 'superset.createButton', {
                  count: selectedIds.size,
                })}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...sheetChrome.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    ...sheetChrome.dialog,
    width: '100%',
    maxWidth: 440,
    maxHeight: '85%',
    overflow: 'hidden',
    display: 'flex',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...sheetChrome.title,
  },
  subtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  exerciseList: {
    flexGrow: 0,
    maxHeight: 380,
  },
  exerciseListContent: {
    padding: 12,
    gap: 8,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    gap: 12,
  },
  exerciseRowSelected: {
    backgroundColor: colors.purpleSoft,
    borderColor: colors.purple,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.textFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    backgroundColor: colors.purple,
    borderColor: colors.purple,
  },
  exerciseInfo: {
    flex: 1,
  },
  exerciseName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  exerciseNameSelected: {
    color: colors.text,
  },
  exerciseMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  exerciseMetaText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  exerciseSetsText: {
    fontSize: 12,
    color: colors.textMuted,
    marginLeft: 2,
  },
  otherGroupBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    backgroundColor: colors.surfaceAlt,
  },
  otherGroupBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  summaryBar: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.surfaceSunken,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  summaryText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.purpleLight,
    textAlign: 'center',
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 10,
    backgroundColor: colors.surfaceSunken,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  ungroupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.dangerSoft,
    backgroundColor: colors.dangerSoft,
  },
  ungroupBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.danger,
  },
  saveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: colors.purple,
  },
  saveBtnDisabled: {
    backgroundColor: colors.borderStrong,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  saveBtnTextDisabled: {
    color: colors.textMuted,
  },
});
