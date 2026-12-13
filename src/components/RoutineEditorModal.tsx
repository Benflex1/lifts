import React, { useState, useEffect, useMemo } from 'react';
import { Modal, View, Text, TextInput, ScrollView, StyleSheet } from 'react-native';
import { AppTouchable } from './ui';
import { useDialog } from '../context/DialogContext';
import { useSettings } from '../context/SettingsContext';
import { useI18n, type MessageKey, type Translate } from '../i18n';
import { equipmentLabel, muscleLabel } from '../workout/exercise-options';
import {
  X,
  Plus,
  Trash2,
  Dumbbell,
  Clock,
  ChevronUp,
  ChevronDown,
  Minus,
  Folder,
  Layers,
  Sparkles,
  ArrowRightLeft,
  Copy,
  Timer,
  Check,
  MoreHorizontal,
} from 'lucide-react-native';
import { Exercise, Routine } from '../types';
import { ExercisePickerModal } from './ExercisePickerModal';
import { ExerciseVisual } from './MemoizedExerciseVisual';
import { RestTimeWheelModal } from './RestTimeWheelModal';
import { getExerciseRowViewModel } from '../utils/exercise-ui';
import { saveRoutine } from '../database/db';
import { validateTargetReps } from '../workout/sets';
import { SupersetModal } from './SupersetModal';
import {
  getSupersetMetadata,
  unlinkExerciseFromGroup,
  setSupersetGroupInList,
} from '../workout/supersets';
import { colors } from '../theme';
import { ActionSheet, IconButton } from './ui';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';
import type { RoutineDraft } from '../workout/routine-from-workout';
import {
  resolveRoutineEditorStart,
  type RoutineDraftExercise,
} from '../workout/routine-editor-state';

interface Props {
  visible: boolean;
  routineToEdit?: Routine | null;
  existingFolders?: string[];
  /** Prefill for a new routine; ignored while a routine is being edited. */
  initialDraft?: RoutineDraft;
  onClose: () => void;
  onSaved: () => void;
}

/** Preset folder names, as keys: the chosen name is written to storage in the language in force. */
const PRESET_FOLDER_KEYS: MessageKey[] = [
  'routines.editor.presetFolder.pushPullLegs',
  'routines.editor.presetFolder.upperLower',
  'routines.editor.presetFolder.fullBody',
  'routines.editor.presetFolder.arnoldSplit',
  'routines.editor.presetFolder.chestTriceps',
  'routines.editor.presetFolder.backBiceps',
  'routines.editor.presetFolder.legsCore',
];

interface RepPresetOption {
  /** The stored target text. */
  label: string;
  descriptionKey: MessageKey;
}

const REP_PRESET_OPTIONS: RepPresetOption[] = [
  { label: '5', descriptionKey: 'routines.editor.repPreset.heavyStrength' },
  { label: '6-8', descriptionKey: 'routines.editor.repPreset.strengthHypertrophy' },
  { label: '8-10', descriptionKey: 'routines.editor.repPreset.hypertrophyMass' },
  { label: '8-12', descriptionKey: 'routines.editor.repPreset.standardHypertrophy' },
  { label: '10-12', descriptionKey: 'routines.editor.repPreset.highVolume' },
  { label: '12-15', descriptionKey: 'routines.editor.repPreset.endurancePump' },
  { label: '15-20', descriptionKey: 'routines.editor.repPreset.highRep' },
  { label: 'AMRAP', descriptionKey: 'routines.editor.repPreset.amrap' }, // i18n-ignore: stored target text
];

/** '1:30' style rest time shown on the detailed card. */
function restClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Rest label of the compact row, '1m 30s' or the translated off word. */
function compactRestLabel(seconds: number, t: Translate): string {
  return seconds > 0
    ? t('common.duration.minutes', { minutes: Math.floor(seconds / 60), seconds: seconds % 60 })
    : t('routines.editor.restOffShort');
}

