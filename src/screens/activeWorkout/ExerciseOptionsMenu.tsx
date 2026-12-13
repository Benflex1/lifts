import React from 'react';
import { Modal, Text, View } from 'react-native';
import { AppTouchable } from '../../components/ui';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calculator,
  FileText,
  Flame,
  Info,
  Layers,
  Pin,
  Repeat,
  Scale,
  SlidersHorizontal,
  Timer,
  Trash2,
  X,
} from 'lucide-react-native';
import { ActiveExercise } from '../../types';
import { WeightUnit } from '../../utils/units';
import { colors } from '../../theme';
import { styles } from '../activeWorkoutStyles';
import { isMoveDownDisabled, isMoveUpDisabled } from './activeWorkoutLogic';
import { useI18n } from '../../i18n';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';

export interface ExerciseOptionsMenuProps {
  exercise: ActiveExercise | null;
  exerciseIndex: number;
  exerciseCount: number;
  bottomInset: number;
  trackingTypesEnabled: boolean;
  trackingTypeLabel: string;
  /** The unit this exercise is logged in (its override, else the app unit). */
  weightUnit: WeightUnit;
  hasLoad: boolean;
  onClose: () => void;
  onViewDetails: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onReorderAll: () => void;
  onSwap: () => void;
  onSetRestTimer: () => void;
  onChangeTrackingType: () => void;
  onChangeWeightUnit: () => void;
  onOpenPlateCalculator: () => void;
  onQuickWarmup: () => void;
  onWarmupCalculator: () => void;
  onEditSuperset: () => void;
  onUngroupSuperset: () => void;
  onEditNote: () => void;
  onEditPinnedNote: () => void;
  onRemoveExercise: () => void;
}

