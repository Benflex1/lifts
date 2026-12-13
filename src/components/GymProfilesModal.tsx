import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, Edit2, Plus, Trash2, X } from 'lucide-react-native';
import { createGym, deleteGym, getGyms, setDefaultGym, updateGym } from '../database/db';
import { Gym } from '../types';
import {
  GYM_COLOR_PALETTE,
  gymFailureText,
  isGymUsedByActiveWorkout,
  validateGymColor,
  validateGymName,
} from '../workout/gym-profile';
import { useDialog } from '../context/DialogContext';
import { GymPickerModal } from './GymPickerModal';
import { colors } from '../theme';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';
import { useI18n } from '../i18n';

export interface GymProfilesModalProps {
  visible: boolean;
  onClose: () => void;
  activeWorkoutGymId?: string | null;
  onGymsChanged?: () => void | Promise<void>;
}

export function GymProfilesModal({
  visible,
  onClose,
  activeWorkoutGymId,
  onGymsChanged,
}: GymProfilesModalProps) {
  const { confirm, notify } = useDialog();
  const { t } = useI18n();
  const [gyms, setGyms] = useState<Gym[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingGymId, setEditingGymId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(GYM_COLOR_PALETTE[0]);
  const [deletingGymId, setDeletingGymId] = useState<string | null>(null);
  const [replacementPickerVisible, setReplacementPickerVisible] = useState(false);

  const resetForm = () => {
    setEditingGymId(null);
    setName('');
    setColor(GYM_COLOR_PALETTE[0]);
  };

  const refreshGyms = async () => {
    const list = await getGyms();
    setGyms(list);
    return list;
  };

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setLoading(true);
    getGyms()
      .then(list => {
        if (active) setGyms(list);
      })
      .catch(async error => {
        if (active)
          await notify({
            title: t('logger.gymError.title'),
            message: gymFailureText(error, t('routines.gym.loadFailed')),
          });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visible, notify, t]);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const validName = validateGymName(name, t);
      const validColor = validateGymColor(color, t);
      if (editingGymId) {
        await updateGym(editingGymId, { name: validName, color: validColor });
      } else {
        await createGym(validName, validColor);
      }
      await refreshGyms();
      await onGymsChanged?.();
      resetForm();
    } catch (error) {
      await notify({
        title: t('logger.gymError.title'),
        message: gymFailureText(error, t('routines.gym.saveFailed')),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (gym: Gym) => {
    setEditingGymId(gym.id);
    setName(gym.name);
    setColor(gym.color);
  };

  const handleSetDefault = async (gym: Gym) => {
    if (gym.isDefault || saving) return;
    setSaving(true);
    try {
      await setDefaultGym(gym.id);
      await refreshGyms();
      await onGymsChanged?.();
    } catch (error) {
      await notify({
        title: t('logger.gymError.title'),
        message: gymFailureText(error, t('routines.gym.setDefaultFailed')),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (gym: Gym) => {
    if (saving) return;
    if (isGymUsedByActiveWorkout(gym.id, activeWorkoutGymId)) {
      await notify({
        title: t('routines.gym.inUseTitle'),
        message: t('routines.gym.inUseMessage'),
      });
      return;
    }
    const confirmed = await confirm({
      title: t('routines.gym.deleteTitle'),
      message: t('routines.gym.deleteMessage', { name: gym.name }),
      confirmLabel: t('routines.gym.deleteContinue'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!confirmed) return;
    setDeletingGymId(gym.id);
    setReplacementPickerVisible(true);
  };

  const handleReplacementSelect = async (replacementGymId: string) => {
    if (!deletingGymId) return;
    if (isGymUsedByActiveWorkout(deletingGymId, activeWorkoutGymId)) {
      setReplacementPickerVisible(false);
      setDeletingGymId(null);
      await notify({
        title: t('routines.gym.inUseTitle'),
        message: t('routines.gym.inUseMessage'),
      });
      return;
    }
    try {
      await deleteGym(deletingGymId, replacementGymId, activeWorkoutGymId);
      setReplacementPickerVisible(false);
      setDeletingGymId(null);
      await refreshGyms();
      await onGymsChanged?.();
    } catch (error) {
      await notify({
        title: t('logger.gymError.title'),
        message: gymFailureText(error, t('routines.gym.deleteFailed')),
      });
      throw error;
    }
  };

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(visible);
  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={onClose}
        accessibilityViewIsModal
      >
        <View ref={modalA11yRef} accessibilityViewIsModal style={styles.overlay}>
          <View style={styles.container}>
            <View style={styles.header}>
              <Text style={styles.title}>{t('routines.gym.manageTitle')}</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={t('routines.gym.manageCloseA11y')}
                hitSlop={8}
              >
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <View style={styles.form}>
                <Text style={styles.formTitle}>
                  {editingGymId ? t('routines.gym.editTitle') : t('routines.gym.addTitle')}
                </Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder={t('routines.gym.name')}
                  placeholderTextColor={colors.textMuted}
                  maxLength={80}
                  accessibilityLabel={t('routines.gym.name')}
                  returnKeyType="done"
                  editable={!saving}
                />
                <Text style={styles.paletteLabel}>{t('routines.gym.color')}</Text>
                <View style={styles.palette}>
                  {GYM_COLOR_PALETTE.map(paletteColor => {
                    const selected = color === paletteColor;
                    return (
                      <TouchableOpacity
                        key={paletteColor}
                        style={[
                          styles.colorButton,
                          { backgroundColor: paletteColor },
                          selected && styles.colorButtonSelected,
                        ]}
                        onPress={() => setColor(paletteColor)}
                        accessibilityRole="button"
                        accessibilityLabel={t('routines.gym.colorA11y', { color: paletteColor })}
                        accessibilityState={{ selected }}
                        disabled={saving}
                      >
                        {selected && <Check size={18} color={colors.text} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <View style={styles.formActions}>
                  {editingGymId && (
                    <TouchableOpacity
                      style={styles.secondaryButton}
                      onPress={resetForm}
                      disabled={saving}
                      accessibilityRole="button"
                      accessibilityLabel={t('routines.gym.cancelEditA11y')}
                    >
                      <Text style={styles.secondaryButtonText}>{t('common.cancel')}</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={styles.primaryButton}
                    onPress={handleSave}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel={
                      editingGymId ? t('routines.gym.saveChangesA11y') : t('routines.gym.addA11y')
                    }
                  >
                    {saving ? (
                      <ActivityIndicator size="small" color={colors.onPrimary} />
                    ) : (
                      <Plus size={18} color={colors.onPrimary} />
                    )}
                    <Text style={styles.primaryButtonText}>
                      {editingGymId ? t('routines.gym.saveChanges') : t('routines.gym.addTitle')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={styles.listTitle}>{t('routines.gym.yours')}</Text>
              {loading ? (
                <ActivityIndicator style={styles.loader} size="small" color={colors.primary} />
              ) : gyms.length === 0 ? (
                <Text style={styles.emptyText}>{t('routines.gym.none')}</Text>
              ) : (
                gyms.map(gym => (
                  <View key={gym.id} style={styles.gymRow}>
                    <View style={[styles.swatch, { backgroundColor: gym.color }]} />
                    <View style={styles.gymDetails}>
                      <Text style={styles.gymName}>{gym.name}</Text>
                      {gym.isDefault && (
                        <Text style={styles.defaultText}>{t('routines.gym.default')}</Text>
                      )}
                      {isGymUsedByActiveWorkout(gym.id, activeWorkoutGymId) && (
                        <Text style={styles.activeWorkoutText}>
                          {t('routines.gym.activeWorkout')}
                        </Text>
                      )}
                    </View>
                    <View style={styles.rowActions}>
                      {!gym.isDefault && (
                        <TouchableOpacity
                          style={styles.actionButton}
                          onPress={() => handleSetDefault(gym)}
                          disabled={saving}
                          accessibilityRole="button"
                          accessibilityLabel={t('routines.gym.setDefaultA11y', { name: gym.name })}
                        >
                          <Check size={18} color={colors.success} />
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={styles.actionButton}
                        onPress={() => handleEdit(gym)}
                        disabled={saving}
                        accessibilityRole="button"
                        accessibilityLabel={t('routines.editA11y', { name: gym.name })}
                      >
                        <Edit2 size={18} color={colors.textSecondary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.actionButton}
                        onPress={() => handleDelete(gym)}
                        disabled={
                          saving ||
                          gyms.length < 2 ||
                          isGymUsedByActiveWorkout(gym.id, activeWorkoutGymId)
                        }
                        accessibilityRole="button"
                        accessibilityLabel={
                          isGymUsedByActiveWorkout(gym.id, activeWorkoutGymId)
                            ? t('routines.gym.cannotDeleteA11y', { name: gym.name })
                            : t('routines.gym.deleteA11y', { name: gym.name })
                        }
                        accessibilityState={{
                          disabled:
                            saving ||
                            gyms.length < 2 ||
                            isGymUsedByActiveWorkout(gym.id, activeWorkoutGymId),
                        }}
                      >
                        <Trash2
                          size={18}
                          color={
                            gyms.length < 2 || isGymUsedByActiveWorkout(gym.id, activeWorkoutGymId)
                              ? colors.textFaint
                              : colors.danger
                          }
                        />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <GymPickerModal
        visible={replacementPickerVisible}
        gyms={gyms.filter(gym => gym.id !== deletingGymId)}
        title={t('routines.gym.moveWorkoutsTo')}
        onSelect={handleReplacementSelect}
        onClose={() => {
          setReplacementPickerVisible(false);
          setDeletingGymId(null);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...sheetChrome.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  container: {
    ...sheetChrome.dialog,
    width: '100%',
    maxWidth: 500,
    maxHeight: '90%',
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title: {
    ...sheetChrome.title,
  },
  closeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.border,
  },
  form: {
    padding: 14,
    marginBottom: 20,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
  },
  formTitle: {
    marginBottom: 10,
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  input: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: 8,
    color: colors.text,
    fontSize: 15,
    backgroundColor: colors.border,
  },
  paletteLabel: {
    marginTop: 14,
    marginBottom: 8,
    color: colors.textSecondary,
    fontSize: 13,
  },
  palette: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 22,
  },
  colorButtonSelected: {
    borderColor: colors.text,
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
  primaryButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: 9,
    backgroundColor: colors.primary,
  },
  primaryButtonText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 9,
    backgroundColor: colors.control,
  },
  secondaryButtonText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  listTitle: {
    marginBottom: 10,
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  loader: {
    paddingVertical: 24,
  },
  emptyText: {
    paddingVertical: 24,
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  gymRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
  },
  swatch: {
    width: 18,
    height: 18,
    marginRight: 10,
    borderRadius: 9,
  },
  gymDetails: {
    flex: 1,
  },
  gymName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  defaultText: {
    marginTop: 2,
    color: colors.textSecondary,
    fontSize: 12,
  },
  activeWorkoutText: {
    marginTop: 2,
    color: colors.warning,
    fontSize: 12,
  },
  rowActions: {
    flexDirection: 'row',
    gap: 4,
  },
  actionButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.border,
  },
});
