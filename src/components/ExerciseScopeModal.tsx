import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppTouchable } from './ui';
import { Check, X } from 'lucide-react-native';
import { deleteExerciseGymScope, saveExerciseGymScope } from '../database/db';
import { Exercise, ExerciseGymScope, ExerciseScopeType, Gym } from '../types';
import { canDismissExerciseScopeModal } from '../utils/gym-picker';
import { defaultScopeForEquipment, validateExerciseGymScope } from '../workout/gym-scope';
import { colors } from '../theme';
import { useI18n, type MessageKey } from '../i18n';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';

interface Props {
  visible: boolean;
  exercise: Exercise | null;
  gyms: Gym[];
  scope: ExerciseGymScope | null;
  onClose: () => void;
  onSaved: (scope: ExerciseGymScope | null) => void | Promise<void>;
}

const SCOPE_OPTIONS: Array<{
  type: ExerciseScopeType;
  labelKey: MessageKey;
  descriptionKey: MessageKey;
}> = [
  {
    type: 'global',
    labelKey: 'exercises.scopeGlobal',
    descriptionKey: 'exercises.scopeGlobalHint',
  },
  {
    type: 'gym_specific',
    labelKey: 'exercises.scopeGym',
    descriptionKey: 'exercises.scopeGymHint',
  },
  {
    type: 'linked_group',
    labelKey: 'exercises.scopeLinked',
    descriptionKey: 'exercises.scopeLinkedHint',
  },
];

