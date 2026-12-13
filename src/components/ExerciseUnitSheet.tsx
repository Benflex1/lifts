import React from 'react';
import { Scale } from 'lucide-react-native';
import { ActionSheet } from './ui';
import { useI18n } from '../i18n';
import { ExerciseUnits, weightUnitChoices } from '../workout/exercise-prefs';
import type { WeightUnit } from '../utils/units';

interface Props {
  visible: boolean;
  exerciseId: string;
  exerciseName?: string;
  exerciseUnits: ExerciseUnits;
  onSelect: (unit: WeightUnit | null) => void;
  onClose: () => void;
}

/** Picks the weight unit for one exercise: the app default, kg or lb. */
export const ExerciseUnitSheet: React.FC<Props> = ({
  visible,
  exerciseId,
  exerciseName,
  exerciseUnits,
  onSelect,
  onClose,
}) => {
  const { t } = useI18n();
  return (
    <ActionSheet
      visible={visible}
      title={t('weightUnit.title')}
      subtitle={exerciseName}
      actions={weightUnitChoices(exerciseUnits, exerciseId).map(choice => ({
        key: choice.value ?? 'default',
        label: choice.value ?? t('weightUnit.appDefault'),
        icon: Scale,
        selected: choice.selected,
        onPress: () => onSelect(choice.value),
      }))}
      onClose={onClose}
    />
  );
};