export const RoutineEditorModal: React.FC<Props> = ({
  visible,
  routineToEdit,
  existingFolders = [],
  initialDraft,
  onClose,
  onSaved,
}) => {
  const { notify } = useDialog();
  const { t, tn } = useI18n();
  const { defaultRestSeconds } = useSettings();
  const [name, setName] = useState('');
  const [folderName, setFolderName] = useState('');
  const [notes, setNotes] = useState('');
  const [draftExercises, setDraftExercises] = useState<RoutineDraftExercise[]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'detailed' | 'compact'>('detailed');
  const [restWheelIndex, setRestWheelIndex] = useState<number | null>(null);
  const [repDropdownIndex, setRepDropdownIndex] = useState<number | null>(null);
  const [menuIndex, setMenuIndex] = useState<number | null>(null);

  useEffect(() => {
    const start = resolveRoutineEditorStart(
      routineToEdit,
      initialDraft,
      idx => `rde-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    );
    setName(start.name);
    setFolderName(start.folderName);
    setNotes(start.notes);
    setDraftExercises(start.exercises);
  }, [routineToEdit, initialDraft, visible]);

  const [supersetModalExerciseId, setSupersetModalExerciseId] = useState<string | null>(null);

  const supersetMetaMap = useMemo(
    () => getSupersetMetadata(draftExercises, t),
    [draftExercises, t],
  );

  const supersetModalExercises = useMemo(() => {
    return draftExercises.map(e => ({
      id: e.id,
      name: e.exercise.name,
      category: e.exercise.category,
      equipment: e.exercise.equipment,
      supersetId: e.supersetId,
      targetSets: e.targetSets,
    }));
  }, [draftExercises]);

  const handleSaveSupersetGroup = (selectedIds: string[]) => {
    const fallbackId = `ss-routine-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setDraftExercises(prev => setSupersetGroupInList(prev, selectedIds, fallbackId));
  };

  const handleUngroupSupersetById = (exerciseId: string) => {
    const targetIdx = draftExercises.findIndex(e => e.id === exerciseId);
    if (targetIdx !== -1) {
      setDraftExercises(prev => unlinkExerciseFromGroup(prev, targetIdx));
    }
  };

  const handleUnlinkSuperset = (index: number) => {
    setDraftExercises(prev => unlinkExerciseFromGroup(prev, index));
  };

  const handleAddExercise = (exercise: Exercise) => {
    setDraftExercises(prev => [
      ...prev,
      {
        id: `rde-${Date.now()}-${prev.length}-${Math.random().toString(36).slice(2, 7)}`,
        exercise,
        targetSets: 3,
        targetReps: '8-12',
        restTimerSeconds: defaultRestSeconds,
      },
    ]);
  };

  const handleStartReplace = (index: number) => {
    setReplacingIndex(index);
    setShowPicker(true);
  };

  const handleExerciseSelected = (exercise: Exercise) => {
    if (replacingIndex !== null) {
      setDraftExercises(prev =>
        prev.map((item, idx) => (idx === replacingIndex ? { ...item, exercise } : item)),
      );
      setReplacingIndex(null);
    } else {
      handleAddExercise(exercise);
    }
  };

  const handleAddMultipleExercises = (exercises: Exercise[]) => {
    if (replacingIndex !== null && exercises.length > 0) {
      setDraftExercises(prev =>
        prev.map((item, idx) =>
          idx === replacingIndex ? { ...item, exercise: exercises[0] } : item,
        ),
      );
      setReplacingIndex(null);
    } else {
      const newItems: RoutineDraftExercise[] = exercises.map((ex, i) => ({
        id: `rde-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        exercise: ex,
        targetSets: 3,
        targetReps: '8-12',
        restTimerSeconds: defaultRestSeconds,
      }));
      setDraftExercises(prev => [...prev, ...newItems]);
    }
  };

  const handleDuplicateExercise = (index: number) => {
    setDraftExercises(prev => {
      const item = prev[index];
      if (!item) return prev;
      const duplicate: RoutineDraftExercise = {
        id: `rde-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        exercise: item.exercise,
        targetSets: item.targetSets,
        targetReps: item.targetReps,
        restTimerSeconds: item.restTimerSeconds,
        supersetId: undefined,
      };
      const next = [...prev];
      next.splice(index + 1, 0, duplicate);
      return next;
    });
  };

  const handleSaveRestWheel = (seconds: number, applyToAll?: boolean) => {
    if (applyToAll) {
      setDraftExercises(prev => prev.map(item => ({ ...item, restTimerSeconds: seconds })));
    } else if (restWheelIndex !== null) {
      setDraftExercises(prev =>
        prev.map((item, idx) =>
          idx === restWheelIndex ? { ...item, restTimerSeconds: seconds } : item,
        ),
      );
    }
  };

  const handleRemoveExercise = (index: number) => {
    setDraftExercises(prev => {
      const target = prev[index];
      const oldId = target?.supersetId;
      const updated = prev.filter((_, idx) => idx !== index);
      if (oldId) {
        const remaining = updated.filter(item => item.supersetId === oldId);
        if (remaining.length < 2) {
          return updated.map(item =>
            item.supersetId === oldId ? { ...item, supersetId: undefined } : item,
          );
        }
      }
      return updated;
    });
  };

  const handleMoveUp = (index: number) => {
    if (index <= 0) return;
    setDraftExercises(prev => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[index - 1];
      next[index - 1] = temp;
      return next;
    });
  };

  const handleMoveDown = (index: number) => {
    if (index >= draftExercises.length - 1) return;
    setDraftExercises(prev => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[index + 1];
      next[index + 1] = temp;
      return next;
    });
  };

  const handleSetTargetSets = (index: number, sets: number) => {
    setDraftExercises(prev =>
      prev.map((item, idx) => (idx === index ? { ...item, targetSets: sets } : item)),
    );
  };

  const handleUpdateSets = (index: number, delta: number) => {
    setDraftExercises(prev =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const updated = Math.max(1, Math.min(20, item.targetSets + delta));
        return { ...item, targetSets: updated };
      }),
    );
  };

  const handleUpdateReps = (index: number, reps: string) => {
    setDraftExercises(prev =>
      prev.map((item, idx) => (idx === index ? { ...item, targetReps: reps } : item)),
    );
  };

  const handleSelectFolder = (f: string) => {
    if (folderName.toLowerCase() === f.toLowerCase()) {
      setFolderName('');
    } else {
      setFolderName(f);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      notify({ title: t('common.error'), message: t('routines.editor.nameRequired') });
      return;
    }
    if (draftExercises.length === 0) {
      notify({ title: t('common.error'), message: t('routines.editor.exercisesRequired') });
      return;
    }

    for (const e of draftExercises) {
      const repVal = validateTargetReps(e.targetReps, t);
      if (!repVal.isValid) {
        notify({
          title: t('routines.editor.invalidTargetTitle'),
          message: t('routines.editor.invalidTargetMessage', {
            exercise: e.exercise.name,
            error: repVal.error ?? '',
          }),
        });
        return;
      }
    }

    await saveRoutine(
      name.trim(),
      folderName.trim(),
      draftExercises.map(e => ({
        exerciseId: e.exercise.id,
        targetSets: e.targetSets,
        targetReps: e.targetReps,
        restTimerSeconds: e.restTimerSeconds,
        supersetId: e.supersetId,
      })),
      notes.trim(),
      routineToEdit?.id,
    );

    onSaved();
    onClose();
  };

  // Combine unique folders
  const allFolderSuggestions = Array.from(
    new Set([...existingFolders.filter(Boolean), ...PRESET_FOLDER_KEYS.map(key => t(key))]),
  );

  // Live Summary
  const totalSets = draftExercises.reduce((sum, e) => sum + (e.targetSets || 0), 0);
  const estimatedMins = Math.round(totalSets * 2.2);

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(visible);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View ref={modalA11yRef} accessibilityViewIsModal style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <AppTouchable
            onPress={onClose}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={t('routines.editor.closeA11y')}
          >
            <X size={24} color={colors.textSecondary} />
          </AppTouchable>
          <Text style={styles.headerTitle}>
            {routineToEdit ? t('routines.editRoutine') : t('routines.createRoutine')}
          </Text>
          <AppTouchable
            onPress={handleSave}
            style={styles.saveHeaderBtn}
            accessibilityRole="button"
            accessibilityLabel={t('routines.editor.saveA11y')}
          >
            <Text style={styles.saveHeaderBtnText}>{t('common.save')}</Text>
          </AppTouchable>
        </View>

        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Routine Name & Folder */}
          <View style={styles.inputCard}>
            <Text style={styles.fieldLabel}>{t('routines.editor.nameLabel')}</Text>
            <TextInput
              style={styles.textInput}
              placeholder={t('routines.editor.namePlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={name}
              onChangeText={setName}
            />

            <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
              {t('routines.editor.folderLabel')}
            </Text>
            <TextInput
              style={styles.textInput}
              placeholder={t('routines.editor.folderPlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={folderName}
              onChangeText={setFolderName}
            />

            {/* Folder Preset Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.folderPresetScroll}
              style={{ marginTop: 8 }}
              keyboardShouldPersistTaps="handled"
            >
              {allFolderSuggestions.map(f => {
                const isSelected = folderName.toLowerCase() === f.toLowerCase();
                return (
                  <AppTouchable
                    key={f}
                    style={[styles.folderPresetChip, isSelected && styles.folderPresetChipActive]}
                    onPress={() => handleSelectFolder(f)}
                    accessibilityRole="button"
                    accessibilityLabel={t('routines.editor.folderChipA11y', { name: f })}
                    accessibilityState={{ selected: isSelected }}
                  >
                    <Folder
                      size={11}
                      color={isSelected ? colors.onPrimary : colors.textSecondary}
                      style={{ marginRight: 4 }}
                    />
                    <Text
                      style={[styles.folderPresetText, isSelected && styles.folderPresetTextActive]}
                    >
                      {f}
                    </Text>
                  </AppTouchable>
                );
              })}
            </ScrollView>

            <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
              {t('routines.editor.notesLabel')}
            </Text>
            <TextInput
              style={[styles.textInput, { height: 64, textAlignVertical: 'top' }]}
              placeholder={t('routines.editor.notesPlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={notes}
              onChangeText={setNotes}
              multiline
            />
          </View>

          {/* Routine Overview Summary Banner */}
          {draftExercises.length > 0 && (
            <View style={styles.summaryBar}>
              <View style={styles.summaryBadge}>
                <Layers size={14} color={colors.textMuted} />
                <Text style={styles.summaryBadgeText}>
                  {tn('routines.editor.summaryExercises', draftExercises.length)}
                </Text>
              </View>
              <Text style={styles.summaryDot}>·</Text>
              <View style={styles.summaryBadge}>
                <Dumbbell size={14} color={colors.textMuted} />
                <Text style={styles.summaryBadgeText}>
                  {tn('routines.editor.summarySets', totalSets)}
                </Text>
              </View>
              <Text style={styles.summaryDot}>·</Text>
              <View style={styles.summaryBadge}>
                <Clock size={14} color={colors.textMuted} />
                <Text style={styles.summaryBadgeText}>
                  {t('routines.editor.summaryMinutes', { minutes: estimatedMins })}
                </Text>
              </View>
            </View>
          )}

          {/* Exercises Section Header */}
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderLeft}>
              <Text style={styles.sectionTitle}>
                {t('routines.editor.exercisesTitle', { count: draftExercises.length })}
              </Text>
              {draftExercises.length > 1 && (
                <View style={styles.viewToggleGroup}>
                  <AppTouchable
                    style={[
                      styles.viewToggleBtn,
                      viewMode === 'detailed' && styles.viewToggleBtnActive,
                    ]}
                    onPress={() => setViewMode('detailed')}
                    accessibilityRole="button"
                    accessibilityLabel={t('routines.editor.viewDetailedA11y')}
                    accessibilityState={{ selected: viewMode === 'detailed' }}
                  >
                    <Text
                      style={[
                        styles.viewToggleText,
                        viewMode === 'detailed' && styles.viewToggleTextActive,
                      ]}
                    >
                      {t('routines.editor.viewDetailed')}
                    </Text>
                  </AppTouchable>
                  <AppTouchable
                    style={[
                      styles.viewToggleBtn,
                      viewMode === 'compact' && styles.viewToggleBtnActive,
                    ]}
                    onPress={() => setViewMode('compact')}
                    accessibilityRole="button"
                    accessibilityLabel={t('routines.editor.viewCompactA11y')}
                    accessibilityState={{ selected: viewMode === 'compact' }}
                  >
                    <Text
                      style={[
                        styles.viewToggleText,
                        viewMode === 'compact' && styles.viewToggleTextActive,
                      ]}
                    >
                      {t('routines.editor.viewCompact')}
                    </Text>
                  </AppTouchable>
                </View>
              )}
            </View>
            <AppTouchable
              style={styles.addExBtn}
              onPress={() => {
                setReplacingIndex(null);
                setShowPicker(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('routines.editor.addExerciseA11y')}
            >
              <Plus size={16} color={colors.primary} />
              <Text style={styles.addExBtnText}>{t('routines.editor.addShort')}</Text>
            </AppTouchable>
          </View>

          {/* Compact View Mode */}
          {viewMode === 'compact' && draftExercises.length > 0 && (
            <View style={styles.compactList}>
              {draftExercises.map((item, idx) => {
                const ssMeta = supersetMetaMap.get(item.id);
                return (
                  <React.Fragment key={item.id}>
                    {ssMeta?.isFirst && (
                      <View style={[styles.supersetGroupHeader, { borderLeftColor: ssMeta.color }]}>
                        <AppTouchable
                          style={[
                            styles.supersetPill,
                            { backgroundColor: ssMeta.color + '25', borderColor: ssMeta.color },
                          ]}
                          onPress={() => setSupersetModalExerciseId(item.id)}
                          activeOpacity={0.8}
                          accessibilityRole="button"
                          accessibilityLabel={t('routines.editA11y', { name: ssMeta.label })}
                        >
                          <Layers size={13} color={ssMeta.color} />
                          <Text style={[styles.supersetPillText, { color: ssMeta.color }]}>
                            {ssMeta.label}
                          </Text>
                        </AppTouchable>
                        <Text style={styles.supersetCountText}>
                          {t('routines.editor.supersetGroupMeta', { count: ssMeta.totalInGroup })}
                        </Text>
                      </View>
                    )}

                    <View
                      style={[
                        styles.compactRow,
                        ssMeta && { borderLeftColor: ssMeta.color, borderLeftWidth: 3.5 },
                      ]}
                    >
                      <View style={styles.compactOrderBadge}>
                        <Text style={styles.compactOrderText}>#{idx + 1}</Text>
                      </View>
                      <AppTouchable
                        style={styles.compactInfo}
                        onPress={() => handleStartReplace(idx)}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel={t('routines.editor.swapA11y', {
                          name: item.exercise.name,
                        })}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.compactName} numberOfLines={1}>
                            {item.exercise.name}
                          </Text>
                          {ssMeta && (
                            <View style={[styles.ssPositionBadge, { borderColor: ssMeta.color }]}>
                              <Text style={[styles.ssPositionText, { color: ssMeta.color }]}>
                                {ssMeta.positionInGroup}/{ssMeta.totalInGroup}
                              </Text>
                            </View>
                          )}
                        </View>
                        <View style={styles.compactMetaRow}>
                          <Text style={styles.compactMeta}>
                            {tn('routines.editor.compactSets', item.targetSets, {
                              reps: item.targetReps,
                            })}
                          </Text>
                          {item.exercise.secondaryMuscles &&
                            item.exercise.secondaryMuscles.length > 0 && (
                              <Text style={styles.compactSecondaryMeta} numberOfLines={1}>
                                {t('routines.editor.secondaryMuscles', {
                                  count: item.exercise.secondaryMuscles.length,
                                })}
                              </Text>
                            )}
                          <AppTouchable
                            style={styles.compactRestBadge}
                            onPress={() => setRestWheelIndex(idx)}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            accessibilityRole="button"
                            accessibilityLabel={t('routines.editor.restForA11y', {
                              name: item.exercise.name,
                            })}
                          >
                            <Timer size={11} color={colors.success} />
                            <Text style={styles.compactRestText}>
                              {compactRestLabel(item.restTimerSeconds, t)}
                            </Text>
                          </AppTouchable>
                        </View>
                      </AppTouchable>
                      <View style={styles.compactActions}>
                        <AppTouchable
                          style={styles.compactActionBtn}
                          onPress={() => setSupersetModalExerciseId(item.id)}
                          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                          accessibilityLabel={
                            ssMeta
                              ? t('routines.editA11y', { name: ssMeta.label })
                              : t('routines.editor.createSupersetA11y')
                          }
                        >
                          <Layers size={14} color={ssMeta ? ssMeta.color : colors.purple} />
                        </AppTouchable>
                        <AppTouchable
                          style={styles.compactActionBtn}
                          onPress={() => handleStartReplace(idx)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityRole="button"
                          accessibilityLabel={t('routines.editor.swapA11y', {
                            name: item.exercise.name,
                          })}
                        >
                          <ArrowRightLeft size={14} color={colors.primary} />
                        </AppTouchable>
                        <AppTouchable
                          style={styles.compactActionBtn}
                          onPress={() => handleDuplicateExercise(idx)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityRole="button"
                          accessibilityLabel={t('routines.editor.duplicateA11y', {
                            name: item.exercise.name,
                          })}
                        >
                          <Copy size={14} color={colors.textSecondary} />
                        </AppTouchable>
                        <AppTouchable
                          style={[styles.compactActionBtn, idx === 0 && styles.iconActionDisabled]}
                          disabled={idx === 0}
                          onPress={() => handleMoveUp(idx)}
                          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                          accessibilityRole="button"
                          accessibilityLabel={t('routines.editor.moveUpA11y', {
                            name: item.exercise.name,
                          })}
                          accessibilityState={{ disabled: idx === 0 }}
                        >
                          <ChevronUp
                            size={16}
                            color={idx === 0 ? colors.control : colors.textSecondary}
                          />
                        </AppTouchable>
                        <AppTouchable
                          style={[
                            styles.compactActionBtn,
                            idx === draftExercises.length - 1 && styles.iconActionDisabled,
                          ]}
                          disabled={idx === draftExercises.length - 1}
                          onPress={() => handleMoveDown(idx)}
                          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                          accessibilityRole="button"
                          accessibilityLabel={t('routines.editor.moveDownA11y', {
                            name: item.exercise.name,
                          })}
                          accessibilityState={{ disabled: idx === draftExercises.length - 1 }}
                        >
                          <ChevronDown
                            size={16}
                            color={
                              idx === draftExercises.length - 1
                                ? colors.control
                                : colors.textSecondary
                            }
                          />
                        </AppTouchable>
                        <AppTouchable
                          style={styles.compactDeleteBtn}
                          onPress={() => handleRemoveExercise(idx)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityRole="button"
                          accessibilityLabel={t('routines.editor.removeA11y', {
                            name: item.exercise.name,
                          })}
                        >
                          <Trash2 size={14} color={colors.danger} />
                        </AppTouchable>
                      </View>
                    </View>

                    {ssMeta && !ssMeta.isLast && (
                      <View style={styles.supersetConnectorWrap}>
                        <View
                          style={[styles.supersetConnectorLine, { backgroundColor: ssMeta.color }]}
                        />
                        <Text style={[styles.supersetConnectorText, { color: ssMeta.color }]}>
                          {t('logger.stream.nextIn', { label: ssMeta.label })}
                        </Text>
                        <View
                          style={[styles.supersetConnectorLine, { backgroundColor: ssMeta.color }]}
                        />
                      </View>
                    )}
                  </React.Fragment>
                );
              })}
            </View>
          )}

          {/* Detailed View Mode */}
          {viewMode === 'detailed' &&
            draftExercises.map((item, idx) => {
              const ssMeta = supersetMetaMap.get(item.id);
              const rowViewModel = getExerciseRowViewModel(item.exercise, t);
              return (
                <React.Fragment key={item.id}>
                  {ssMeta?.isFirst && (
                    <View style={[styles.supersetGroupHeader, { borderLeftColor: ssMeta.color }]}>
                      <AppTouchable
                        style={[
                          styles.supersetPill,
                          { backgroundColor: ssMeta.color + '25', borderColor: ssMeta.color },
                        ]}
                        onPress={() => setSupersetModalExerciseId(item.id)}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityLabel={t('routines.editA11y', { name: ssMeta.label })}
                      >
                        <Layers size={13} color={ssMeta.color} />
                        <Text style={[styles.supersetPillText, { color: ssMeta.color }]}>
                          {ssMeta.label}
                        </Text>
                      </AppTouchable>
                      <Text style={styles.supersetCountText}>
                        {t('routines.editor.supersetGroupMeta', { count: ssMeta.totalInGroup })}
                      </Text>
                    </View>
                  )}

                  <View
                    style={[
                      styles.exerciseCard,
                      ssMeta && { borderLeftColor: ssMeta.color, borderLeftWidth: 3.5 },
                    ]}
                  >
                    {/* Exercise Card Header */}
                    <View style={styles.cardTopRow}>
                      <AppTouchable
                        style={styles.cardHeaderInfo}
                        onPress={() => handleStartReplace(idx)}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel={t('routines.editor.swapA11y', {
                          name: item.exercise.name,
                        })}
                      >
                        <ExerciseVisual
                          exercise={item.exercise}
                          size="compact"
                          accessibilityLabel={rowViewModel.visualAccessibilityLabel}
                        />
                        <View style={styles.cardHeaderText}>
                          <Text style={styles.cardExName} numberOfLines={2}>
                            {item.exercise.name}
                          </Text>
                          <View style={styles.cardMetaRow}>
                            <Text style={styles.orderBadgeText}>#{idx + 1}</Text>
                            {ssMeta && (
                              <View style={[styles.ssPositionBadge, { borderColor: ssMeta.color }]}>
                                <Text style={[styles.ssPositionText, { color: ssMeta.color }]}>
                                  {ssMeta.positionInGroup}/{ssMeta.totalInGroup}
                                </Text>
                              </View>
                            )}
                            <Text style={styles.cardExMeta} numberOfLines={1}>
                              {[
                                item.exercise.primaryMuscles
                                  .map(muscle => muscleLabel(muscle, t))
                                  .join(', '),
                                item.exercise.equipment &&
                                  equipmentLabel(item.exercise.equipment, t),
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </Text>
                          </View>
                        </View>
                      </AppTouchable>

                      <IconButton
                        icon={MoreHorizontal}
                        tone="ghost"
                        size={34}
                        onPress={() => setMenuIndex(idx)}
                        accessibilityLabel={t('common.optionsA11y', { name: item.exercise.name })}
                      />
                    </View>

                    {/* Sets + Reps */}
                    {(() => {
                      const repVal = validateTargetReps(item.targetReps, t);
                      const isRepInvalid = !repVal.isValid && item.targetReps.trim().length > 0;
                      return (
                        <>
                          <View style={styles.configGrid}>
                            <View style={styles.configCell}>
                              <Text style={styles.configLabel}>{t('logger.sets')}</Text>
                              <View style={styles.cleanStepperContainer}>
                                <AppTouchable
                                  style={[
                                    styles.cleanStepBtn,
                                    item.targetSets <= 1 && styles.cleanStepBtnDisabled,
                                  ]}
                                  onPress={() => handleUpdateSets(idx, -1)}
                                  disabled={item.targetSets <= 1}
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                  accessibilityRole="button"
                                  accessibilityLabel={t('routines.editor.removeSetA11y')}
                                >
                                  <Minus
                                    size={15}
                                    color={item.targetSets > 1 ? colors.text : colors.textFaint}
                                  />
                                </AppTouchable>
                                <TextInput
                                  style={styles.cleanStepInput}
                                  keyboardType="number-pad"
                                  value={String(item.targetSets)}
                                  onChangeText={text => {
                                    const num = parseInt(text.replace(/[^0-9]/g, ''), 10);
                                    if (!isNaN(num) && num > 0 && num <= 50) {
                                      handleSetTargetSets(idx, num);
                                    } else if (text === '') {
                                      handleSetTargetSets(idx, 1);
                                    }
                                  }}
                                  selectTextOnFocus={true}
                                  maxLength={2}
                                  accessibilityLabel={t('routines.editor.targetSetsA11y')}
                                />
                                <AppTouchable
                                  style={styles.cleanStepBtn}
                                  onPress={() => handleUpdateSets(idx, 1)}
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                  accessibilityRole="button"
                                  accessibilityLabel={t('routines.editor.addSetA11y')}
                                >
                                  <Plus size={15} color={colors.text} />
                                </AppTouchable>
                              </View>
                            </View>

                            <View style={styles.configCell}>
                              <Text style={styles.configLabel}>{t('logger.card.colReps')}</Text>
                              <View
                                style={[
                                  styles.customRepInputWrapper,
                                  isRepInvalid && styles.customRepInputWrapperError,
                                ]}
                              >
                                <TextInput
                                  style={styles.primaryRepInput}
                                  placeholder="8-12"
                                  placeholderTextColor={colors.textMuted}
                                  value={item.targetReps}
                                  onChangeText={txt => handleUpdateReps(idx, txt)}
                                  selectTextOnFocus={true}
                                  autoCapitalize="none"
                                  autoCorrect={false}
                                  accessibilityLabel={t('routines.editor.targetRepsA11y')}
                                />
                                <AppTouchable
                                  style={styles.presetDropdownBtn}
                                  onPress={() => setRepDropdownIndex(idx)}
                                  activeOpacity={0.7}
                                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                                  accessibilityRole="button"
                                  accessibilityLabel={t('routines.editor.repPresetsA11y')}
                                >
                                  <Sparkles size={15} color={colors.primaryLight} />
                                </AppTouchable>
                              </View>
                            </View>
                          </View>
                          {isRepInvalid ? (
                            <Text style={styles.repErrorText}>{repVal.error}</Text>
                          ) : null}
                        </>
                      );
                    })()}

                    {/* Rest timer + superset pills */}
                    <View style={styles.pillRow}>
                      <AppTouchable
                        style={styles.restWheelTriggerBtn}
                        onPress={() => setRestWheelIndex(idx)}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel={t('routines.editor.restA11y')}
                      >
                        <Timer size={13} color={colors.primaryLight} />
                        <Text style={styles.restWheelTriggerText}>
                          {item.restTimerSeconds > 0
                            ? t('logger.card.rest', { value: restClock(item.restTimerSeconds) })
                            : t('routines.editor.restOff')}
                        </Text>
                      </AppTouchable>

                      {ssMeta ? (
                        <>
                          <AppTouchable
                            style={[styles.ssActiveBadge, { backgroundColor: ssMeta.color + '1A' }]}
                            onPress={() => setSupersetModalExerciseId(item.id)}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                            accessibilityLabel={t('routines.editA11y', { name: ssMeta.label })}
                          >
                            <Layers size={13} color={ssMeta.color} />
                            <Text style={[styles.ssActiveBadgeText, { color: ssMeta.color }]}>
                              {ssMeta.label}
                            </Text>
                          </AppTouchable>
                          <AppTouchable
                            style={styles.ssUnlinkBtn}
                            onPress={() => handleUnlinkSuperset(idx)}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            accessibilityRole="button"
                            accessibilityLabel={t('superset.ungroupA11y')}
                          >
                            <Text style={styles.ssUnlinkBtnText}>{t('superset.ungroup')}</Text>
                          </AppTouchable>
                        </>
                      ) : (
                        <AppTouchable
                          style={styles.ssLinkBtn}
                          onPress={() => setSupersetModalExerciseId(item.id)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityRole="button"
                          accessibilityLabel={t('routines.editor.createSupersetDetailA11y')}
                        >
                          <Layers size={13} color={colors.textSecondary} />
                          <Text style={styles.ssLinkBtnText}>
                            {t('routines.editor.supersetButton')}
                          </Text>
                        </AppTouchable>
                      )}
                    </View>
                  </View>

                  {ssMeta && !ssMeta.isLast && (
                    <View style={styles.supersetConnectorWrap}>
                      <View
                        style={[styles.supersetConnectorLine, { backgroundColor: ssMeta.color }]}
                      />
                      <Text style={[styles.supersetConnectorText, { color: ssMeta.color }]}>
                        {t('logger.stream.nextIn', { label: ssMeta.label })}
                      </Text>
                      <View
                        style={[styles.supersetConnectorLine, { backgroundColor: ssMeta.color }]}
                      />
                    </View>
                  )}
                </React.Fragment>
              );
            })}

          {draftExercises.length === 0 && (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <Dumbbell size={28} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>{t('routines.editor.emptyTitle')}</Text>
              <Text style={styles.emptySubtitle}>{t('routines.editor.emptySubtitle')}</Text>
              <AppTouchable
                style={styles.emptyAddBtn}
                onPress={() => {
                  setReplacingIndex(null);
                  setShowPicker(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('routines.editor.addFirstA11y')}
              >
                <Plus size={18} color={colors.onPrimary} />
                <Text style={styles.emptyAddBtnText}>{t('routines.editor.addExercises')}</Text>
              </AppTouchable>
            </View>
          )}

          {draftExercises.length > 0 && (
            <AppTouchable
              style={styles.bottomAddBtn}
              onPress={() => {
                setReplacingIndex(null);
                setShowPicker(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('routines.editor.addExerciseA11y')}
            >
              <Plus size={18} color={colors.primary} />
              <Text style={styles.bottomAddBtnText}>{t('routines.editor.addExercises')}</Text>
            </AppTouchable>
          )}
        </ScrollView>

        <ExercisePickerModal
          visible={showPicker}
          title={
            replacingIndex !== null
              ? t('routines.editor.replaceTitle', {
                  name: draftExercises[replacingIndex]?.exercise.name ?? '',
                })
              : t('routines.editor.addExercises')
          }
          multiSelect={replacingIndex === null}
          onClose={() => {
            setShowPicker(false);
            setReplacingIndex(null);
          }}
          onSelectExercise={handleExerciseSelected}
          onSelectMultiple={handleAddMultipleExercises}
        />

        <ActionSheet
          visible={menuIndex !== null && draftExercises[menuIndex] !== undefined}
          title={menuIndex !== null ? draftExercises[menuIndex]?.exercise.name : undefined}
          onClose={() => setMenuIndex(null)}
          actions={
            menuIndex === null
              ? []
              : [
                  {
                    key: 'swap',
                    label: t('logger.exerciseMenu.swap'),
                    icon: ArrowRightLeft,
                    onPress: () => handleStartReplace(menuIndex),
                  },
                  {
                    key: 'duplicate',
                    label: t('routines.duplicate'),
                    icon: Copy,
                    onPress: () => handleDuplicateExercise(menuIndex),
                  },
                  ...(menuIndex > 0
                    ? [
                        {
                          key: 'up',
                          label: t('logger.exerciseMenu.moveUp'),
                          icon: ChevronUp,
                          onPress: () => handleMoveUp(menuIndex),
                        },
                      ]
                    : []),
                  ...(menuIndex < draftExercises.length - 1
                    ? [
                        {
                          key: 'down',
                          label: t('logger.exerciseMenu.moveDown'),
                          icon: ChevronDown,
                          onPress: () => handleMoveDown(menuIndex),
                        },
                      ]
                    : []),
                  {
                    key: 'remove',
                    label: t('routines.editor.removeFromRoutine'),
                    icon: Trash2,
                    destructive: true,
                    onPress: () => handleRemoveExercise(menuIndex),
                  },
                ]
          }
        />

        {/* Rest Time Wheel Modal */}
        <RestTimeWheelModal
          visible={restWheelIndex !== null}
          initialSeconds={
            restWheelIndex !== null ? draftExercises[restWheelIndex]?.restTimerSeconds : 0
          }
          exerciseName={
            restWheelIndex !== null ? draftExercises[restWheelIndex]?.exercise.name : undefined
          }
          showApplyToAll={draftExercises.length > 1}
          onClose={() => setRestWheelIndex(null)}
          onSave={handleSaveRestWheel}
        />

        {/* Rep Target Presets Dropdown Modal */}
        <Modal
          visible={repDropdownIndex !== null}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setRepDropdownIndex(null)}
        >
          <AppTouchable
            style={styles.dropdownModalOverlay}
            activeOpacity={1}
            onPress={() => setRepDropdownIndex(null)}
            accessible={false}
          >
            <AppTouchable
              activeOpacity={1}
              style={styles.dropdownModalCard}
              onPress={e => e.stopPropagation?.()}
              accessibilityViewIsModal
              accessible={false}
            >
              <View style={styles.dropdownHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dropdownTitle}>{t('routines.editor.repPresetsTitle')}</Text>
                  {repDropdownIndex !== null && draftExercises[repDropdownIndex] && (
                    <Text style={styles.dropdownSubtitle} numberOfLines={1}>
                      {draftExercises[repDropdownIndex].exercise.name}
                    </Text>
                  )}
                </View>
                <AppTouchable
                  style={styles.dropdownCloseBtn}
                  onPress={() => setRepDropdownIndex(null)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={t('routines.editor.repPresetsCloseA11y')}
                >
                  <X size={18} color={colors.textSecondary} />
                </AppTouchable>
              </View>

              <ScrollView style={styles.dropdownList} bounces={false}>
                {REP_PRESET_OPTIONS.map(preset => {
                  const isSelected =
                    repDropdownIndex !== null &&
                    draftExercises[repDropdownIndex]?.targetReps === preset.label;
                  return (
                    <AppTouchable
                      key={preset.label}
                      style={[
                        styles.dropdownOptionRow,
                        isSelected && styles.dropdownOptionRowActive,
                      ]}
                      onPress={() => {
                        if (repDropdownIndex !== null) {
                          handleUpdateReps(repDropdownIndex, preset.label);
                          setRepDropdownIndex(null);
                        }
                      }}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={t('routines.editor.repTargetA11y', {
                        target: preset.label,
                      })}
                      accessibilityState={{ selected: isSelected }}
                    >
                      <View style={[styles.dropdownPill, isSelected && styles.dropdownPillActive]}>
                        <Text
                          style={[
                            styles.dropdownPillText,
                            isSelected && styles.dropdownPillTextActive,
                          ]}
                        >
                          {preset.label}
                        </Text>
                      </View>
                      <Text style={[styles.dropdownDesc, isSelected && styles.dropdownDescActive]}>
                        {t(preset.descriptionKey)}
                      </Text>
                      {isSelected ? (
                        <Check size={18} color={colors.success} />
                      ) : (
                        <View style={{ width: 18 }} />
                      )}
                    </AppTouchable>
                  );
                })}
              </ScrollView>

              <View style={styles.dropdownFooter}>
                <Text style={styles.dropdownFooterText}>{t('routines.editor.repTip')}</Text>
              </View>
            </AppTouchable>
          </AppTouchable>
        </Modal>

        {/* Superset Manager Modal */}
        <SupersetModal
          visible={supersetModalExerciseId !== null}
          currentExerciseId={supersetModalExerciseId}
          exercises={supersetModalExercises}
          onClose={() => setSupersetModalExerciseId(null)}
          onSaveSuperset={handleSaveSupersetGroup}
          onUngroupSuperset={handleUngroupSupersetById}
        />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingTop: 50,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  saveHeaderBtn: {
    backgroundColor: colors.success,
    paddingVertical: 7,
    paddingHorizontal: 18,
    borderRadius: 14,
  },
  saveHeaderBtnText: {
    color: colors.black,
    fontSize: 14,
    fontWeight: '700',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 80,
  },
  inputCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: colors.border,
    borderRadius: 10,
    color: colors.text,
    fontSize: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  folderPresetScroll: {
    gap: 6,
    paddingVertical: 4,
  },
  folderPresetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.border,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.control,
  },
  folderPresetChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  folderPresetText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  folderPresetTextActive: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 14,
    gap: 10,
  },
  summaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  summaryBadgeText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
  },
  summaryDot: {
    color: colors.textFaint,
    fontSize: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  viewToggleGroup: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSunken,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 2,
  },
  viewToggleBtn: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  viewToggleBtnActive: {
    backgroundColor: colors.border,
  },
  viewToggleText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  viewToggleTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  compactList: {
    marginBottom: 12,
    gap: 8,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  compactOrderBadge: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactOrderText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  compactInfo: {
    flex: 1,
  },
  compactName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  compactMeta: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  compactSecondaryMeta: {
    color: colors.textMuted,
    fontSize: 11,
    flexShrink: 1,
  },
  compactActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  compactActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactDeleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addExBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySoft,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  addExBtnText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  exerciseCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 6,
  },
  orderBadgeText: {
    color: colors.textFaint,
    fontSize: 12,
    fontWeight: '700',
  },
  cardHeaderInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardExName: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  cardExMeta: {
    color: colors.textMuted,
    fontSize: 12,
    textTransform: 'capitalize',
    flexShrink: 1,
  },
  iconActionDisabled: {
    opacity: 0.3,
  },
  configLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 2,
  },
  cleanStepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceHigh,
    borderRadius: 12,
    padding: 3,
    height: 42,
  },
  cleanStepBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.control,
    borderRadius: 10,
  },
  cleanStepBtnDisabled: {
    opacity: 0.35,
  },
  cleanStepInput: {
    flex: 1,
    minWidth: 0,
    width: 0,
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    padding: 0,
  },
  customRepInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceHigh,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingLeft: 12,
    paddingRight: 3,
    height: 42,
  },
  customRepInputWrapperError: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  repErrorText: {
    color: colors.danger,
    fontSize: 11,
    fontWeight: '500',
    marginTop: -4,
    marginBottom: 6,
    marginLeft: 93,
  },
  primaryRepInput: {
    flex: 1,
    minWidth: 0,
    width: 0,
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    paddingVertical: 0,
  },
  presetDropdownBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
    borderRadius: 10,
  },
  restWheelTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primarySoft,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  restWheelTriggerText: {
    color: colors.primaryLight,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  compactMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  compactRestBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.successSoft,
    gap: 4,
  },
  compactRestText: {
    color: colors.success,
    fontSize: 11,
    fontWeight: '700',
  },
  dropdownModalOverlay: {
    ...sheetChrome.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dropdownModalCard: {
    ...sheetChrome.dialog,
    width: '100%',
    maxWidth: 400,
    maxHeight: '80%',
    overflow: 'hidden',
  },
  dropdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dropdownTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  dropdownSubtitle: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  dropdownCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropdownList: {
    maxHeight: 340,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dropdownOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginVertical: 3,
    backgroundColor: 'transparent',
  },
  dropdownOptionRowActive: {
    backgroundColor: colors.surfaceAlt,
  },
  dropdownPill: {
    minWidth: 56,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  dropdownPillActive: {
    backgroundColor: colors.primary,
  },
  dropdownPillText: {
    color: colors.textSoft,
    fontSize: 13,
    fontWeight: '700',
  },
  dropdownPillTextActive: {
    color: colors.onPrimary,
  },
  dropdownDesc: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  dropdownDescActive: {
    color: colors.text,
    fontWeight: '600',
  },
  dropdownFooter: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surfaceSunken,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  dropdownFooterText: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    marginTop: 10,
  },
  emptyIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptySubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
    paddingHorizontal: 10,
  },
  emptyAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingVertical: 11,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 8,
  },
  emptyAddBtnText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  bottomAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceSunken,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 12,
    paddingVertical: 12,
    gap: 8,
    marginTop: 8,
  },
  bottomAddBtnText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },

  // Supersets in Routine Editor
  supersetGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceSunken,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderLeftWidth: 3,
    marginBottom: 8,
    marginTop: 4,
  },
  supersetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  supersetPillText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  supersetCountText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  supersetConnectorWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginVertical: 4,
  },
  supersetConnectorLine: {
    width: 20,
    height: 2,
    borderRadius: 1,
    opacity: 0.6,
  },
  supersetConnectorText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  ssPositionBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
  },
  ssPositionText: {
    fontSize: 10,
    fontWeight: '700',
  },
  ssActiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  ssActiveBadgeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  ssUnlinkBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  ssUnlinkBtnText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  ssLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceAlt,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  ssLinkBtnText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  cardHeaderText: {
    flex: 1,
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  configGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  configCell: {
    flex: 1,
    gap: 6,
  },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
});
