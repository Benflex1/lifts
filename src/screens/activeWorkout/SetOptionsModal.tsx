import React from 'react';
import { Modal, Text, View } from 'react-native';
import { AppTouchable } from '../../components/ui';
import { ArrowDown, ArrowUp, Calculator, Trash2, Trophy, X } from 'lucide-react-native';
import { ActiveExercise, SetType, WorkoutSet } from '../../types';
import { WeightUnit, kgToDisplay } from '../../utils/units';
import { RPE_CHIPS } from '../../workout/sets';
import { WorkoutPRSummary, formatPRDescription } from '../../workout/pr';
import { colors } from '../../theme';
import { styles } from '../activeWorkoutStyles';
import { computeDropSetSuggestions, findPreviousWorkingSet } from './activeWorkoutLogic';
import { useI18n } from '../../i18n';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';

export interface SetOptionsTarget {
  activeExerciseId: string;
  exerciseName: string;
  set: WorkoutSet;
}

export interface SetOptionsModalProps {
  target: SetOptionsTarget | null;
  exercises: ActiveExercise[];
  prSummary: WorkoutPRSummary | null;
  unit: WeightUnit;
  bottomInset: number;
  onClose: () => void;
  onSelectType: (type: SetType) => void;
  onSelectRpe: (rpe: number | null) => void;
  onMoveSet: (direction: -1 | 1) => void;
  onSetDropWeight: (weightKg: number) => void;
  onOpenPlateCalculator: () => void;
  onDeleteSet: () => void;
}

const SET_TYPE_CHIPS = [
  { type: 'normal', labelKey: 'logger.setType.normal' },
  { type: 'warmup', labelKey: 'logger.setType.warmup' },
  { type: 'drop', labelKey: 'logger.setType.drop' },
  { type: 'failure', labelKey: 'logger.setType.failure' },
] as const;

