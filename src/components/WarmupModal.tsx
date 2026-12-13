import React, { useState, useEffect, useMemo } from 'react';
import { Modal, View, Text, StyleSheet, ScrollView, Platform } from 'react-native';
import { AppTouchable } from './ui';
import { X, Flame, Check, Layers, Plus, Minus, Trash2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { bestEffortHaptic } from '../utils/haptics';
import { ActiveExercise } from '../types';
import { WeightUnit, kgToDisplay, displayToKg } from '../utils/units';
import {
  WarmupPreset,
  WARMUP_PRESETS,
  warmupPresetName,
  warmupPresetDescription,
  WarmupStepRatio,
  getDefaultBarWeight,
  generateWarmupRamp,
  formatPlateBreakdown,
  getDefaultIncrement,
} from '../workout/warmup';
import { WeightInput } from './WeightInput';
import { BarbellSleeveVisual } from './BarbellSleeveVisual';
import { colors } from '../theme';
import { useI18n } from '../i18n';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';

interface WarmupModalProps {
  visible: boolean;
  activeExercise: ActiveExercise | null;
  unit: WeightUnit;
  onClose: () => void;
  onApplyWarmupSets: (
    warmupSets: { weightKg: number; reps: number }[],
    replaceExisting: boolean,
  ) => void;
}

export const WarmupModal: React.FC<WarmupModalProps> = ({
  visible,
  activeExercise,
  unit,
  onClose,
  onApplyWarmupSets,
}) => {
  const { t, tn } = useI18n();
  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.
  const modalA11yRef = useModalAccessibility(visible);
  const [selectedPreset, setSelectedPreset] = useState<WarmupPreset>('single');
  const [workingWeightDisplay, setWorkingWeightDisplay] = useState<number>(0);
  const [barWeightDisplay, setBarWeightDisplay] = useState<number>(20);
  const [replaceExisting, setReplaceExisting] = useState<boolean>(true);
  const [selectedStepIndex, setSelectedStepIndex] = useState<number>(0);
  const [excludedStepIndices, setExcludedStepIndices] = useState<Set<number>>(new Set());
  const [customReps, setCustomReps] = useState<Record<number, number>>({});
  const [customStepRatios, setCustomStepRatios] = useState<WarmupStepRatio[]>([
    { percentage: 0, reps: 10, useBarIfAvailable: true },
    { percentage: 0.5, reps: 5 },
    { percentage: 0.7, reps: 3 },
    { percentage: 0.85, reps: 1 },
  ]);

  // Reset per-session selections when modal opens or exercise changes
  useEffect(() => {
    if (!visible) return;
    setExcludedStepIndices(new Set());
    setCustomReps({});
    setSelectedStepIndex(0);
  }, [visible, activeExercise?.id]);

  // Initialize weights when modal becomes visible or activeExercise changes
  useEffect(() => {
    if (!visible || !activeExercise) return;

    // Detect bar weight based on equipment
    const defaultBar = getDefaultBarWeight(
      activeExercise.exercise?.equipment,
      activeExercise.exercise?.category,
      unit,
    );
    setBarWeightDisplay(defaultBar);

    // Detect working weight from first normal working set or ghost stats
    let initialWorkingKg: number;
    const workingSet = activeExercise.sets.find(s => s.type !== 'warmup' && s.weightKg > 0);
    if (workingSet) {
      initialWorkingKg = workingSet.weightKg;
    } else {
      const ghostSet = activeExercise.sets.find(s => (s.previousWeightKg || 0) > 0);
      if (ghostSet && ghostSet.previousWeightKg) {
        initialWorkingKg = ghostSet.previousWeightKg;
      } else {
        // Sensible fallback
        initialWorkingKg =
          defaultBar > 0
            ? unit === 'lb'
              ? displayToKg(135, 'lb')
              : 60
            : unit === 'lb'
              ? displayToKg(50, 'lb')
              : 20;
      }
    }

    setWorkingWeightDisplay(kgToDisplay(initialWorkingKg, unit));
  }, [visible, activeExercise, unit]);

  const workingWeightKg = useMemo(() => {
    return displayToKg(workingWeightDisplay, unit);
  }, [workingWeightDisplay, unit]);

  const barWeightKg = useMemo(() => {
    return displayToKg(barWeightDisplay, unit);
  }, [barWeightDisplay, unit]);

  const generatedRamp = useMemo(() => {
    if (workingWeightKg <= 0) return [];
    return generateWarmupRamp(
      {
        workingWeightKg,
        barWeightKg,
        unit,
        preset: selectedPreset,
        customSteps: selectedPreset === 'custom' ? customStepRatios : undefined,
        roundIncrement: getDefaultIncrement(unit),
      },
      t,
    );
  }, [workingWeightKg, barWeightKg, unit, selectedPreset, customStepRatios, t]);

  const safeSelectedIndex = Math.min(
    Math.max(0, selectedStepIndex),
    Math.max(0, generatedRamp.length - 1),
  );
  const activeSelectedStep = generatedRamp[safeSelectedIndex];

  const includedSteps = useMemo(() => {
    return generatedRamp.filter(s => !excludedStepIndices.has(s.setIndex));
  }, [generatedRamp, excludedStepIndices]);

  if (!visible || !activeExercise) return null;

  const toggleIncludeStep = (stepIndex: number) => {
    setExcludedStepIndices(prev => {
      const next = new Set(prev);
      if (next.has(stepIndex)) {
        next.delete(stepIndex);
      } else {
        next.add(stepIndex);
      }
      return next;
    });
  };

  const adjustCustomStepPct = (index: number, deltaPct: number) => {
    setCustomStepRatios(prev =>
      prev.map((step, idx) => {
        if (idx !== index) return step;
        const newPct = Math.max(
          0,
          Math.min(0.95, Math.round((step.percentage + deltaPct) * 100) / 100),
        );
        return { ...step, percentage: newPct, useBarIfAvailable: newPct === 0 };
      }),
    );
  };

  const adjustCustomStepReps = (index: number, deltaReps: number) => {
    setCustomStepRatios(prev =>
      prev.map((step, idx) => {
        if (idx !== index) return step;
        const newReps = Math.max(1, Math.min(50, step.reps + deltaReps));
        return { ...step, reps: newReps };
      }),
    );
  };

  const adjustStepReps = (stepIndex: number, delta: number, defaultReps: number) => {
    const current = customReps[stepIndex] ?? defaultReps;
    const nextVal = Math.max(1, Math.min(50, current + delta));
    setCustomReps(prev => ({ ...prev, [stepIndex]: nextVal }));
  };

  const handleAddCustomStep = () => {
    const last = customStepRatios[customStepRatios.length - 1];
    const newPct = last ? Math.min(0.95, Math.round((last.percentage + 0.15) * 100) / 100) : 0.5;
    setCustomStepRatios(prev => [...prev, { percentage: newPct, reps: 2 }]);
  };

  const handleRemoveCustomStep = (index: number) => {
    if (customStepRatios.length <= 1) return;
    setCustomStepRatios(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleApply = () => {
    if (includedSteps.length === 0) return;
    if (Platform.OS !== 'web') {
      bestEffortHaptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
    }

    const setsToApply = includedSteps.map(s => ({
      weightKg: s.weightKg,
      reps: customReps[s.setIndex] ?? s.reps,
    }));

    onApplyWarmupSets(setsToApply, replaceExisting);
    onClose();
  };

  const exerciseName = activeExercise.exercise?.name || t('warmup.exerciseFallback');

  return (
    <Modal visible={visible} transparent={true} animationType="fade" onRequestClose={onClose}>
      <View ref={modalA11yRef} accessibilityViewIsModal style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Flame size={20} color={colors.warning} />
              <Text style={styles.headerTitle}>{t('warmup.title')}</Text>
            </View>
            <AppTouchable
              onPress={onClose}
              style={styles.closeButton}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={t('warmup.closeA11y')}
            >
              <X size={20} color={colors.textSecondary} />
            </AppTouchable>
          </View>
          <Text style={styles.exerciseSubtitle} numberOfLines={1}>
            {exerciseName}
          </Text>

          <ScrollView style={styles.scrollArea} keyboardShouldPersistTaps="handled">
            {/* Working Weight & Bar Configuration */}
            <View style={styles.configSection}>
              <View style={styles.inputGroup}>
                <Text style={styles.fieldLabel}>{t('warmup.workingWeight', { unit })}</Text>
                <View style={styles.weightInputWrap}>
                  <WeightInput
                    unit={unit}
                    value={workingWeightKg}
                    isEdited={true}
                    onCommit={(newKg: number) => {
                      setWorkingWeightDisplay(kgToDisplay(newKg, unit));
                    }}
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.fieldLabel}>{t('warmup.barBaseline')}</Text>
                <View style={styles.barChipsRow}>
                  <AppTouchable
                    style={[
                      styles.chip,
                      barWeightDisplay === (unit === 'lb' ? 45 : 20) && styles.chipActive,
                    ]}
                    onPress={() => setBarWeightDisplay(unit === 'lb' ? 45 : 20)}
                    accessibilityRole="button"
                    accessibilityLabel={t('warmup.barA11y', {
                      weight: unit === 'lb' ? 45 : 20,
                      unit,
                    })}
                    accessibilityState={{
                      selected: barWeightDisplay === (unit === 'lb' ? 45 : 20),
                    }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        barWeightDisplay === (unit === 'lb' ? 45 : 20) && styles.chipTextActive,
                      ]}
                    >
                      {t('warmup.barChipStandard', { weight: unit === 'lb' ? 45 : 20, unit })}
                    </Text>
                  </AppTouchable>

                  <AppTouchable
                    style={[
                      styles.chip,
                      barWeightDisplay === (unit === 'lb' ? 35 : 15) && styles.chipActive,
                    ]}
                    onPress={() => setBarWeightDisplay(unit === 'lb' ? 35 : 15)}
                    accessibilityRole="button"
                    accessibilityLabel={t('warmup.barA11y', {
                      weight: unit === 'lb' ? 35 : 15,
                      unit,
                    })}
                    accessibilityState={{
                      selected: barWeightDisplay === (unit === 'lb' ? 35 : 15),
                    }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        barWeightDisplay === (unit === 'lb' ? 35 : 15) && styles.chipTextActive,
                      ]}
                    >
                      {unit === 'lb' ? '35 lb' : '15 kg'}
                    </Text>
                  </AppTouchable>

                  <AppTouchable
                    style={[styles.chip, barWeightDisplay === 0 && styles.chipActive]}
                    onPress={() => setBarWeightDisplay(0)}
                    accessibilityRole="button"
                    accessibilityLabel={t('warmup.noBarA11y')}
                    accessibilityState={{ selected: barWeightDisplay === 0 }}
                  >
                    <Text
                      style={[styles.chipText, barWeightDisplay === 0 && styles.chipTextActive]}
                    >
                      {t('warmup.noBarChip')}
                    </Text>
                  </AppTouchable>
                </View>
              </View>
            </View>

            {/* Protocol / Preset Selection */}
            <View style={styles.presetsSection}>
              <Text style={styles.fieldLabel}>{t('warmup.protocol')}</Text>
              <View style={styles.presetButtonsGrid}>
                {(
                  [
                    'single',
                    'quick',
                    'strength',
                    'hypertrophy',
                    'heavy',
                    'custom',
                  ] as WarmupPreset[]
                ).map(presetKey => {
                  const presetName = warmupPresetName(presetKey, t);
                  const isSelected = selectedPreset === presetKey;
                  const stepCount =
                    presetKey === 'custom'
                      ? customStepRatios.length
                      : WARMUP_PRESETS[presetKey].steps.length;
                  return (
                    <AppTouchable
                      key={presetKey}
                      style={[styles.presetCard, isSelected && styles.presetCardActive]}
                      onPress={() => setSelectedPreset(presetKey)}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel={tn('warmup.presetA11y', stepCount, { name: presetName })}
                      accessibilityState={{ selected: isSelected }}
                    >
                      <View style={styles.presetHeader}>
                        <Text style={[styles.presetTitle, isSelected && styles.presetTitleActive]}>
                          {presetName}
                        </Text>
                        <Text style={[styles.presetCount, isSelected && styles.presetCountActive]}>
                          {tn('warmup.setCount', stepCount)}
                        </Text>
                      </View>
                      <Text style={styles.presetDesc} numberOfLines={2}>
                        {warmupPresetDescription(presetKey, t)}
                      </Text>
                    </AppTouchable>
                  );
                })}
              </View>

              {/* Custom Protocol Steps Manager */}
              {selectedPreset === 'custom' && (
                <View style={styles.customStepsContainer}>
                  <View style={styles.customStepsHeader}>
                    <Text style={styles.customStepsTitle}>{t('warmup.customSteps')}</Text>
                    <AppTouchable
                      style={styles.addCustomStepBtn}
                      onPress={handleAddCustomStep}
                      accessibilityRole="button"
                      accessibilityLabel={t('warmup.addStepA11y')}
                    >
                      <Plus size={13} color={colors.primary} />
                      <Text style={styles.addCustomStepText}>{t('warmup.addStep')}</Text>
                    </AppTouchable>
                  </View>
                  <View style={styles.customStepsList}>
                    {customStepRatios.map((cs, cIdx) => (
                      <View key={`custom-${cIdx}`} style={styles.customStepRow}>
                        <Text style={styles.customStepNum}>#{cIdx + 1}</Text>

                        {/* Percentage Stepper */}
                        <View style={styles.customStepper}>
                          <AppTouchable
                            style={styles.customStepBtn}
                            onPress={() => adjustCustomStepPct(cIdx, -0.05)}
                            disabled={cs.percentage <= 0}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            accessibilityRole="button"
                            accessibilityLabel={t('warmup.decreasePctA11y', { n: cIdx + 1 })}
                            accessibilityState={{ disabled: cs.percentage <= 0 }}
                          >
                            <Minus
                              size={10}
                              color={cs.percentage <= 0 ? colors.textFaint : colors.textSecondary}
                            />
                          </AppTouchable>
                          <Text style={styles.customStepLabel}>
                            {cs.percentage === 0 && cs.useBarIfAvailable
                              ? t('warmup.barLabel')
                              : `${Math.round(cs.percentage * 100)}%`}
                          </Text>
                          <AppTouchable
                            style={styles.customStepBtn}
                            onPress={() => adjustCustomStepPct(cIdx, 0.05)}
                            disabled={cs.percentage >= 0.95}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            accessibilityRole="button"
                            accessibilityLabel={t('warmup.increasePctA11y', { n: cIdx + 1 })}
                            accessibilityState={{ disabled: cs.percentage >= 0.95 }}
                          >
                            <Plus
                              size={10}
                              color={
                                cs.percentage >= 0.95 ? colors.textFaint : colors.textSecondary
                              }
                            />
                          </AppTouchable>
                        </View>

                        <Text style={styles.customStepSeparator}>·</Text>

                        {/* Reps Stepper */}
                        <View style={styles.customStepper}>
                          <AppTouchable
                            style={styles.customStepBtn}
                            onPress={() => adjustCustomStepReps(cIdx, -1)}
                            disabled={cs.reps <= 1}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            accessibilityRole="button"
                            accessibilityLabel={t('warmup.decreaseRepsA11y', { n: cIdx + 1 })}
                            accessibilityState={{ disabled: cs.reps <= 1 }}
                          >
                            <Minus
                              size={10}
                              color={cs.reps <= 1 ? colors.textFaint : colors.textSecondary}
                            />
                          </AppTouchable>
                          <Text style={styles.customStepReps}>
                            {t('common.repsCount', { count: cs.reps })}
                          </Text>
                          <AppTouchable
                            style={styles.customStepBtn}
                            onPress={() => adjustCustomStepReps(cIdx, 1)}
                            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                            accessibilityRole="button"
                            accessibilityLabel={t('warmup.increaseRepsA11y', { n: cIdx + 1 })}
                          >
                            <Plus size={10} color={colors.textSecondary} />
                          </AppTouchable>
                        </View>

                        {customStepRatios.length > 1 && (
                          <AppTouchable
                            style={styles.deleteCustomBtn}
                            onPress={() => handleRemoveCustomStep(cIdx)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            accessibilityRole="button"
                            accessibilityLabel={t('warmup.removeStepA11y', { n: cIdx + 1 })}
                          >
                            <Trash2 size={14} color={colors.danger} />
                          </AppTouchable>
                        )}
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </View>

            {/* Calculated Warmup Ramp Table */}
            <View style={styles.tableSection}>
              <View style={styles.tableHeader}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={[styles.th, { width: 28 }]}
                >
                  {t('warmup.colUse')}
                </Text>
                <Text style={[styles.th, { width: 32 }]}>{t('warmup.colSet')}</Text>
                <Text style={[styles.th, { width: 44 }]}>%</Text>
                <Text style={[styles.th, { flex: 1.1 }]}>{t('warmup.colWeight')}</Text>
                <Text style={[styles.th, { width: 72, textAlign: 'center' }]}>
                  {t('warmup.colReps')}
                </Text>
                <Text style={[styles.th, { flex: 1.1, textAlign: 'right' }]}>
                  {t('warmup.colPlates')}
                </Text>
              </View>

              {generatedRamp.map((step, stepIdx) => {
                const platesSummary = formatPlateBreakdown(step.plates, unit, t);
                const isSelected = safeSelectedIndex === stepIdx;
                const isExcluded = excludedStepIndices.has(step.setIndex);
                const effectiveReps = customReps[step.setIndex] ?? step.reps;

                return (
                  <AppTouchable
                    key={`ramp-${step.setIndex}`}
                    style={[
                      styles.tableRow,
                      isSelected && styles.tableRowSelected,
                      isExcluded && styles.tableRowExcluded,
                    ]}
                    onPress={() => setSelectedStepIndex(stepIdx)}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={t(
                      isExcluded ? 'warmup.rowExcludedA11y' : 'warmup.rowA11y',
                      {
                        n: stepIdx + 1,
                      },
                    )}
                    accessibilityState={{ selected: isSelected }}
                  >
                    {/* Checkbox */}
                    <AppTouchable
                      style={[styles.stepCheckbox, !isExcluded && styles.stepCheckboxChecked]}
                      onPress={() => toggleIncludeStep(step.setIndex)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityRole="checkbox"
                      accessibilityLabel={t('warmup.includeA11y', { n: step.setIndex + 1 })}
                      accessibilityState={{ checked: !isExcluded }}
                    >
                      {!isExcluded && <Check size={11} color={colors.onPrimary} strokeWidth={3} />}
                    </AppTouchable>

                    {/* Set Pill */}
                    <View style={styles.warmupBadge}>
                      <Text style={styles.warmupBadgeText}>{t('history.setBadge.warmup')}</Text>
                    </View>

                    {/* Percentage */}
                    <Text style={styles.tdPct}>{step.label}</Text>

                    {/* Weight */}
                    <Text style={[styles.tdWeight, isExcluded && styles.tdTextExcluded]}>
                      {step.displayWeight} {unit}
                    </Text>

                    {/* Reps Adjuster */}
                    <View style={styles.repsControl}>
                      <AppTouchable
                        style={styles.repBtn}
                        onPress={() => adjustStepReps(step.setIndex, -1, step.reps)}
                        disabled={effectiveReps <= 1}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        accessibilityRole="button"
                        accessibilityLabel={t('warmup.decreaseSetRepsA11y', {
                          n: step.setIndex + 1,
                        })}
                        accessibilityState={{ disabled: effectiveReps <= 1 }}
                      >
                        <Minus
                          size={11}
                          color={effectiveReps <= 1 ? colors.textFaint : colors.textSoft}
                        />
                      </AppTouchable>
                      <Text style={[styles.tdReps, isExcluded && styles.tdTextExcluded]}>
                        {effectiveReps}
                      </Text>
                      <AppTouchable
                        style={styles.repBtn}
                        onPress={() => adjustStepReps(step.setIndex, 1, step.reps)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                        accessibilityRole="button"
                        accessibilityLabel={t('warmup.increaseSetRepsA11y', {
                          n: step.setIndex + 1,
                        })}
                      >
                        <Plus size={11} color={colors.textSoft} />
                      </AppTouchable>
                    </View>

                    {/* Plates Breakdown */}
                    <Text
                      style={[styles.tdPlates, isExcluded && styles.tdTextExcluded]}
                      numberOfLines={1}
                    >
                      {platesSummary || '—'}
                    </Text>
                  </AppTouchable>
                );
              })}

              {generatedRamp.length === 0 && (
                <Text style={styles.emptyNotice}>{t('warmup.emptyNotice')}</Text>
              )}
            </View>

            {/* Barbell Sleeve Loading Diagram for Selected Set */}
            {barWeightDisplay > 0 && activeSelectedStep && (
              <View style={styles.visualSection}>
                <View style={styles.visualHeader}>
                  <View style={styles.visualHeaderLeft}>
                    <Layers size={14} color={colors.primary} />
                    <Text style={styles.visualTitle}>
                      {t('warmup.sleeveTitle', {
                        n: activeSelectedStep.setIndex,
                        weight: activeSelectedStep.displayWeight,
                        unit,
                      })}
                    </Text>
                  </View>
                  <Text style={styles.visualHint}>{t('warmup.tapHint')}</Text>
                </View>
                <BarbellSleeveVisual calculation={activeSelectedStep.plates} unit={unit} />
              </View>
            )}

            {/* Options */}
            <AppTouchable
              style={styles.optionRow}
              onPress={() => setReplaceExisting(prev => !prev)}
              activeOpacity={0.7}
              accessibilityRole="checkbox"
              accessibilityLabel={t('warmup.replaceExisting')}
              accessibilityState={{ checked: replaceExisting }}
            >
              <View style={[styles.checkbox, replaceExisting && styles.checkboxChecked]}>
                {replaceExisting && <Check size={14} color={colors.onPrimary} strokeWidth={3} />}
              </View>
              <Text style={styles.optionText}>{t('warmup.replaceExisting')}</Text>
            </AppTouchable>
          </ScrollView>

          {/* Action Buttons */}
          <View style={styles.actionRow}>
            <AppTouchable
              style={styles.cancelBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('warmup.cancelA11y')}
            >
              <Text style={styles.cancelBtnText}>{t('common.cancel')}</Text>
            </AppTouchable>
            <AppTouchable
              style={[styles.applyBtn, includedSteps.length === 0 && styles.applyBtnDisabled]}
              disabled={includedSteps.length === 0}
              onPress={handleApply}
              accessibilityRole="button"
              accessibilityLabel={tn('warmup.addA11y', includedSteps.length)}
              accessibilityState={{ disabled: includedSteps.length === 0 }}
            >
              <Flame size={16} color={colors.text} />
              <Text style={styles.applyBtnText}>{tn('warmup.add', includedSteps.length)}</Text>
            </AppTouchable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    ...sheetChrome.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    ...sheetChrome.dialog,
    width: '100%',
    maxWidth: 440,
    maxHeight: '90%',
    overflow: 'hidden',
    display: 'flex',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 16,
    paddingHorizontal: 16,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  closeButton: {
    padding: 4,
  },
  exerciseSubtitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    paddingHorizontal: 16,
    marginTop: 2,
    marginBottom: 12,
  },
  scrollArea: {
    paddingHorizontal: 16,
  },
  configSection: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
    gap: 12,
  },
  inputGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  weightInputWrap: {
    width: 100,
    height: 38,
  },
  barChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.control,
    backgroundColor: colors.surfaceSunken,
  },
  chipActive: {
    borderColor: colors.warning,
    backgroundColor: colors.warningSoft,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.gold,
    fontWeight: '700',
  },
  presetsSection: {
    marginBottom: 14,
    gap: 8,
  },
  presetButtonsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetCard: {
    flex: 1,
    minWidth: '47%',
    backgroundColor: colors.surfaceAlt,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  presetCardActive: {
    borderColor: colors.warning,
    backgroundColor: colors.warningSoft,
  },
  presetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  presetTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  presetTitleActive: {
    color: colors.gold,
  },
  presetCount: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
  presetCountActive: {
    color: colors.warning,
  },
  presetDesc: {
    fontSize: 11,
    color: colors.textSecondary,
    lineHeight: 14,
  },
  tableSection: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
    marginBottom: 4,
  },
  th: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.textMuted,
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderStrong,
  },
  warmupBadge: {
    width: 24,
    height: 22,
    borderRadius: 6,
    backgroundColor: colors.warningSoft,
    borderWidth: 1,
    borderColor: colors.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  warmupBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.warning,
  },
  tdPct: {
    width: 50,
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  tdWeight: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: colors.text,
  },
  tdReps: {
    width: 44,
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
  },
  tdPlates: {
    flex: 1.2,
    fontSize: 11,
    fontWeight: '500',
    color: colors.primary,
    textAlign: 'right',
  },
  emptyNotice: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: 16,
  },
  customStepsContainer: {
    backgroundColor: colors.surfaceSunken,
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  customStepsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  customStepsTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  addCustomStepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: colors.primarySoft,
  },
  addCustomStepText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  customStepsList: {
    gap: 6,
  },
  customStepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 8,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 6,
  },
  customStepNum: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    width: 20,
  },
  customStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  customStepBtn: {
    width: 20,
    height: 20,
    borderRadius: 4,
    backgroundColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customStepInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  customStepLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
  },
  customStepSeparator: {
    fontSize: 12,
    color: colors.textMuted,
  },
  customStepReps: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.warning,
  },
  deleteCustomBtn: {
    padding: 4,
  },
  stepCheckbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.textFaint,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
    backgroundColor: colors.surfaceAlt,
  },
  stepCheckboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tableRowSelected: {
    backgroundColor: colors.surfaceAlt,
    borderColor: colors.textMuted,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 4,
  },
  tableRowExcluded: {
    opacity: 0.4,
  },
  tdTextExcluded: {
    textDecorationLine: 'line-through',
    color: colors.textMuted,
  },
  repsControl: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: 72,
    gap: 4,
  },
  repBtn: {
    width: 18,
    height: 18,
    borderRadius: 4,
    backgroundColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visualSection: {
    backgroundColor: colors.surfaceSunken,
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  visualHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  visualHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  visualTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 0.5,
  },
  visualHint: {
    fontSize: 10,
    color: colors.textMuted,
    fontWeight: '500',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.textFaint,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  optionText: {
    fontSize: 13,
    color: colors.textSoft,
    fontWeight: '500',
  },
  actionRow: {
    flexDirection: 'row',
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.control,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  applyBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: colors.warning,
  },
  applyBtnDisabled: {
    opacity: 0.5,
  },
  applyBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
});
