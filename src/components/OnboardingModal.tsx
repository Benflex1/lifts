import React, { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, Download, Upload } from 'lucide-react-native';
import { useSettings } from '../context/SettingsContext';
import { useWorkout } from '../context/WorkoutContext';
import { setSetting } from '../database/db';
import { useBackupTransfer } from '../hooks/useBackupTransfer';
import { useCsvImportFlow } from '../hooks/useCsvImportFlow';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { useRefreshAfterImport } from '../hooks/useRefreshAfterImport';
import { useI18n } from '../i18n';
import { colors, radii } from '../theme';
import type { WeightUnit } from '../utils/units';
import { reportError } from '../utils/errorReporting';
import { ONBOARDING_COMPLETED_KEY, ONBOARDING_REST_CHOICES } from '../workout/onboarding';
import { formatRestSetting } from '../workout/sets';
import { CsvImportModal } from './CsvImportModal';
import { sheetChrome } from './sheetChrome';

export interface OnboardingModalProps {
  visible: boolean;
  /** Called after the welcome flag has been written, whether the person finished or skipped. */
  onFinish: () => void;
}

type Step = 1 | 2 | 3;
const STEP_COUNT = 3;
const STEP_TITLE_KEYS = {
  1: 'onboarding.unitTitle',
  2: 'onboarding.dataTitle',
  3: 'onboarding.featuresTitle',
} as const;

const UNIT_OPTIONS: {
  unit: WeightUnit;
  titleKey: 'settings.unitKg' | 'settings.unitLb';
  descriptionKey: 'settings.unitMetric' | 'settings.unitImperial';
  a11yKey: 'settings.setUnitKgA11y' | 'settings.setUnitLbA11y';
}[] = [
  {
    unit: 'kg',
    titleKey: 'settings.unitKg',
    descriptionKey: 'settings.unitMetric',
    a11yKey: 'settings.setUnitKgA11y',
  },
  {
    unit: 'lb',
    titleKey: 'settings.unitLb',
    descriptionKey: 'settings.unitImperial',
    a11yKey: 'settings.setUnitLbA11y',
  },
];