export const SetOptionsModal: React.FC<SetOptionsModalProps> = ({
  target,
  exercises,
  prSummary,
  unit,
  bottomInset,
  onClose,
  onSelectType,
  onSelectRpe,
  onMoveSet,
  onSetDropWeight,
  onOpenPlateCalculator,
  onDeleteSet,
}) => {
  const { t } = useI18n();
  const setPR = target ? prSummary?.setPRs.get(target.set.id) : undefined;

  const modalExercise = exercises.find(e => e.id === target?.activeExerciseId);
  const currentSetIndex = modalExercise?.sets.findIndex(s => s.id === target?.set.id) ?? -1;
  const totalSets = modalExercise?.sets.length ?? 0;
  const isFirstSet = currentSetIndex <= 0;
  const isLastSet = currentSetIndex >= totalSets - 1;

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(target !== null);
  return (
    <Modal
      visible={target !== null}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View ref={modalA11yRef} accessibilityViewIsModal style={styles.modalBackdrop}>
        <View style={[styles.setOptionsSheet, { paddingBottom: Math.max(20, bottomInset + 12) }]}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalHeaderTitle}>
                {t('logger.setOptions.title', { n: target?.set.setNumber ?? '' })}
              </Text>
              <Text style={styles.modalHeaderSubtitle}>{target?.exerciseName}</Text>
            </View>
            <AppTouchable
              onPress={onClose}
              style={styles.modalCloseBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={t('logger.setOptions.closeA11y')}
            >
              <X size={20} color={colors.textSecondary} />
            </AppTouchable>
          </View>

          {/* PR Achievement Banner */}
          {setPR && (
            <View style={styles.prOptionsBanner}>
              <View style={styles.prOptionsBannerHeader}>
                <Trophy size={16} color={colors.warning} />
                <Text style={styles.prOptionsBannerTitle}>
                  {setPR.primary?.rank === 1
                    ? t('logger.setOptions.prGold')
                    : setPR.primary?.rank === 2
                      ? t('logger.setOptions.prSilver')
                      : t('logger.setOptions.prBronze')}
                </Text>
              </View>
              {setPR.achievements.map((ach, idx) => (
                <Text key={idx} style={styles.prOptionsDetailText}>
                  • {formatPRDescription(ach, unit, t)}
                </Text>
              ))}
            </View>
          )}

          {/* Set Type Selector */}
          <View style={styles.optionsSection}>
            <Text style={styles.sectionLabel}>{t('logger.setOptions.setType')}</Text>
            <View style={styles.typeChipsRow}>
              {SET_TYPE_CHIPS.map(chip => {
                const isSelected = target?.set.type === chip.type;
                const label = t(chip.labelKey);
                return (
                  <AppTouchable
                    key={chip.type}
                    style={[styles.typeChip, isSelected && styles.typeChipActive]}
                    onPress={() => onSelectType(chip.type)}
                    accessibilityRole="button"
                    accessibilityLabel={t('logger.setOptions.setTypeA11y', { type: label })}
                    accessibilityState={{ selected: isSelected }}
                  >
                    <Text style={[styles.typeChipText, isSelected && styles.typeChipTextActive]}>
                      {label}
                    </Text>
                  </AppTouchable>
                );
              })}
            </View>

            {/* Quick Drop Set Load Reduction Helper */}
            {(() => {
              if (!target || target.set.type !== 'drop') return null;
              const dropExercise = exercises.find(e => e.id === target.activeExerciseId);
              const setIdx = dropExercise?.sets.findIndex(s => s.id === target.set.id) ?? -1;
              const prevWorkingSet = findPreviousWorkingSet(dropExercise?.sets ?? [], setIdx);
              if (!prevWorkingSet || !prevWorkingSet.weightKg || prevWorkingSet.weightKg <= 0)
                return null;

              const prevDisplay = kgToDisplay(prevWorkingSet.weightKg, unit);
              const dropReductions = computeDropSetSuggestions(prevWorkingSet, unit);

              return (
                <View style={styles.dropHelperBox}>
                  <Text style={styles.dropHelperTitle}>{t('logger.setOptions.dropTitle')}</Text>
                  <Text style={styles.dropHelperDesc}>
                    {t('logger.setOptions.dropBasedOn', {
                      n: prevWorkingSet.setNumber,
                      weight: `${prevDisplay} ${unit}`,
                    })}
                  </Text>
                  <View style={styles.dropChipsRow}>
                    {dropReductions.map(r => {
                      const isCurrent = Math.abs(target.set.weightKg - r.kg) < 0.05;
                      return (
                        <AppTouchable
                          key={r.pct}
                          style={[styles.dropChip, isCurrent && styles.dropChipActive]}
                          onPress={() => onSetDropWeight(r.kg)}
                          accessibilityRole="button"
                          accessibilityLabel={t('logger.setOptions.dropA11y', { pct: r.pct })}
                          accessibilityState={{ selected: isCurrent }}
                        >
                          <Text style={[styles.dropChipPct, isCurrent && styles.dropChipPctActive]}>
                            -{r.pct}%
                          </Text>
                          <Text
                            style={[
                              styles.dropChipWeight,
                              isCurrent && styles.dropChipWeightActive,
                            ]}
                          >
                            {kgToDisplay(r.kg, unit)} {unit}
                          </Text>
                        </AppTouchable>
                      );
                    })}
                  </View>
                </View>
              );
            })()}
          </View>

          {/* Fast 1-Tap RPE / Effort Grid */}
          <View style={styles.optionsSection}>
            <View style={styles.rpeSectionHeader}>
              <Text style={styles.sectionLabel}>{t('logger.setOptions.effort')}</Text>
              <Text style={styles.rpeSublabel}>{t('logger.setOptions.effortHint')}</Text>
            </View>

            <View style={styles.rpeChipsGrid}>
              {RPE_CHIPS.map(val => {
                const isSelected = val === null ? target?.set.rpe == null : target?.set.rpe === val;
                return (
                  <AppTouchable
                    key={val === null ? 'none' : val.toString()}
                    style={[styles.rpeChip, isSelected && styles.rpeChipActive]}
                    onPress={() => onSelectRpe(val)}
                    accessibilityRole="button"
                    accessibilityLabel={
                      val === null
                        ? t('logger.setOptions.rpeNoneA11y')
                        : t('logger.setOptions.rpeA11y', { value: val })
                    }
                    accessibilityState={{ selected: isSelected }}
                  >
                    <Text style={[styles.rpeChipText, isSelected && styles.rpeChipTextActive]}>
                      {val === null ? t('logger.setOptions.rpeNone') : val.toString()}
                    </Text>
                  </AppTouchable>
                );
              })}
            </View>

            {/* RPE Helper Legend */}
            <View style={styles.rpeLegend}>
              <Text style={styles.rpeLegendItem}>{t('logger.setOptions.legend10')}</Text>
              <Text style={styles.rpeLegendItem}>{t('logger.setOptions.legend9')}</Text>
              <Text style={styles.rpeLegendItem}>{t('logger.setOptions.legend8')}</Text>
              <Text style={styles.rpeLegendItem}>{t('logger.setOptions.legend7')}</Text>
            </View>
          </View>

          {/* Quick Action Shortcuts: Reorder */}
          <View style={styles.optionsSection}>
            <View style={styles.rpeSectionHeader}>
              <Text style={styles.sectionLabel}>{t('logger.setOptions.reorder')}</Text>
              <Text style={styles.rpeSublabel}>
                {currentSetIndex >= 0
                  ? t('logger.setOptions.position', { n: currentSetIndex + 1, total: totalSets })
                  : ''}
              </Text>
            </View>
            <View style={styles.setOptionsActions}>
              <AppTouchable
                style={[styles.shortcutBtn, isFirstSet && styles.btnDisabled]}
                disabled={isFirstSet}
                onPress={() => {
                  if (target && !isFirstSet) {
                    onMoveSet(-1);
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel={t('logger.setOptions.moveUpA11y')}
              >
                <ArrowUp size={16} color={isFirstSet ? colors.textFaint : colors.purpleLight} />
                <Text
                  style={[
                    styles.shortcutBtnText,
                    { color: isFirstSet ? colors.textFaint : colors.purpleLight },
                  ]}
                >
                  {currentSetIndex > 0
                    ? t('logger.setOptions.moveUpTo', { n: currentSetIndex })
                    : t('logger.setOptions.moveUp')}
                </Text>
              </AppTouchable>

              <AppTouchable
                style={[styles.shortcutBtn, isLastSet && styles.btnDisabled]}
                disabled={isLastSet}
                onPress={() => {
                  if (target && !isLastSet) {
                    onMoveSet(1);
                  }
                }}
                accessibilityRole="button"
                accessibilityLabel={t('logger.setOptions.moveDownA11y')}
              >
                <ArrowDown size={16} color={isLastSet ? colors.textFaint : colors.purpleLight} />
                <Text
                  style={[
                    styles.shortcutBtnText,
                    { color: isLastSet ? colors.textFaint : colors.purpleLight },
                  ]}
                >
                  {currentSetIndex >= 0 && currentSetIndex < totalSets - 1
                    ? t('logger.setOptions.moveDownTo', { n: currentSetIndex + 2 })
                    : t('logger.setOptions.moveDown')}
                </Text>
              </AppTouchable>
            </View>
          </View>

          {/* Quick Action Shortcuts: Tools */}
          <View style={styles.setOptionsActions}>
            <AppTouchable
              style={styles.shortcutBtn}
              onPress={() => {
                if (target) {
                  onOpenPlateCalculator();
                }
              }}
              accessibilityRole="button"
              accessibilityLabel={t('logger.exerciseMenu.plateA11y')}
            >
              <Calculator size={16} color={colors.primary} />
              <Text style={styles.shortcutBtnText}>{t('logger.exerciseMenu.plate')}</Text>
            </AppTouchable>

            <AppTouchable
              style={styles.shortcutDeleteBtn}
              onPress={() => {
                if (target) {
                  onDeleteSet();
                }
              }}
              accessibilityRole="button"
              accessibilityLabel={t('logger.setOptions.deleteA11y')}
            >
              <Trash2 size={16} color={colors.danger} />
              <Text style={styles.shortcutDeleteText}>{t('logger.setOptions.delete')}</Text>
            </AppTouchable>
          </View>

          <AppTouchable
            style={styles.doneModalBtn}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.done')}
          >
            <Text style={styles.doneModalBtnText}>{t('common.done')}</Text>
          </AppTouchable>
        </View>
      </View>
    </Modal>
  );
};