export const ExerciseOptionsMenu: React.FC<ExerciseOptionsMenuProps> = ({
  exercise,
  exerciseIndex,
  exerciseCount,
  bottomInset,
  trackingTypesEnabled,
  trackingTypeLabel,
  weightUnit,
  hasLoad,
  onClose,
  onViewDetails,
  onMoveUp,
  onMoveDown,
  onReorderAll,
  onSwap,
  onSetRestTimer,
  onChangeTrackingType,
  onChangeWeightUnit,
  onOpenPlateCalculator,
  onQuickWarmup,
  onWarmupCalculator,
  onEditSuperset,
  onUngroupSuperset,
  onEditNote,
  onEditPinnedNote,
  onRemoveExercise,
}) => {
  const { t } = useI18n();
  const moveUpDisabled = isMoveUpDisabled(exerciseIndex);
  const moveDownDisabled = isMoveDownDisabled(exerciseIndex, exerciseCount);

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(exercise !== null);
  return (
    <Modal
      visible={exercise !== null}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <AppTouchable
        style={styles.modalBackdrop}
        activeOpacity={1}
        onPress={onClose}
        accessible={false}
      >
        <View
          ref={modalA11yRef}
          accessibilityViewIsModal
          style={[styles.sheetContainer, { paddingBottom: Math.max(20, bottomInset + 12) }]}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.modalHeaderTitle} numberOfLines={1}>
              {exercise?.exercise?.name}
            </Text>
            <AppTouchable
              onPress={onClose}
              style={styles.modalCloseBtn}
              accessibilityRole="button"
              accessibilityLabel={t('logger.exerciseMenu.closeA11y')}
            >
              <X size={20} color={colors.textSecondary} />
            </AppTouchable>
          </View>

          <AppTouchable
            style={styles.menuItem}
            onPress={onViewDetails}
            accessibilityRole="button"
            accessibilityLabel={t('logger.exerciseMenu.viewDetailsA11y')}
          >
            <Info size={18} color={colors.textSecondary} />
            <Text style={styles.menuItemText}>{t('logger.exerciseMenu.viewDetails')}</Text>
          </AppTouchable>

          <AppTouchable
            style={[styles.menuItem, moveUpDisabled && styles.menuItemDisabled]}
            disabled={moveUpDisabled}
            onPress={onMoveUp}
            accessibilityRole="button"
            accessibilityLabel={t('logger.exerciseMenu.moveUpA11y')}
            accessibilityState={{ disabled: moveUpDisabled }}
          >
            <ArrowUp size={18} color={moveUpDisabled ? colors.textFaint : colors.textSecondary} />
            <Text style={styles.menuItemText}>{t('logger.exerciseMenu.moveUp')}</Text>
          </AppTouchable>

          <AppTouchable
            style={[styles.menuItem, moveDownDisabled && styles.menuItemDisabled]}
            disabled={moveDownDisabled}
            onPress={onMoveDown}
            accessibilityRole="button"
            accessibilityLabel={t('logger.exerciseMenu.moveDownA11y')}
            accessibilityState={{ disabled: moveDownDisabled }}
          >
            <ArrowDown
              size={18}
              color={moveDownDisabled ? colors.textFaint : colors.textSecondary}
            />
            <Text style={styles.menuItemText}>{t('logger.exerciseMenu.moveDown')}</Text>
          </AppTouchable>

          <AppTouchable
            style={styles.menuItem}
            onPress={onReorderAll}
            accessibilityRole="button"
            accessibilityLabel={t('logger.exerciseMenu.reorderA11y')}
          >
            <ArrowUpDown size={18} color={colors.textSecondary} />
            <Text style={styles.menuItemText}>{t('logger.exerciseMenu.reorder')}</Text>
          </AppTouchable>

          <AppTouchable
            style={styles.menuItem}
            onPress={onSwap}
            accessibilityRole="button"
            accessibilityLabel={t('logger.exerciseMenu.swapA11y')}
          >
            <Repeat size={18} color={colors.textSecondary} />
            <Text style={styles.menuItemText}>{t('logger.exerciseMenu.swap')}</Text>
          </AppTouchable>

          <AppTouchable
            style={styles.menuItem}
            onPress={onSetRestTimer}
            accessibilityRole="button"
            accessibilityLabel={t('logger.exerciseMenu.restA11y')}
          >
            <Timer size={18} color={colors.textSecondary} />
            <Text style={styles.menuItemText}>{t('logger.exerciseMenu.rest')}</Text>
          </AppTouchable>

          {trackingTypesEnabled && (
            <AppTouchable
              style={styles.menuItem}
              onPress={onChangeTrackingType}
              accessibilityRole="button"
              accessibilityLabel={t('logger.exerciseMenu.trackAsA11y')}
            >
              <SlidersHorizontal size={18} color={colors.textSecondary} />
              <Text style={styles.menuItemText} numberOfLines={1}>
                {t('logger.exerciseMenu.trackAs', { type: trackingTypeLabel })}
              </Text>
            </AppTouchable>
          )}

          {hasLoad && (
            <>
              <AppTouchable
                style={styles.menuItem}
                onPress={onChangeWeightUnit}
                accessibilityRole="button"
                accessibilityLabel={t('weightUnit.menuA11y', { unit: weightUnit })}
              >
                <Scale size={18} color={colors.textSecondary} />
                <Text style={styles.menuItemText} numberOfLines={1}>
                  {t('weightUnit.menu', { unit: weightUnit })}
                </Text>
              </AppTouchable>

              <AppTouchable
                style={styles.menuItem}
                onPress={onOpenPlateCalculator}
                accessibilityRole="button"
                accessibilityLabel={t('logger.exerciseMenu.plateA11y')}
              >
                <Calculator size={18} color={colors.textSecondary} />
                <Text style={styles.menuItemText}>{t('logger.exerciseMenu.plate')}</Text>
              </AppTouchable>

              <AppTouchable
                style={styles.menuItem}
                onPress={onQuickWarmup}
                accessibilityRole="button"
                accessibilityLabel={t('logger.exerciseMenu.addWarmupA11y')}
              >
                <Flame size={18} color={colors.warning} />
                <Text style={styles.menuItemText}>{t('logger.exerciseMenu.addWarmup')}</Text>
              </AppTouchable>

              <AppTouchable
                style={styles.menuItem}
                onPress={onWarmupCalculator}
                accessibilityRole="button"
                accessibilityLabel={t('logger.exerciseMenu.warmupCalcA11y')}
              >
                <Calculator size={18} color={colors.warning} />
                <Text style={styles.menuItemText}>{t('logger.exerciseMenu.warmupCalc')}</Text>
              </AppTouchable>
            </>
          )}

          <AppTouchable
            style={styles.menuItem}
            onPress={onEditSuperset}
            accessibilityRole="button"
            accessibilityLabel={
              exercise?.supersetId
                ? t('logger.exerciseMenu.editSupersetA11y')
                : t('logger.exerciseMenu.createSupersetA11y')
            }
          >
            <Layers size={18} color={colors.textSecondary} />
            <Text style={styles.menuItemText}>
              {exercise?.supersetId
                ? t('logger.exerciseMenu.editSuperset')
                : t('logger.exerciseMenu.createSuperset')}
            </Text>
          </AppTouchable>

          {exercise?.supersetId && (
            <AppTouchable
              style={styles.menuItem}
              onPress={onUngroupSuperset}
              accessibilityRole="button"
              accessibilityLabel={t('logger.exerciseMenu.ungroupA11y')}
            >
              <Layers size={18} color={colors.danger} />
              <Text style={[styles.menuItemText, { color: colors.danger }]}>
                {t('logger.exerciseMenu.ungroup')}
              </Text>
            </AppTouchable>
          )}

          <AppTouchable
            style={styles.menuItem}
            onPress={onEditNote}
            accessibilityRole="button"
            accessibilityLabel={t('logger.exerciseMenu.noteA11y')}
          >
            <FileText size={18} color={colors.textSecondary} />
            <Text style={styles.menuItemText}>{t('logger.exerciseMenu.note')}</Text>
          </AppTouchable>

          <AppTouchable
            style={styles.menuItem}
            onPress={onEditPinnedNote}
            accessibilityRole="button"
            accessibilityLabel={t('pinned.menuA11y')}
          >
            <Pin size={18} color={colors.textSecondary} />
            <Text style={styles.menuItemText}>{t('pinned.menu')}</Text>
          </AppTouchable>

          <AppTouchable
            style={[styles.menuItem, styles.menuItemDestructive]}
            onPress={onRemoveExercise}
            accessibilityRole="button"
            accessibilityLabel={t('logger.exerciseMenu.removeA11y')}
          >
            <Trash2 size={18} color={colors.danger} />
            <Text style={styles.menuItemTextDestructive}>{t('logger.exerciseMenu.remove')}</Text>
          </AppTouchable>
        </View>
      </AppTouchable>
    </Modal>
  );
};
