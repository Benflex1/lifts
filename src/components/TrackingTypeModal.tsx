import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, X } from 'lucide-react-native';
import { TrackingType } from '../types';
import { useI18n } from '../i18n';
import { trackingTypeOptions } from '../workout/tracking';
import { colors } from '../theme';
import { sheetChrome } from './sheetChrome';

export interface TrackingTypeModalProps {
  visible: boolean;
  exerciseName?: string;
  selectedType: TrackingType;
  onSelect: (type: TrackingType) => void;
  onClose: () => void;
}

/** Picks what an exercise's sets record. Only reachable with tracking types turned on in Settings. */
export function TrackingTypeModal({
  visible,
  exerciseName,
  selectedType,
  onSelect,
  onClose,
}: TrackingTypeModalProps) {
  const { t } = useI18n();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      accessibilityViewIsModal
    >
      <Pressable style={styles.overlay} onPress={onClose} accessible={false}>
        <View style={styles.container} onStartShouldSetResponder={() => true}>
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={styles.title}>{t('logger.trackingType.title')}</Text>
              <Text style={styles.description} numberOfLines={2}>
                {exerciseName
                  ? t('logger.trackingType.keepsNamed', { name: exerciseName })
                  : t('logger.trackingType.keeps')}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={8}
            >
              <X size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView>
            {trackingTypeOptions(t).map(option => {
              const selected = option.type === selectedType;
              return (
                <TouchableOpacity
                  key={option.type}
                  style={[styles.row, selected && styles.rowSelected]}
                  onPress={() => {
                    onSelect(option.type);
                    onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={option.label}
                  accessibilityState={{ selected }}
                  activeOpacity={0.7}
                >
                  <View style={styles.rowText}>
                    <Text style={styles.label}>{option.label}</Text>
                    <Text style={styles.example}>{option.example}</Text>
                  </View>
                  {selected ? <Check size={20} color={colors.primary} /> : null}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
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
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: 12,
    backgroundColor: colors.border,
  },
  rowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  rowText: {
    flex: 1,
  },
  label: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  example: {
    marginTop: 2,
    color: colors.textSecondary,
    fontSize: 12,
  },
});