/** A short welcome flow: weight unit, bringing history over, and a few opt-in features. */
export function OnboardingModal({ visible, onFinish }: OnboardingModalProps) {
  const { t } = useI18n();
  const modalA11yRef = useModalAccessibility(visible);
  const {
    unit,
    setUnit,
    bodyWeightEnabled,
    setBodyWeightEnabled,
    trackingTypesEnabled,
    setTrackingTypesEnabled,
    defaultRestSeconds,
    setDefaultRestSeconds,
  } = useSettings();
  const { gyms } = useWorkout();
  const [step, setStep] = useState<Step>(1);
  // Only what the person changed on step 3. Everything else follows the settings as they are now
  // (an import or restore in step 2 may have changed them) and is never written back.
  const [choices, setChoices] = useState<{
    bodyWeight?: boolean;
    tracking?: boolean;
    restSeconds?: number;
  }>({});
  const bodyWeight = choices.bodyWeight ?? bodyWeightEnabled;
  const tracking = choices.tracking ?? trackingTypesEnabled;
  const restSeconds = choices.restSeconds ?? defaultRestSeconds;
  const [isFinishing, setIsFinishing] = useState(false);

  // A screen reader hears where the person is now; the new content is not focused by itself.
  const goToStep = (next: Step) => {
    setStep(next);
    AccessibilityInfo.announceForAccessibility(
      t('onboarding.stepAnnouncement', {
        step: next,
        total: STEP_COUNT,
        title: t(STEP_TITLE_KEYS[next]),
      }),
    );
  };

  const refreshAfterImport = useRefreshAfterImport();
  // What was brought in shows at once: settings (step 3 starts from them), lists and reminders.
  const afterDataBroughtIn = async () => {
    await refreshAfterImport();
    goToStep(3);
  };
  const csv = useCsvImportFlow({ defaultUnit: unit, onImported: afterDataBroughtIn });
  const backup = useBackupTransfer({ unit, onRestored: afterDataBroughtIn });

  useEffect(() => {
    if (!visible) return;
    setStep(1);
    setChoices({});
    setIsFinishing(false);
  }, [visible]);

  if (!visible) return null;

  const complete = async () => {
    try {
      await setSetting(ONBOARDING_COMPLETED_KEY, 'true');
    } catch (error) {
      reportError(error, { scope: 'onboarding.complete' });
    }
    onFinish();
  };

  // Stored even when it is the unit already shown, so a restore (which keeps stored keys) keeps it.
  const chooseUnit = (next: WeightUnit) => {
    void setUnit(next).catch(() => {});
  };

  const finish = async () => {
    if (isFinishing) return;
    setIsFinishing(true);
    // Each setter reports its own failure to the person; one failing must not block the others.
    if (bodyWeight !== bodyWeightEnabled) await setBodyWeightEnabled(bodyWeight).catch(() => {});
    if (tracking !== trackingTypesEnabled) await setTrackingTypesEnabled(tracking).catch(() => {});
    if (restSeconds !== defaultRestSeconds)
      await setDefaultRestSeconds(restSeconds).catch(() => {});
    await complete();
  };

  return (
    <>
      <Modal
        // The import preview is a modal of its own; this one steps aside while it is open.
        visible={csv.preview === null}
        transparent
        animationType="fade"
        onRequestClose={() => void complete()}
        accessibilityViewIsModal
      >
        <View style={styles.overlay}>
          <View
            ref={modalA11yRef}
            accessibilityViewIsModal
            style={styles.container}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.header}>
              <Text style={styles.stepLabel}>
                {t('onboarding.step', { step, total: STEP_COUNT })}
              </Text>
              <TouchableOpacity
                style={styles.skipButton}
                onPress={() => void complete()}
                testID="onboarding-skip"
                accessibilityRole="button"
                accessibilityLabel={t('onboarding.skipA11y')}
                hitSlop={8}
              >
                <Text style={styles.skipText}>{t('onboarding.skip')}</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">
              {step === 1 && (
                <View>
                  <Text style={styles.title}>{t('onboarding.unitTitle')}</Text>
                  <Text style={styles.subtitle}>{t('onboarding.unitSubtitle')}</Text>
                  <View
                    accessibilityRole="radiogroup"
                    accessibilityLabel={t('onboarding.unitGroupA11y')}
                  >
                    {UNIT_OPTIONS.map(option => {
                      const selected = unit === option.unit;
                      return (
                        <TouchableOpacity
                          key={option.unit}
                          style={[styles.choice, selected && styles.choiceActive]}
                          onPress={() => chooseUnit(option.unit)}
                          accessibilityRole="radio"
                          accessibilityLabel={t(option.a11yKey)}
                          accessibilityState={{ checked: selected }}
                        >
                          <View style={styles.choiceText}>
                            <Text style={styles.choiceTitle}>{t(option.titleKey)}</Text>
                            <Text style={styles.choiceDescription}>{t(option.descriptionKey)}</Text>
                          </View>
                          {selected && <Check size={20} color={colors.primary} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {step === 2 && (
                <View>
                  <Text style={styles.title}>{t('onboarding.dataTitle')}</Text>
                  <Text style={styles.subtitle}>{t('onboarding.dataSubtitle')}</Text>
                  <TouchableOpacity
                    style={styles.choice}
                    onPress={csv.startImport}
                    accessibilityRole="button"
                    accessibilityLabel={t('onboarding.import')}
                  >
                    <Download size={20} color={colors.textSoft} />
                    <Text style={[styles.choiceTitle, styles.choiceText]}>
                      {t('onboarding.import')}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.choice}
                    onPress={backup.restoreBackup}
                    accessibilityRole="button"
                    accessibilityLabel={t('onboarding.restore')}
                  >
                    <Upload size={20} color={colors.textSoft} />
                    <Text style={[styles.choiceTitle, styles.choiceText]}>
                      {t('onboarding.restore')}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {step === 3 && (
                <View>
                  <Text style={styles.title}>{t('onboarding.featuresTitle')}</Text>
                  <Text style={styles.subtitle}>{t('onboarding.featuresSubtitle')}</Text>
                  <View style={styles.switchRow}>
                    <View style={styles.choiceText}>
                      <Text style={styles.choiceTitle}>{t('settings.bodyWeightTitle')}</Text>
                      <Text style={styles.choiceDescription}>
                        {t('settings.bodyWeightSubtitle')}
                      </Text>
                    </View>
                    <Switch
                      value={bodyWeight}
                      onValueChange={value => setChoices(c => ({ ...c, bodyWeight: value }))}
                      trackColor={{ false: colors.control, true: colors.primary }}
                      thumbColor={bodyWeight ? colors.text : colors.textSecondary}
                      accessibilityLabel={t('settings.bodyWeightTitle')}
                      accessibilityRole="switch"
                      accessibilityState={{ checked: bodyWeight }}
                    />
                  </View>
                  <View style={styles.switchRow}>
                    <View style={styles.choiceText}>
                      <Text style={styles.choiceTitle}>{t('settings.trackingTypesTitle')}</Text>
                      <Text style={styles.choiceDescription}>
                        {t('settings.trackingTypesSubtitle')}
                      </Text>
                    </View>
                    <Switch
                      value={tracking}
                      onValueChange={value => setChoices(c => ({ ...c, tracking: value }))}
                      trackColor={{ false: colors.control, true: colors.primary }}
                      thumbColor={tracking ? colors.text : colors.textSecondary}
                      accessibilityLabel={t('settings.trackingTypesA11y')}
                      accessibilityRole="switch"
                      accessibilityState={{ checked: tracking }}
                    />
                  </View>
                  <Text style={styles.choiceTitle}>{t('settings.defaultRestTitle')}</Text>
                  <Text style={styles.choiceDescription}>{t('settings.defaultRestSubtitle')}</Text>
                  <View style={styles.restRow}>
                    {ONBOARDING_REST_CHOICES.map(seconds => {
                      const label = formatRestSetting(seconds, t('settings.off'));
                      const selected = restSeconds === seconds;
                      return (
                        <TouchableOpacity
                          key={seconds}
                          style={[styles.restChip, selected && styles.choiceActive]}
                          onPress={() => setChoices(c => ({ ...c, restSeconds: seconds }))}
                          accessibilityRole="button"
                          accessibilityLabel={t('settings.defaultRestA11y', { value: label })}
                          accessibilityState={{ selected }}
                        >
                          <Text style={styles.choiceTitle}>{label}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}
            </ScrollView>

            <TouchableOpacity
              style={[styles.primaryButton, isFinishing && styles.primaryDisabled]}
              onPress={step === 3 ? () => void finish() : () => goToStep(step === 1 ? 2 : 3)}
              disabled={isFinishing}
              accessibilityRole="button"
              accessibilityLabel={step === 3 ? t('common.done') : t('onboarding.next')}
              accessibilityState={{ disabled: isFinishing }}
            >
              <Text style={styles.primaryText}>
                {step === 3 ? t('common.done') : t('onboarding.next')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <CsvImportModal
        visible={csv.preview !== null}
        preview={csv.preview}
        fileName={csv.fileName}
        gyms={gyms}
        selectedGymId={csv.gymId}
        onSelectGymId={csv.selectGym}
        skipDuplicates={csv.skipDuplicates}
        onToggleSkipDuplicates={csv.toggleSkipDuplicates}
        onConfirmImport={csv.confirmImport}
        onClose={csv.closePreview}
        isImporting={csv.isImporting}
        onAssignExercise={csv.assignExercise}
        onSetCustomExercise={csv.setCustomExercise}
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
    maxWidth: 420,
    maxHeight: '90%',
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  stepLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  skipButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  skipText: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
  body: { flexShrink: 1 },
  title: { ...sheetChrome.title },
  subtitle: {
    marginTop: 4,
    marginBottom: 16,
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    marginBottom: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: radii.md,
    backgroundColor: colors.border,
  },
  choiceActive: { borderColor: colors.primary },
  choiceText: { flex: 1 },
  choiceTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  choiceDescription: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  restRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  restChip: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: radii.md,
    backgroundColor: colors.border,
  },
  primaryButton: {
    minHeight: 48,
    marginTop: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    backgroundColor: colors.primary,
  },
  primaryDisabled: { opacity: 0.5 },
  primaryText: { color: colors.onPrimary, fontSize: 15, fontWeight: '800' },
});
