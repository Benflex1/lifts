import React, { useState, useEffect, useRef } from 'react';
import { Modal, View, Text, TextInput, StyleSheet } from 'react-native';
import { AppTouchable } from './ui';
import { Clock, Sparkles, AlertCircle, X, Check } from 'lucide-react-native';
import { Workout } from '../types';
import { formatDuration } from '../utils/calculator';
import {
  secondsToHoursMinutes,
  parseDurationInput,
  estimateWorkoutDuration,
} from '../workout/duration';
import { useI18n } from '../i18n';
import { colors } from '../theme';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';

interface Props {
  visible: boolean;
  initialDurationSeconds: number;
  workout?: Workout | null;
  title?: string;
  subtitle?: string;
  showSafetyPrompt?: boolean;
  onSave: (durationSeconds: number) => void;
  onClose: () => void;
}

export const WorkoutDurationModal: React.FC<Props> = ({
  visible,
  initialDurationSeconds,
  workout,
  title,
  subtitle,
  showSafetyPrompt = false,
  onSave,
  onClose,
}) => {
  const { t } = useI18n();
  const [hours, setHours] = useState('');
  const [minutes, setMinutes] = useState('');
  const [showCustomInputs, setShowCustomInputs] = useState(!showSafetyPrompt);
  const wasVisibleRef = useRef(false);

  useEffect(() => {
    if (visible && !wasVisibleRef.current) {
      const { hours: h, minutes: m } = secondsToHoursMinutes(initialDurationSeconds);
      setHours(h > 0 ? String(h) : '');
      setMinutes(String(m));
      setShowCustomInputs(!showSafetyPrompt);
    }
    wasVisibleRef.current = visible;
  }, [visible, initialDurationSeconds, showSafetyPrompt]);

  const estimatedDuration = workout ? estimateWorkoutDuration(workout) : 3600;

  const handleApplyEstimate = () => {
    onSave(estimatedDuration);
    onClose();
  };

  const handleKeepOriginal = () => {
    onSave(initialDurationSeconds);
    onClose();
  };

  const handleSaveCustom = () => {
    const totalSeconds = parseDurationInput(hours, minutes);
    onSave(totalSeconds);
    onClose();
  };

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(visible);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View ref={modalA11yRef} accessibilityViewIsModal style={styles.backdrop}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerIconCircle}>
              {showSafetyPrompt ? (
                <AlertCircle size={22} color={colors.warning} />
              ) : (
                <Clock size={22} color={colors.primary} />
              )}
            </View>
            <View style={styles.headerText}>
              <Text style={styles.title}>
                {title ||
                  (showSafetyPrompt ? t('duration.safetyTitle') : t('duration.adjustTitle'))}
              </Text>
              <Text style={styles.subtitle}>
                {subtitle ||
                  (showSafetyPrompt
                    ? t('duration.safetySubtitle', {
                        duration: formatDuration(initialDurationSeconds, t),
                      })
                    : t('duration.subtitle'))}
              </Text>
            </View>
            <AppTouchable
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel={t('duration.closeA11y')}
            >
              <X size={20} color={colors.textSecondary} />
            </AppTouchable>
          </View>

          {/* Prompt Choices for 4hr+ Safety */}
          {showSafetyPrompt && !showCustomInputs && (
            <View style={styles.safetyOptions}>
              <AppTouchable
                style={styles.estimatePrimaryButton}
                onPress={handleApplyEstimate}
                accessibilityRole="button"
                accessibilityLabel={t('duration.autoEstimateA11y')}
              >
                <Sparkles size={18} color={colors.black} />
                <View style={styles.buttonTextGroup}>
                  <Text style={styles.estimatePrimaryText}>{t('duration.autoEstimate')}</Text>
                  <Text style={styles.estimateSubText}>
                    {t('duration.autoEstimateSub', {
                      duration: formatDuration(estimatedDuration, t),
                    })}
                  </Text>
                </View>
              </AppTouchable>

              <AppTouchable
                style={styles.optionButton}
                onPress={() => setShowCustomInputs(true)}
                accessibilityRole="button"
                accessibilityLabel={t('duration.manualA11y')}
              >
                <Clock size={18} color={colors.primary} />
                <Text style={styles.optionButtonText}>{t('duration.enterCustom')}</Text>
              </AppTouchable>

              <AppTouchable
                style={styles.optionButtonSecondary}
                onPress={handleKeepOriginal}
                accessibilityRole="button"
                accessibilityLabel={t('duration.keepA11y')}
              >
                <Check size={18} color={colors.textSecondary} />
                <Text style={styles.optionButtonSecondaryText}>
                  {t('duration.keep', { duration: formatDuration(initialDurationSeconds, t) })}
                </Text>
              </AppTouchable>
            </View>
          )}

          {/* Time Input Fields (when custom inputs visible or regular mode) */}
          {showCustomInputs && (
            <View style={styles.inputsSection}>
              <View style={styles.timeInputsRow}>
                <View style={styles.inputGroup}>
                  <TextInput
                    style={styles.timeInput}
                    value={hours}
                    onChangeText={text => setHours(text.replace(/[^0-9]/g, ''))}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={3}
                  />
                  <Text style={styles.inputLabel}>{t('duration.hours')}</Text>
                </View>

                <Text style={styles.timeSeparator}>:</Text>

                <View style={styles.inputGroup}>
                  <TextInput
                    style={styles.timeInput}
                    value={minutes}
                    onChangeText={text => setMinutes(text.replace(/[^0-9]/g, ''))}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={2}
                  />
                  <Text style={styles.inputLabel}>{t('duration.minutes')}</Text>
                </View>
              </View>

              {workout && (
                <AppTouchable
                  style={styles.estimateChip}
                  onPress={() => {
                    const { hours: eh, minutes: em } = secondsToHoursMinutes(estimatedDuration);
                    setHours(eh > 0 ? String(eh) : '');
                    setMinutes(String(em));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('duration.suggestionA11y')}
                >
                  <Sparkles size={14} color={colors.warning} />
                  <Text style={styles.estimateChipText}>
                    {t('duration.estimateFromSets', {
                      duration: formatDuration(estimatedDuration, t),
                    })}
                  </Text>
                </AppTouchable>
              )}

              <View style={styles.actionsRow}>
                <AppTouchable
                  style={styles.cancelBtn}
                  onPress={onClose}
                  accessibilityRole="button"
                  accessibilityLabel={t('duration.cancelA11y')}
                >
                  <Text style={styles.cancelBtnText}>{t('common.cancel')}</Text>
                </AppTouchable>
                <AppTouchable
                  style={styles.saveBtn}
                  onPress={handleSaveCustom}
                  accessibilityRole="button"
                  accessibilityLabel={t('duration.saveA11y')}
                >
                  <Check size={18} color={colors.black} />
                  <Text style={styles.saveBtnText}>{t('duration.save')}</Text>
                </AppTouchable>
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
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
    gap: 12,
    marginBottom: 20,
  },
  headerIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  title: {
    ...sheetChrome.title,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  safetyOptions: {
    gap: 10,
    marginTop: 4,
  },
  estimatePrimaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.warning,
    borderRadius: 12,
    padding: 14,
  },
  buttonTextGroup: {
    flex: 1,
  },
  estimatePrimaryText: {
    color: colors.black,
    fontSize: 15,
    fontWeight: '800',
  },
  estimateSubText: {
    color: colors.warningSoft,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  optionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: 12,
    padding: 14,
  },
  optionButtonText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  optionButtonSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    padding: 12,
  },
  optionButtonSecondaryText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  inputsSection: {
    marginTop: 6,
  },
  timeInputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    marginBottom: 16,
  },
  inputGroup: {
    alignItems: 'center',
    gap: 6,
  },
  timeInput: {
    width: 80,
    height: 56,
    backgroundColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.control,
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
  },
  inputLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  timeSeparator: {
    color: colors.textMuted,
    fontSize: 28,
    fontWeight: '800',
    paddingBottom: 18,
  },
  estimateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 18,
    alignSelf: 'center',
  },
  estimateChipText: {
    color: colors.gold,
    fontSize: 12,
    fontWeight: '700',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  cancelBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.control,
  },
  cancelBtnText: {
    color: colors.textSoft,
    fontSize: 14,
    fontWeight: '700',
  },
  saveBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.success,
    paddingVertical: 12,
    borderRadius: 12,
  },
  saveBtnText: {
    color: colors.black,
    fontSize: 14,
    fontWeight: '800',
  },
});
