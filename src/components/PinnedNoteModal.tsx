import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';
import { colors, radii } from '../theme';
import { useI18n } from '../i18n';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { MAX_STICKY_NOTE_LENGTH } from '../workout/exercise-prefs';
import { sheetChrome } from './sheetChrome';

export interface PinnedNoteModalProps {
  visible: boolean;
  exerciseName?: string;
  /** Current pinned note, loaded into the field each time the sheet opens. */
  note: string;
  onSave: (text: string) => void;
  onClose: () => void;
}

/** Edits the note pinned to an exercise: it shows every time the exercise is logged. */
export function PinnedNoteModal({
  visible,
  exerciseName,
  note,
  onSave,
  onClose,
}: PinnedNoteModalProps) {
  const { t } = useI18n();
  const modalA11yRef = useModalAccessibility(visible);
  const [text, setText] = useState(note);

  useEffect(() => {
    if (visible) setText(note);
    // Only when the sheet opens: typing must not be overwritten by a refreshed note.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const finish = (value: string) => {
    onSave(value);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      accessibilityViewIsModal
    >
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.overlay} onPress={onClose} accessible={false}>
          <View
            ref={modalA11yRef}
            accessibilityViewIsModal
            style={styles.container}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text style={styles.title}>{t('pinned.title')}</Text>
                <Text style={styles.description} numberOfLines={2}>
                  {t('pinned.description', { exercise: exerciseName ?? '' })}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={t('pinned.close')}
                hitSlop={8}
              >
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              multiline
              maxLength={MAX_STICKY_NOTE_LENGTH}
              placeholder={t('pinned.placeholder')}
              placeholderTextColor={colors.textMuted}
              textAlignVertical="top"
              autoFocus
              accessibilityLabel={t('pinned.inputA11y')}
            />

            <View style={styles.actions}>
              <TouchableOpacity
                style={[styles.button, styles.clearButton]}
                onPress={() => finish('')}
                accessibilityRole="button"
                accessibilityLabel={t('pinned.clear')}
              >
                <Text style={styles.clearText}>{t('pinned.clear')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, styles.saveButton]}
                onPress={() => finish(text)}
                accessibilityRole="button"
                accessibilityLabel={t('pinned.save')}
              >
                <Text style={styles.saveText}>{t('pinned.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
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
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerCopy: { flex: 1, marginRight: 12 },
  title: { ...sheetChrome.title },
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
  input: {
    minHeight: 110,
    maxHeight: 220,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: 12,
    backgroundColor: colors.border,
    color: colors.text,
    fontSize: 15,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  button: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
  },
  clearButton: { backgroundColor: colors.border },
  clearText: { color: colors.textSecondary, fontSize: 15, fontWeight: '700' },
  saveButton: { backgroundColor: colors.primary },
  saveText: { color: colors.onPrimary, fontSize: 15, fontWeight: '800' },
});
