import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';
import { colors, radii } from '../theme';
import { useI18n } from '../i18n';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import type { WeightUnit } from '../utils/units';
import type { ExerciseGoal } from '../workout/exercise-prefs';
import { weightCodec } from '../workout/unitSwitch';
import { sheetChrome } from './sheetChrome';
import { SegmentedControl } from './ui';
import { WeightInput } from './WeightInput';

export interface GoalModalProps {
  visible: boolean;
  exerciseName?: string;
  /** The unit the exercise is logged in; the target is typed in it and stored in kg. */
  unit: WeightUnit;
  /** The current goal, loaded into the sheet each time it opens. */
  goal?: ExerciseGoal;
  onSave: (goal: ExerciseGoal) => void;
  onClear: () => void;
  onClose: () => void;
}

/** Sets or clears the target weight for an exercise. */
export function GoalModal({
  visible,
  exerciseName,
  unit,
  goal,
  onSave,
  onClear,
  onClose,
}: GoalModalProps) {
  const { t } = useI18n();
  const modalA11yRef = useModalAccessibility(visible);
  const [targetKg, setTargetKg] = useState(goal?.targetKg ?? 0);
  const [metric, setMetric] = useState<ExerciseGoal['metric']>(goal?.metric ?? 'weight');

  useEffect(() => {
    if (!visible) return;
    setTargetKg(goal?.targetKg ?? 0);
    setMetric(goal?.metric ?? 'weight');
    // Only when the sheet opens: typing must not be overwritten by a refreshed goal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const valid = Number.isFinite(targetKg) && targetKg > 0;

  const save = () => {
    if (!valid) return;
    onSave({ targetKg, metric, createdAt: goal?.createdAt ?? new Date().toISOString() });
    onClose();
  };

  const clear = () => {
    onClear();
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
                <Text style={styles.title}>{t('goal.title')}</Text>
                <Text style={styles.description} numberOfLines={2}>
                  {t('goal.description', { exercise: exerciseName ?? '' })}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={t('goal.close')}
                hitSlop={8}
              >
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <SegmentedControl
              options={[
                { key: 'weight', label: t('goal.metricWeight') },
                { key: '1rm', label: t('goal.metric1rm') },
              ]}
              value={metric}
              onChange={setMetric}
              accessibilityLabel={t('goal.metricA11y')}
            />

            <Text style={styles.fieldLabel}>{`${t('goal.targetLabel')} (${unit})`}</Text>
            <View style={styles.inputWrap}>
              <WeightInput
                unit={unit}
                value={targetKg}
                isEdited={targetKg > 0}
                onCommit={setTargetKg}
                // The input commits after a debounce; Save must use what is on screen already.
                onTextChange={text => setTargetKg(weightCodec.parse(text, unit) ?? 0)}
                style={styles.input}
                accessibilityLabel={t('goal.targetLabel')}
              />
            </View>
            {!valid && <Text style={styles.hint}>{t('goal.hint')}</Text>}

            <View style={styles.actions}>
              <TouchableOpacity
                style={[styles.button, styles.clearButton]}
                onPress={clear}
                accessibilityRole="button"
                accessibilityLabel={t('goal.clear')}
              >
                <Text style={styles.clearText}>{t('goal.clear')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, styles.saveButton, !valid && styles.saveDisabled]}
                onPress={save}
                disabled={!valid}
                accessibilityRole="button"
                accessibilityLabel={t('goal.save')}
                accessibilityState={{ disabled: !valid }}
              >
                <Text style={styles.saveText}>{t('goal.save')}</Text>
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
  fieldLabel: {
    marginTop: 16,
    marginBottom: 6,
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  inputWrap: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: 12,
    backgroundColor: colors.border,
  },
  input: { color: colors.text, fontSize: 18, fontWeight: '700', minHeight: 44 },
  hint: { marginTop: 6, color: colors.textMuted, fontSize: 12 },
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
  saveDisabled: { opacity: 0.4 },
  saveText: { color: colors.onPrimary, fontSize: 15, fontWeight: '800' },
});
