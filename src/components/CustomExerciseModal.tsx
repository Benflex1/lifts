import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TextInput, StyleSheet } from 'react-native';
import { AppTouchable } from './ui';
import { X } from 'lucide-react-native';
import { Exercise } from '../types';
import { createCustomExercise, deleteCustomExercise, updateCustomExercise } from '../database/db';
import {
  customExerciseDefaults,
  CUSTOM_EQUIPMENT_OPTIONS,
  CUSTOM_MUSCLE_OPTIONS,
  DEFAULT_CUSTOM_EQUIPMENT,
  DEFAULT_CUSTOM_MUSCLE,
  equipmentLabel,
  muscleLabel,
} from '../workout/exercise-options';
import { reportError } from '../utils/errorReporting';
import { colors } from '../theme';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';
import { useDialog } from '../context/DialogContext';
import { useSettings } from '../context/SettingsContext';
import { useI18n } from '../i18n';
import { describeExerciseInUse } from '../workout/exercise-prefs';

export type CustomExerciseSaveMode = 'created' | 'updated' | 'deleted';

interface Props {
  visible: boolean;
  /** When set, the modal edits this exercise instead of creating one. */
  exercise?: Exercise | null;
  /**
   * Offers Delete while editing. Only set it where no parent editor can hold unsaved references
   * to the exercise (the Exercises tab); the store cannot see those.
   */
  allowDelete?: boolean;
  onClose: () => void;
  /** For `'deleted'` the exercise is the one that no longer exists. */
  onSaved?: (exercise: Exercise, mode: CustomExerciseSaveMode) => void | Promise<void>;
}

/**
 * Shared create/edit form for custom exercises (ARCH-05). Both the Exercises
 * screen and the exercise picker mount this instead of duplicating the form,
 * validation, and persistence logic.
 */
