import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, X } from 'lucide-react-native';
import { Gym } from '../types';
import { canDismissGymPicker } from '../utils/gym-picker';
import { colors } from '../theme';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';
import { useI18n } from '../i18n';

export interface GymPickerModalProps {
  visible: boolean;
  gyms: Gym[];
  selectedGymId?: string;
  title?: string;
  description?: string;
  onSelect: (gymId: string) => void | Promise<void>;
  onClose: () => void;
}

export function GymPickerModal({
  visible,
  gyms,
  selectedGymId,
  title,
  description,
  onSelect,
  onClose,
}: GymPickerModalProps) {
  const { t } = useI18n();
  const [selectingGymId, setSelectingGymId] = useState<string | null>(null);
  const selectingGymIdRef = useRef<string | null>(null);

  const handleClose = () => {
    if (!canDismissGymPicker(selectingGymIdRef.current)) return;
    onClose();
  };

  const handleSelect = async (gymId: string) => {
    if (selectingGymIdRef.current) return;
    selectingGymIdRef.current = gymId;
    setSelectingGymId(gymId);
    try {
      await onSelect(gymId);
      onClose();
    } catch {
      // Keep the picker open so callers can recover from a save failure.
    } finally {
      selectingGymIdRef.current = null;
      setSelectingGymId(null);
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
              <Text style={styles.title}>{title ?? t('routines.gym.pickerTitle')}</Text>
              {description && <Text style={styles.description}>{description}</Text>}
            </View>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel={t('routines.gym.pickerCloseA11y')}
              hitSlop={8}
            >
              <X size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <FlatList
            data={gyms}
            keyExtractor={gym => gym.id}
            contentContainerStyle={gyms.length === 0 ? styles.emptyList : undefined}
            ListEmptyComponent={<Text style={styles.emptyText}>{t('routines.gym.none')}</Text>}
            renderItem={({ item: gym }) => {
              const selected = selectedGymId === gym.id;
              const selecting = selectingGymId === gym.id;
              return (
                <TouchableOpacity
                  style={[styles.gymRow, selected && styles.gymRowSelected]}
                  onPress={() => handleSelect(gym.id)}
                  disabled={Boolean(selectingGymId)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    gym.isDefault ? t('routines.gym.rowDefaultA11y', { name: gym.name }) : gym.name
                  }
                  accessibilityState={{ selected, disabled: Boolean(selectingGymId) }}
                  activeOpacity={0.7}
                >
                  <View style={[styles.swatch, { backgroundColor: gym.color }]} />
                  <View style={styles.gymDetails}>
                    <Text style={styles.gymName}>{gym.name}</Text>
                    {gym.isDefault && (
                      <Text style={styles.defaultText}>{t('routines.gym.default')}</Text>
                    )}
                  </View>
                  {selecting ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : selected ? (
                    <Check size={20} color={colors.primary} />
                  ) : null}
                </TouchableOpacity>
              );
            }}
          />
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
    maxWidth: 420,
    maxHeight: '80%',
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerCopy: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    ...sheetChrome.title,
  },
  description: {
    marginTop: 4,
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  closeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.border,
  },
  gymRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginBottom: 8,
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
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  emptyText: {
    paddingVertical: 28,
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
});