export const ExerciseScopeModal: React.FC<Props> = ({
  visible,
  exercise,
  gyms,
  scope,
  onClose,
  onSaved,
}) => {
  const { t } = useI18n();
  const [scopeType, setScopeType] = useState<ExerciseScopeType>('global');
  const [linkedGymIds, setLinkedGymIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !exercise) return;
    setScopeType(scope?.scopeType ?? defaultScopeForEquipment(exercise.equipment));
    setLinkedGymIds(scope?.linkedGymIds ?? []);
    setError(null);
  }, [visible, exercise, scope]);

  const toggleLinkedGym = (gymId: string) => {
    setLinkedGymIds(previous =>
      previous.includes(gymId) ? previous.filter(id => id !== gymId) : [...previous, gymId],
    );
  };

  const handleSave = async () => {
    if (!exercise) return;
    setSaving(true);
    setError(null);
    try {
      const nextScope: ExerciseGymScope = {
        exerciseId: exercise.id,
        scopeType,
        ...(scopeType === 'linked_group' ? { linkedGymIds } : {}),
      };
      validateExerciseGymScope(nextScope, new Set(gyms.map(gym => gym.id)));
      await saveExerciseGymScope(nextScope);
      await onSaved(nextScope);
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t('exercises.scopeSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleUseDefault = async () => {
    if (!exercise) return;
    setSaving(true);
    setError(null);
    try {
      await deleteExerciseGymScope(exercise.id);
      await onSaved(null);
      onClose();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : t('exercises.scopeRemoveFailed'),
      );
    } finally {
      setSaving(false);
    }
  };

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(visible);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (canDismissExerciseScopeModal(saving)) onClose();
      }}
    >
      <View ref={modalA11yRef} accessibilityViewIsModal style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>{t('exercises.scopeTitle')}</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {exercise?.name}
              </Text>
            </View>
            <AppTouchable
              style={styles.closeButton}
              onPress={onClose}
              disabled={saving}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('exercises.scopeClose')}
              accessibilityState={{ disabled: saving }}
            >
              <X size={22} color={colors.textSecondary} />
            </AppTouchable>
          </View>

          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {SCOPE_OPTIONS.map(option => {
              const selected = scopeType === option.type;
              return (
                <AppTouchable
                  key={option.type}
                  style={[styles.scopeOption, selected && styles.scopeOptionSelected]}
                  onPress={() => setScopeType(option.type)}
                  disabled={saving}
                  accessibilityRole="radio"
                  accessibilityLabel={t(option.labelKey)}
                  accessibilityState={{ selected }}
                >
                  <View style={styles.scopeOptionText}>
                    <Text style={[styles.scopeLabel, selected && styles.scopeLabelSelected]}>
                      {t(option.labelKey)}
                    </Text>
                    <Text style={styles.scopeDescription}>{t(option.descriptionKey)}</Text>
                  </View>
                  {selected && <Check size={20} color={colors.primary} />}
                </AppTouchable>
              );
            })}

            {scopeType === 'linked_group' && (
              <View style={styles.linkedSection}>
                <Text style={styles.sectionLabel}>{t('exercises.scopeSelectGyms')}</Text>
                {gyms.map(gym => {
                  const selected = linkedGymIds.includes(gym.id);
                  return (
                    <AppTouchable
                      key={gym.id}
                      style={[styles.gymOption, selected && styles.gymOptionSelected]}
                      onPress={() => toggleLinkedGym(gym.id)}
                      disabled={saving}
                      accessibilityRole="checkbox"
                      accessibilityLabel={t('exercises.scopeLinkGym', { name: gym.name })}
                      accessibilityState={{ checked: selected }}
                    >
                      <View style={[styles.swatch, { backgroundColor: gym.color }]} />
                      <Text style={[styles.gymName, selected && styles.gymNameSelected]}>
                        {gym.name}
                      </Text>
                      {selected && <Check size={18} color={colors.primary} />}
                    </AppTouchable>
                  );
                })}
              </View>
            )}

            {error && <Text style={styles.error}>{error}</Text>}

            <AppTouchable
              style={styles.defaultButton}
              onPress={handleUseDefault}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={t('exercises.scopeUseDefault')}
            >
              <Text style={styles.defaultButtonText}>{t('exercises.scopeUseDefault')}</Text>
            </AppTouchable>
          </ScrollView>

          <View style={styles.footer}>
            <AppTouchable
              style={styles.cancelButton}
              onPress={onClose}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={t('exercises.scopeCancelA11y')}
            >
              <Text style={styles.cancelText}>{t('common.cancel')}</Text>
            </AppTouchable>
            <AppTouchable
              style={styles.saveButton}
              onPress={handleSave}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={t('exercises.scopeSaveA11y')}
              accessibilityState={{ busy: saving, disabled: saving }}
            >
              {saving && <ActivityIndicator size="small" color={colors.black} />}
              <Text style={styles.saveText}>
                {saving ? t('exercises.scopeSaving') : t('exercises.scopeSave')}
              </Text>
            </AppTouchable>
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
    padding: 20,
  },
  container: {
    ...sheetChrome.dialog,
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  closeButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 19, fontWeight: '800' },
  subtitle: { color: colors.textSecondary, fontSize: 13, marginTop: 3, maxWidth: 260 },
  content: { padding: 20, paddingBottom: 12 },
  scopeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    padding: 13,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.control,
    backgroundColor: colors.border,
  },
  scopeOptionSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  scopeOptionText: { flex: 1 },
  scopeLabel: { color: colors.text, fontSize: 15, fontWeight: '700' },
  scopeLabelSelected: { color: colors.text },
  scopeDescription: { color: colors.textSecondary, fontSize: 12, marginTop: 3 },
  linkedSection: { marginTop: 8, marginBottom: 4 },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 7,
  },
  gymOption: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    padding: 11,
    marginBottom: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.control,
    backgroundColor: colors.surfaceAlt,
  },
  gymOptionSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  swatch: { width: 12, height: 12, borderRadius: 6, marginRight: 9 },
  gymName: { flex: 1, color: colors.textSoft, fontSize: 14, fontWeight: '600' },
  gymNameSelected: { color: colors.text },
  error: { color: colors.dangerLight, fontSize: 13, marginTop: 5, marginBottom: 8 },
  defaultButton: { alignItems: 'center', paddingVertical: 12, marginTop: 8 },
  defaultButtonText: { color: colors.primaryLight, fontSize: 13, fontWeight: '700' },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cancelButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.control,
    paddingVertical: 12,
  },
  cancelText: { color: colors.textSoft, fontSize: 14, fontWeight: '700' },
  saveButton: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    backgroundColor: colors.success,
    paddingVertical: 12,
  },
  saveText: { color: colors.black, fontSize: 14, fontWeight: '800' },
});
