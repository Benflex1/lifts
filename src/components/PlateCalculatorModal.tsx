import React, { useState, useEffect } from 'react';
import { Modal, View, Text, TextInput, StyleSheet, ScrollView } from 'react-native';
import { AppTouchable } from './ui';
import { X, Check } from 'lucide-react-native';
import { calculatePlates, KG_PLATES, LB_PLATES } from '../utils/calculator';
import { kgToDisplay, displayToKg, WeightUnit } from '../utils/units';
import { colors } from '../theme';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';
import { useSettings } from '../context/SettingsContext';
import { useDialog } from '../context/DialogContext';
import { useI18n } from '../i18n';
import { createScopedId } from '../utils/ids';
import { sanitizeWeightInput } from '../workout/sets';
import {
  addCustomBar,
  barOptions,
  BarOption,
  CustomBar,
  MAX_CUSTOM_BAR_NAME_LENGTH,
  MAX_CUSTOM_BARS,
  removeCustomBar,
  STANDARD_BARS,
  resolveSelectedBar,
  validateCustomBarForm,
  customBarWeightLimit,
} from '../workout/barbell';

interface Props {
  visible: boolean;
  initialWeight?: number;
  /** The unit to open in: the exercise's unit, resolved by the caller. */
  unit: WeightUnit;
  onClose: () => void;
  onApply?: (weight: number) => void;
}

