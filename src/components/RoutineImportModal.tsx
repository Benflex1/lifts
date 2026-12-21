import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Sparkles, X } from 'lucide-react-native';
import { colors, radii } from '../theme';
import { useI18n } from '../i18n';
import { useDialog } from '../context/DialogContext';
import { useSettings } from '../context/SettingsContext';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { getStore } from '../database/db';
import { reportError } from '../utils/errorReporting';
import { shareText } from '../utils/shareText';
import {
  buildRoutineImportPrompt,
  mostUsedExerciseIds,
  planRoutineImport,
  saveRoutineImportPlan,
  type RoutineImportPlan,
} from '../workout/routine-import';
import { sheetChrome } from './sheetChrome';

export interface RoutineImportModalProps {
  visible: boolean;
  onClose: () => void;
  /** Runs after at least one routine was saved, so the lists reload. */
  onImported: () => void | Promise<void>;
}

/**
 * Imports routines pasted as JSON in the Lifts routine format, and shares the prompt that teaches
 * an AI agent to write that format for this lifter's own exercise library.
 */
export function RoutineImportModal({ visible, onClose, onImported }: RoutineImportModalProps) {
  const { t, tn } = useI18n();
  const { notify } = useDialog();
  const { defaultRestSeconds } = useSettings();
  const modalA11yRef = useModalAccessibility(visible);
  const [text, setText] = useState('');
  const [plan, setPlan] = useState<RoutineImportPlan | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setText('');
      setPlan(null);
    }
  }, [visible]);

  const sharePrompt = async () => {
    setBusy(true);
    try {
      const store = await getStore();
      const [exercises, routines, usage] = await Promise.all([
        store.getAllExercises(),
        store.getRoutines(),
        store.getExerciseUsage(),
      ]);
      const prompt = buildRoutineImportPrompt({
        exercises,
        usedExerciseIds: mostUsedExerciseIds(usage),
        currentRoutines: routines,
      });
      const result = await shareText(prompt);
      if (result === 'copied') {
        await notify({
          title: t('routines.import.title'),
          message: t('routines.import.promptCopied'),
        });
      } else if (result === 'unavailable') {
        await notify({
          title: t('routines.import.title'),
          message: t('routines.import.promptUnavailable'),
        });
      }
    } catch (error) {
      reportError(error, { scope: 'routines.import.prompt' });
      await notify({ title: t('common.error'), message: t('routines.import.promptUnavailable') });
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    setBusy(true);
    try {
      const store = await getStore();
      const [exercises, routines] = await Promise.all([
        store.getAllExercises(),
        store.getRoutines(),
      ]);
      setPlan(
        planRoutineImport(
          text,
          exercises,
          {
            defaultRestSeconds,
            defaultFolder: t('routines.import.defaultFolder'),
            existingRoutines: routines,
          },
          t,
        ),
      );
    } catch (error) {
      reportError(error, { scope: 'routines.import.check' });
      await notify({ title: t('common.error'), message: t('routines.import.errJson') });
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    if (!plan || plan.routines.length === 0) return;
    setBusy(true);
    try {
      const store = await getStore();
      const result = await saveRoutineImportPlan(plan, store.saveRoutine.bind(store));
      if (result.saved > 0) await onImported();
      if (result.error !== undefined) {
        reportError(result.error, { scope: 'routines.import.save' });
        await notify({
          title: t('routines.import.failedTitle'),
          message: t('routines.import.failed', {
            saved: result.saved,
            total: plan.routines.length,
          }),
        });
        return;
      }
      await notify({
        title: t('routines.import.doneTitle'),
        message: tn('routines.import.done', result.saved),
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const canImport = plan !== null && plan.errors.length === 0 && plan.routines.length > 0;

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
                <Text style={styles.title}>{t('routines.import.title')}</Text>
                <Text style={styles.description}>{t('routines.import.intro')}</Text>
              </View>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={t('routines.import.closeA11y')}
                hitSlop={8}
              >
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.button, styles.promptButton]}
              onPress={sharePrompt}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t('routines.import.sharePromptA11y')}
              accessibilityState={{ disabled: busy }}
            >
              <Sparkles size={16} color={colors.primary} />
              <Text style={styles.promptText}>{t('routines.import.sharePrompt')}</Text>
            </TouchableOpacity>

            <TextInput
              style={styles.input}
              value={text}
              onChangeText={value => {
                setText(value);
                setPlan(null);
              }}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={t('routines.import.placeholder')}
              placeholderTextColor={colors.textMuted}
              textAlignVertical="top"
              accessibilityLabel={t('routines.import.inputA11y')}
            />

            {plan && (
              <ScrollView style={styles.result} contentContainerStyle={styles.resultContent}>
                {plan.errors.length > 0 && (
                  <View>
                    <Text style={[styles.resultHeading, styles.errorText]}>
                      {t('routines.import.errorsTitle')}
                    </Text>
                    {plan.errors.map((message, index) => (
                      <Text key={`e${index}`} style={styles.resultLine}>
                        • {message}
                      </Text>
                    ))}
                  </View>
                )}
                {plan.routines.map((routine, index) => (
                  <View key={`r${index}`} style={styles.routineRow}>
                    <Text style={styles.routineName}>{routine.name}</Text>
                    <Text style={styles.resultLine}>
                      {t('routines.import.routineFolder', { folder: routine.folderName })} ·{' '}
                      {tn('routines.exerciseCount', routine.exercises.length)}
                    </Text>
                  </View>
                ))}
                {plan.warnings.length > 0 && (
                  <View>
                    <Text style={[styles.resultHeading, styles.warningText]}>
                      {t('routines.import.warningsTitle')}
                    </Text>
                    {plan.warnings.map((message, index) => (
                      <Text key={`w${index}`} style={styles.resultLine}>
                        • {message}
                      </Text>
                    ))}
                  </View>
                )}
              </ScrollView>
            )}

            <View style={styles.actions}>
              {busy && <ActivityIndicator color={colors.primary} />}
              {canImport ? (
                <TouchableOpacity
                  style={[styles.button, styles.saveButton]}
                  onPress={confirmImport}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={tn('routines.import.confirm', plan.routines.length)}
                  accessibilityState={{ disabled: busy }}
                >
                  <Text style={styles.saveText}>
                    {tn('routines.import.confirm', plan.routines.length)}
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.button, styles.saveButton, !text.trim() && styles.disabled]}
                  onPress={check}
                  disabled={busy || !text.trim()}
                  accessibilityRole="button"
                  accessibilityLabel={t('routines.import.check')}
                  accessibilityState={{ disabled: busy || !text.trim() }}
                >
                  <Text style={styles.saveText}>{t('routines.import.check')}</Text>
                </TouchableOpacity>
              )}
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
    maxWidth: 520,
    maxHeight: '90%',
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
    minHeight: 140,
    maxHeight: 240,
    marginTop: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: 12,
    backgroundColor: colors.border,
    color: colors.text,
    fontSize: 13,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', // i18n-ignore: font names
  },
  result: { maxHeight: 220, marginTop: 12 },
  resultContent: { gap: 8 },
  resultHeading: { fontSize: 13, fontWeight: '700', marginBottom: 4 },
  resultLine: { color: colors.textSecondary, fontSize: 12, lineHeight: 17 },
  errorText: { color: colors.danger },
  warningText: { color: colors.warning },
  routineRow: { gap: 2 },
  routineName: { color: colors.text, fontSize: 14, fontWeight: '700' },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
  },
  button: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
  },
  promptButton: { flex: 0, backgroundColor: colors.border },
  promptText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  saveButton: { backgroundColor: colors.primary },
  saveText: { color: colors.onPrimary, fontSize: 15, fontWeight: '800' },
  disabled: { opacity: 0.5 },
});
