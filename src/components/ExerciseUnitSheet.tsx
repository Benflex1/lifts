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
  /** The app unit, named on the "App default" choice. */
  appUnit: WeightUnit;
  onSelect: (unit: WeightUnit | null) => void;
  onClose: () => void;
}

/** Picks the weight unit for one exercise: the app default, kg or lb. Distance follows it. */
export const ExerciseUnitSheet: React.FC<Props> = ({
  visible,
  exerciseId,
  exerciseName,
  exerciseUnits,
  appUnit,
  onSelect,
  onClose,
}) => {
  const { t } = useI18n();
  const distanceNote = t('weightUnit.distanceNote');
  return (
    <ActionSheet
      visible={visible}
      title={t('weightUnit.title')}
      subtitle={exerciseName ? `${exerciseName} · ${distanceNote}` : distanceNote}
      actions={weightUnitChoices(exerciseUnits, exerciseId).map(choice => ({
        key: choice.value ?? 'default',
        label: choice.value ?? t('weightUnit.appDefault', { unit: appUnit }),
        icon: Scale,
        selected: choice.selected,
        onPress: () => onSelect(choice.value),
      }))}
      onClose={onClose}
    />
  );
};