export const PlateCalculatorModal: React.FC<Props> = ({
  visible,
  initialWeight = 60,
  unit,
  onClose,
  onApply,
}) => {
  const [modalUnit, setModalUnit] = useState<WeightUnit>(unit);
  const [targetWeight, setTargetWeight] = useState(
    unit === 'lb' ? kgToDisplay(initialWeight, 'lb').toString() : initialWeight.toString(),
  );
  const { t } = useI18n();
  const { confirm } = useDialog();
  const { customBars, updateCustomBars } = useSettings();
  const [selectedBar, setSelectedBar] = useState<BarOption | null>(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newWeight, setNewWeight] = useState('');
  const [formError, setFormError] = useState<'name' | 'weight' | null>(null);

  useEffect(() => {
    if (visible) {
      setModalUnit(unit);
      const displayInit = unit === 'lb' ? kgToDisplay(initialWeight, 'lb') : initialWeight;
      setTargetWeight(displayInit.toString());
      setSelectedBar(null);
      setAdding(false);
    }
  }, [visible, initialWeight, unit]);

  const handleUnitToggle = (newUnit: WeightUnit) => {
    if (newUnit === modalUnit) return;
    const currentNum = parseFloat(targetWeight);
    if (!isNaN(currentNum) && currentNum > 0) {
      const kgVal = displayToKg(currentNum, modalUnit);
      const converted = kgToDisplay(kgVal, newUnit);
      setTargetWeight(converted.toString());
    }
    setModalUnit(newUnit);
  };

  const options = barOptions(modalUnit, customBars);
  const activeBar = resolveSelectedBar(options, selectedBar);
  const barWeight = activeBar.weight;

  const openForm = () => {
    setNewName('');
    setNewWeight('');
    setFormError(null);
    setAdding(true);
  };

  const saveBar = async () => {
    const result = validateCustomBarForm(newName, newWeight, modalUnit);
    if (!result.ok) {
      setFormError(result.error);
      return;
    }
    const bar: CustomBar = {
      id: createScopedId('bar'),
      name: result.name,
      weightKg: result.weightKg,
    };
    try {
      await updateCustomBars(bars => addCustomBar(bars, bar));
    } catch {
      return; // the settings provider already told the user
    }
    setAdding(false);
  };

  const askRemoveBar = async (option: BarOption) => {
    const id = option.customId;
    if (id === undefined) return;
    const name = customBars.find(bar => bar.id === id)?.name ?? '';
    const ok = await confirm({
      title: t('plates.removeBarTitle'),
      message: t('plates.removeBarMessage', { name }),
      confirmLabel: t('plates.removeBarConfirm'),
      cancelLabel: t('plates.cancelBar'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await updateCustomBars(bars => removeCustomBar(bars, id));
    } catch {
      // the settings provider already told the user
    }
  };
  const plates = modalUnit === 'kg' ? KG_PLATES : LB_PLATES;

  const numWeight = parseFloat(targetWeight) || 0;
  const calc = calculatePlates(numWeight, barWeight, plates);

  const getPlateColor = (weight: number) => {
    if (modalUnit === 'lb') {
      switch (weight) {
        case 45:
          return colors.danger; // Red
        case 35:
          return colors.gold; // Yellow
        case 25:
          return colors.primary; // Blue
        case 10:
          return colors.success; // Green
        case 5:
          return colors.text; // White
        case 2.5:
          return colors.textFaint; // Gray
        default:
          return colors.purple; // Purple
      }
    }
    switch (weight) {
      case 25:
        return colors.danger; // Red
      case 20:
        return colors.primary; // Blue
      case 15:
        return colors.gold; // Yellow
      case 10:
        return colors.success; // Green
      case 5:
        return colors.text; // White
      case 2.5:
        return colors.textFaint; // Gray
      default:
        return colors.purple; // Purple
    }
  };

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(visible);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View ref={modalA11yRef} accessibilityViewIsModal style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>{t('plates.title')}</Text>
            <AppTouchable
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel={t('plates.closeA11y')}
            >
              <X color={colors.textSecondary} size={24} />
            </AppTouchable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {/* Input Row */}
            <View style={styles.inputGroup}>
              <View style={styles.inputHeaderRow}>
                <Text style={styles.label}>{t('plates.targetLabel')}</Text>
                <View style={styles.unitToggleGroup}>
                  <AppTouchable
                    style={[styles.unitToggleBtn, modalUnit === 'kg' && styles.unitToggleBtnActive]}
                    onPress={() => handleUnitToggle('kg')}
                    accessibilityRole="button"
                    accessibilityLabel={t('plates.kilogramsA11y')}
                    accessibilityState={{ selected: modalUnit === 'kg' }}
                  >
                    <Text
                      style={[
                        styles.unitToggleText,
                        modalUnit === 'kg' && styles.unitToggleTextActive,
                      ]}
                    >
                      {'kg'.toUpperCase()}
                    </Text>
                  </AppTouchable>
                  <AppTouchable
                    style={[styles.unitToggleBtn, modalUnit === 'lb' && styles.unitToggleBtnActive]}
                    onPress={() => handleUnitToggle('lb')}
                    accessibilityRole="button"
                    accessibilityLabel={t('plates.poundsA11y')}
                    accessibilityState={{ selected: modalUnit === 'lb' }}
                  >
                    <Text
                      style={[
                        styles.unitToggleText,
                        modalUnit === 'lb' && styles.unitToggleTextActive,
                      ]}
                    >
                      {'lb'.toUpperCase()}
                    </Text>
                  </AppTouchable>
                </View>
              </View>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={targetWeight}
                  onChangeText={setTargetWeight}
                  selectTextOnFocus={true}
                  placeholder={t('plates.targetPlaceholder')}
                  placeholderTextColor={colors.textMuted}
                />
                <Text style={styles.unitText}>{modalUnit.toUpperCase()}</Text>
              </View>
            </View>

            {/* Bar Weight Selector */}
            <View style={styles.barSelectorGroup}>
              <Text style={styles.label}>{t('plates.barWeightLabel')}</Text>
              <View style={styles.pillRow}>
                {options.map(option => {
                  const selected = option.key === activeBar.key;
                  const isCustom = option.customId !== undefined;
                  const name = customBars.find(bar => bar.id === option.customId)?.name ?? '';
                  return (
                    <AppTouchable
                      key={option.key}
                      style={[styles.pill, selected && styles.pillActive]}
                      onPress={() => setSelectedBar(option)}
                      onLongPress={isCustom ? () => void askRemoveBar(option) : undefined}
                      accessibilityRole="button"
                      accessibilityLabel={
                        isCustom
                          ? t('plates.barA11y', { name, weight: option.weight, unit: modalUnit })
                          : t('plates.standardBarA11y', { weight: option.weight, unit: modalUnit })
                      }
                      accessibilityHint={isCustom ? t('plates.removeBarHint') : undefined}
                      accessibilityActions={
                        isCustom
                          ? [{ name: 'delete', label: t('plates.removeBarAction') }]
                          : undefined
                      }
                      onAccessibilityAction={isCustom ? () => void askRemoveBar(option) : undefined}
                      accessibilityState={{ selected }}
                    >
                      <Text style={[styles.pillText, selected && styles.pillTextActive]}>
                        {isCustom
                          ? `${option.label} ${modalUnit}`
                          : option.weight === STANDARD_BARS[modalUnit][0]
                            ? t('plates.olympic', { weight: option.weight, unit: modalUnit })
                            : `${option.weight} ${modalUnit}`}
                      </Text>
                    </AppTouchable>
                  );
                })}
                {customBars.length < MAX_CUSTOM_BARS && !adding && (
                  <AppTouchable
                    style={styles.pill}
                    onPress={openForm}
                    accessibilityRole="button"
                    accessibilityLabel={t('plates.addBarA11y')}
                  >
                    <Text style={styles.pillText}>{t('plates.addBar')}</Text>
                  </AppTouchable>
                )}
              </View>
              {adding && (
                <View style={styles.barForm}>
                  <TextInput
                    style={styles.formInput}
                    value={newName}
                    onChangeText={value => {
                      setNewName(value);
                      setFormError(null);
                    }}
                    maxLength={MAX_CUSTOM_BAR_NAME_LENGTH}
                    placeholder={t('plates.barNamePlaceholder')}
                    placeholderTextColor={colors.textMuted}
                    accessibilityLabel={t('plates.barName')}
                  />
                  <TextInput
                    style={styles.formInput}
                    value={newWeight}
                    onChangeText={value => {
                      setNewWeight(sanitizeWeightInput(value));
                      setFormError(null);
                    }}
                    keyboardType="decimal-pad"
                    placeholder={modalUnit}
                    placeholderTextColor={colors.textMuted}
                    accessibilityLabel={t('plates.barWeight', { unit: modalUnit })}
                  />
                  {formError && (
                    <Text style={styles.formError} accessibilityRole="alert">
                      {formError === 'name'
                        ? t('plates.barNameInvalid')
                        : t('plates.barWeightInvalid', {
                            max: customBarWeightLimit(modalUnit),
                            unit: modalUnit,
                          })}
                    </Text>
                  )}
                  <View style={styles.pillRow}>
                    <AppTouchable
                      style={[styles.pill, styles.pillActive]}
                      onPress={() => void saveBar()}
                      accessibilityRole="button"
                      accessibilityLabel={t('plates.saveBar')}
                    >
                      <Text style={styles.pillTextActive}>{t('plates.saveBar')}</Text>
                    </AppTouchable>
                    <AppTouchable
                      style={styles.pill}
                      onPress={() => setAdding(false)}
                      accessibilityRole="button"
                      accessibilityLabel={t('plates.cancelBar')}
                    >
                      <Text style={styles.pillText}>{t('plates.cancelBar')}</Text>
                    </AppTouchable>
                  </View>
                </View>
              )}
            </View>

            {/* Results Display */}
            <View style={styles.resultBox}>
              <Text style={styles.resultSummary}>
                {t('plates.perSide')}{' '}
                <Text style={styles.highlightText}>
                  {calc.weightPerSide} {modalUnit}
                </Text>
              </Text>

              {calc.plates.length === 0 ? (
                <Text style={styles.emptyText}>
                  {numWeight <= barWeight ? t('plates.targetBelowBar') : t('plates.noPlates')}
                </Text>
              ) : (
                <View style={styles.platesList}>
                  <Text style={styles.platesSubhead}>{t('plates.platesPerSide')}</Text>
                  <View style={styles.plateChipsWrap}>
                    {calc.plates.map((p, idx) => (
                      <View
                        key={idx}
                        style={[styles.plateChip, { borderColor: getPlateColor(p.weight) }]}
                      >
                        <View
                          style={[
                            styles.plateColorDot,
                            { backgroundColor: getPlateColor(p.weight) },
                          ]}
                        />
                        <Text style={styles.plateText}>
                          {p.count} × {p.weight} {modalUnit}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {calc.remainder > 0 && (
                <Text style={styles.remainderText}>
                  {t('plates.remainderNote', {
                    remainder: calc.remainder.toFixed(2),
                    unit: modalUnit,
                  })}
                </Text>
              )}
            </View>
          </ScrollView>

          {/* Action Button */}
          {onApply && (
            <AppTouchable
              style={styles.applyButton}
              onPress={() => {
                onApply(displayToKg(numWeight, modalUnit));
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel={t('plates.applyA11y')}
            >
              <Check color={colors.black} size={20} />
              <Text style={styles.applyButtonText}>{t('plates.apply')}</Text>
            </AppTouchable>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    ...sheetChrome.scrim,
    justifyContent: 'flex-end',
  },
  container: {
    ...sheetChrome.sheet,
    padding: 20,
    maxHeight: '80%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    ...sheetChrome.title,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  unitToggleGroup: {
    flexDirection: 'row',
    backgroundColor: colors.border,
    borderRadius: 8,
    padding: 2,
    borderWidth: 1,
    borderColor: colors.control,
  },
  unitToggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
  },
  unitToggleBtnActive: {
    backgroundColor: colors.primary,
  },
  unitToggleText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  unitToggleTextActive: {
    color: colors.onPrimary,
  },
  label: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 54,
  },
  input: {
    flex: 1,
    height: 54,
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
  },
  unitText: {
    color: colors.textSecondary,
    fontSize: 16,
    fontWeight: '700',
  },
  barSelectorGroup: {
    marginBottom: 20,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  barForm: {
    marginTop: 12,
    gap: 8,
  },
  formInput: {
    minHeight: 44,
    backgroundColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    color: colors.text,
    fontSize: 16,
  },
  formError: {
    color: colors.warning,
    fontSize: 13,
  },
  pill: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: colors.border,
  },
  pillActive: {
    backgroundColor: colors.primary,
  },
  pillText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  pillTextActive: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
  resultBox: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  resultSummary: {
    fontSize: 16,
    color: colors.textSoft,
    marginBottom: 12,
  },
  highlightText: {
    color: colors.success,
    fontWeight: '700',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
    fontStyle: 'italic',
  },
  platesList: {
    marginTop: 4,
  },
  platesSubhead: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: 8,
  },
  plateChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  plateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 14,
    minHeight: 40,
    gap: 8,
  },
  plateColorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  plateText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  remainderText: {
    marginTop: 12,
    fontSize: 13,
    color: colors.warning,
  },
  applyButton: {
    backgroundColor: colors.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    paddingVertical: 15,
    borderRadius: 14,
    gap: 8,
    marginTop: 6,
  },
  applyButtonText: {
    color: colors.black,
    fontSize: 16,
    fontWeight: '700',
  },
});