export const CustomExerciseModal: React.FC<Props> = ({
  visible,
  exercise = null,
  allowDelete = false,
  onClose,
  onSaved,
}) => {
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState(DEFAULT_CUSTOM_MUSCLE);
  const [equipment, setEquipment] = useState(DEFAULT_CUSTOM_EQUIPMENT);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteNotice, setDeleteNotice] = useState<string | null>(null);
  const { t } = useI18n();
  const { confirm } = useDialog();
  const { forgetExercise } = useSettings();

  // Re-seed the form on every open (and when the edit target changes).
  useEffect(() => {
    if (!visible) return;
    const defaults = customExerciseDefaults(exercise);
    setName(defaults.name);
    setMuscle(defaults.muscle);
    setEquipment(defaults.equipment);
    setDeleteNotice(null);
  }, [visible, exercise]);

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving || deleting) return;

    setSaving(true);
    try {
      let saved: Exercise;
      if (exercise) {
        saved = await updateCustomExercise(exercise.id, {
          name: trimmed,
          category: exercise.category || 'strength',
          equipment: equipment.toLowerCase(),
          primaryMuscles: [muscle.toLowerCase()],
        });
      } else {
        saved = await createCustomExercise({
          name: trimmed,
          category: 'strength',
          equipment: equipment.toLowerCase(),
          primaryMuscles: [muscle.toLowerCase()],
        });
      }
      await onSaved?.(saved, exercise ? 'updated' : 'created');
      onClose();
    } catch (error) {
      reportError(error, { scope: 'exercise.custom-save' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!exercise || deleting || saving) return;
    const confirmed = await confirm({
      title: t('exercises.deleteConfirmTitle'),
      message: t('exercises.deleteConfirmMessage', { name: exercise.name }),
      confirmLabel: t('exercises.deleteConfirmLabel'),
      cancelLabel: t('exercises.deleteCancelLabel'),
      destructive: true,
    });
    if (!confirmed) return;

    setDeleting(true);
    setDeleteNotice(null);
    let outcome: Awaited<ReturnType<typeof deleteCustomExercise>>;
    try {
      outcome = await deleteCustomExercise(exercise.id);
    } catch (error) {
      reportError(error, { scope: 'exercise.custom-delete' });
      setDeleteNotice(t('exercises.deleteFailed'));
      setDeleting(false);
      return;
    }
    if (!outcome.deleted) {
      setDeleteNotice(`${describeExerciseInUse(outcome, t)} ${t('exercises.deleteInUseHint')}`);
      setDeleting(false);
      return;
    }

    // The exercise is gone for good. Cleanup problems below must not make it look like a failure.
    try {
      await forgetExercise(exercise.id);
    } catch (error) {
      reportError(error, { scope: 'exercise.custom-delete-forget' });
    }
    try {
      await onSaved?.(exercise, 'deleted');
    } catch (error) {
      reportError(error, { scope: 'exercise.custom-delete-reload' });
    }
    setDeleting(false);
    onClose();
  };

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(visible);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View ref={modalA11yRef} accessibilityViewIsModal style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>
              {exercise ? t('exercises.customEditTitle') : t('exercises.customNewTitle')}
            </Text>
            <AppTouchable onPress={onClose} accessibilityLabel={t('exercises.customClose')}>
              <X color={colors.textSecondary} size={22} />
            </AppTouchable>
          </View>

          <Text style={styles.fieldLabel}>{t('exercises.customName')}</Text>
          <TextInput
            testID="custom-exercise-name"
            style={styles.input}
            placeholder={t('exercises.customNamePlaceholder')}
            placeholderTextColor={colors.textMuted}
            value={name}
            onChangeText={setName}
            autoFocus
          />

          <Text style={styles.fieldLabel}>{t('exercises.customMuscle')}</Text>
          <View style={styles.pills}>
            {CUSTOM_MUSCLE_OPTIONS.map(m => (
              <AppTouchable
                key={m}
                testID={`custom-muscle-${m.toLowerCase()}`}
                style={[styles.pill, muscle === m && styles.pillActive]}
                onPress={() => setMuscle(m)}
                accessibilityRole="button"
                accessibilityLabel={t('exercises.customMuscleA11y', { muscle: muscleLabel(m, t) })}
                accessibilityState={{ selected: muscle === m }}
              >
                <Text style={[styles.pillText, muscle === m && styles.pillTextActive]}>
                  {muscleLabel(m, t)}
                </Text>
              </AppTouchable>
            ))}
          </View>

          <Text style={styles.fieldLabel}>{t('exercises.customEquipment')}</Text>
          <View style={styles.pills}>
            {CUSTOM_EQUIPMENT_OPTIONS.map(eq => (
              <AppTouchable
                key={eq}
                testID={`custom-equipment-${eq.toLowerCase()}`}
                style={[styles.pill, equipment === eq && styles.pillActive]}
                onPress={() => setEquipment(eq)}
                accessibilityRole="button"
                accessibilityLabel={t('exercises.customEquipmentA11y', {
                  equipment: equipmentLabel(eq, t),
                })}
                accessibilityState={{ selected: equipment === eq }}
              >
                <Text style={[styles.pillText, equipment === eq && styles.pillTextActive]}>
                  {equipmentLabel(eq, t)}
                </Text>
              </AppTouchable>
            ))}
          </View>

          <AppTouchable
            testID="custom-exercise-save"
            style={styles.saveButton}
            onPress={handleSave}
            disabled={deleting}
            accessibilityRole="button"
            accessibilityLabel={
              exercise ? t('exercises.customSaveChangesA11y') : t('exercises.customCreateA11y')
            }
          >
            <Text style={styles.saveButtonText}>
              {exercise ? t('exercises.customSaveChanges') : t('exercises.customSave')}
            </Text>
          </AppTouchable>

          {/* Only an existing exercise can be edited, and only custom exercises are editable. */}
          {exercise && allowDelete ? (
            <>
              {deleteNotice ? (
                <Text
                  testID="custom-exercise-delete-notice"
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                  style={styles.deleteNotice}
                >
                  {deleteNotice}
                </Text>
              ) : null}
              <AppTouchable
                testID="custom-exercise-delete"
                style={[styles.deleteButton, deleting && styles.deleteButtonDisabled]}
                onPress={handleDelete}
                disabled={deleting}
                accessibilityRole="button"
                accessibilityLabel={t('exercises.delete')}
                accessibilityState={{ disabled: deleting }}
              >
                <Text style={styles.deleteButtonText}>{t('exercises.delete')}</Text>
              </AppTouchable>
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...sheetChrome.scrim,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    ...sheetChrome.dialog,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    gap: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  fieldLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.border,
    borderRadius: 12,
    height: 48,
    paddingHorizontal: 14,
    color: colors.text,
    fontSize: 16,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pill: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.border,
    borderRadius: 12,
  },
  pillActive: {
    backgroundColor: colors.primary,
  },
  pillText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  pillTextActive: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
  saveButton: {
    backgroundColor: colors.success,
    borderRadius: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  deleteButton: {
    borderRadius: 14,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    backgroundColor: colors.dangerSoft,
  },
  deleteButtonDisabled: {
    opacity: 0.5,
  },
  deleteButtonText: {
    color: colors.danger,
    fontSize: 16,
    fontWeight: '700',
  },
  deleteNotice: {
    color: colors.danger,
    fontSize: 13,
    marginTop: 12,
  },
  saveButtonText: {
    color: colors.black,
    fontSize: 16,
    fontWeight: '700',
  },
});
