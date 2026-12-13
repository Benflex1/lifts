import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, MapPin, X } from 'lucide-react-native';
import { Gym } from '../types';
import { resolveInitialStartGymId } from '../workout/gym-session';
import { colors } from '../theme';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';
import { useI18n } from '../i18n';

export interface WorkoutStartModalProps {
  visible: boolean;
  workoutName: string;
  gyms: Gym[];
  selectedGymId?: string;
  onStart: (gymId: string) => void | boolean | Promise<void | boolean>;
  onClose: () => void;
}

export function WorkoutStartModal({
  visible,
  workoutName,
  gyms,
  selectedGymId,
  onStart,
  onClose,
}: WorkoutStartModalProps) {
  const { t } = useI18n();
  const [selectedId, setSelectedId] = useState<string | undefined>(selectedGymId);
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setSelectedId(selectedGymId || resolveInitialStartGymId(gyms));
  }, [gyms, selectedGymId, visible]);

  const selectedGym = gyms.find(gym => gym.id === selectedId);

  const handleClose = () => {
    if (!isStarting) onClose();
  };

  const handleStart = async () => {
    if (!selectedGym || isStarting) return;

    setIsStarting(true);
    try {
      const started = await onStart(selectedGym.id);
      if (started !== false) onClose();
    } catch {
      // Keep the setup sheet open so the caller can recover from a start failure.
    } finally {
      setIsStarting(false);
    }
  };

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(visible);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
      accessibilityViewIsModal
    >
      <Pressable style={styles.overlay} onPress={handleClose} accessible={false}>
        <View
          ref={modalA11yRef}
          accessibilityViewIsModal
          style={styles.container}
          onStartShouldSetResponder={() => true}
        >
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.title}>{t('history.start.title')}</Text>
              <Text style={styles.workoutName} numberOfLines={1}>
                {workoutName}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel={t('history.start.closeA11y')}
              disabled={isStarting}
              hitSlop={8}
            >
              <X size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.sectionHeader}>
            <View style={styles.sectionIcon}>
              <MapPin size={16} color={colors.primary} />
            </View>
            <View style={styles.sectionCopy}>
              <Text style={styles.sectionTitle}>{t('history.start.where')}</Text>
              <Text style={styles.sectionDescription}>{t('history.start.whereHint')}</Text>
            </View>
          </View>

          <View style={styles.gymList}>
            {gyms.map(gym => {
              const selected = gym.id === selectedId;
              return (
                <TouchableOpacity
                  key={gym.id}
                  style={[styles.gymRow, selected && styles.gymRowSelected]}
                  onPress={() => setSelectedId(gym.id)}
                  disabled={isStarting}
                  accessibilityRole="radio"
                  accessibilityLabel={
                    gym.isDefault ? t('history.start.defaultGymA11y', { gym: gym.name }) : gym.name
                  }
                  accessibilityState={{ checked: selected, disabled: isStarting }}
                  activeOpacity={0.75}
                >
                  <View style={[styles.swatch, { backgroundColor: gym.color }]} />
                  <View style={styles.gymDetails}>
                    <Text style={styles.gymName}>{gym.name}</Text>
                    {gym.isDefault && (
                      <Text style={styles.defaultText}>{t('history.start.defaultGym')}</Text>
                    )}
                  </View>
                  {selected && <Check size={20} color={colors.primary} />}
                </TouchableOpacity>
              );
            })}
            {gyms.length === 0 && <Text style={styles.emptyText}>{t('history.start.noGyms')}</Text>}
          </View>

          <TouchableOpacity
            style={[styles.startButton, (!selectedGym || isStarting) && styles.buttonDisabled]}
            onPress={handleStart}
            disabled={!selectedGym || isStarting}
            accessibilityRole="button"
            accessibilityLabel={
              selectedGym?.name
                ? t('history.start.startAtA11y', { gym: selectedGym.name })
                : t('history.start.startAtSelectedA11y')
            }
            accessibilityState={{ disabled: !selectedGym || isStarting, busy: isStarting }}
          >
            {isStarting ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <Text style={styles.startButtonText}>{t('history.start.title')}</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={handleClose}
            disabled={isStarting}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
          >
            <Text style={styles.cancelButtonText}>{t('common.cancel')}</Text>
          </TouchableOpacity>
        </View>
      </Pressable>
    </Modal>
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
    maxWidth: 440,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  headerCopy: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    ...sheetChrome.title,
  },
  workoutName: {
    marginTop: 4,
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  closeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.border,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  sectionIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    borderRadius: 9,
    backgroundColor: colors.primarySoft,
  },
  sectionCopy: {
    flex: 1,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  sectionDescription: {
    marginTop: 3,
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  gymList: {
    gap: 8,
  },
  gymRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: 12,
    backgroundColor: colors.border,
  },
  gymRowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  swatch: {
    width: 18,
    height: 18,
    marginRight: 12,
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
  emptyText: {
    paddingVertical: 18,
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  startButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  startButtonText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  cancelButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  cancelButtonText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
});
