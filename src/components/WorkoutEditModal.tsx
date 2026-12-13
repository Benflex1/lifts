import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppTouchable } from './ui';
import {
  Check,
  X,
  Plus,
  Trash2,
  Clock,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react-native';
import { ActiveExercise, Exercise, Gym, SetType, Workout, WorkoutSet } from '../types';
import { WeightUnit, kgToDisplay } from '../utils/units';
import { ExerciseUnits, unitForExercise } from '../workout/exercise-prefs';
import {
  applyWorkoutEdits,
  draftWeightToKg,
  moveStartTimeToDate,
  shiftDateInput,
  toLocalDateInput,
} from '../workout/workout-edit';
import { ExercisePickerModal } from './ExercisePickerModal';
import {
  secondsToHoursMinutes,
  parseDurationInput,
  estimateWorkoutDuration,
} from '../workout/duration';
import { sanitizeWeightInput, sanitizeRepsInput } from '../workout/sets';
import { colors } from '../theme';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { useSettings } from '../context/SettingsContext';
import {
  displayToMeters,
  distanceUnitFor,
  formatSetDuration,
  getTrackingType,
  metersToDisplay,
  parseSetDuration,
  resolveTrackingTypeForExercise,
  sanitizeDurationInput,
  usesDistance,
  usesDuration,
  usesReps,
  usesWeight,
  withTrackingType,
} from '../workout/tracking';
import { sheetChrome } from './sheetChrome';
import { useI18n } from '../i18n';
import { failureText } from '../utils/invariant';

interface Props {
  visible: boolean;
  workout: Workout | null;
  gyms: Gym[];
  gymTrackingEnabled: boolean;
  /** The app unit; exercises with an override in `exerciseUnits` are edited in that. */
  unit: WeightUnit;
  exerciseUnits: ExerciseUnits;
  onClose: () => void;
  onSave: (workout: Workout) => Promise<void>;
}

interface SetDraftValues {
  weight: string;
  reps: string;
  duration?: string;
  distance?: string;
}

function trackedDrafts(
  set: WorkoutSet,
  unit: WeightUnit,
): Pick<SetDraftValues, 'duration' | 'distance'> {
  return {
    ...(set.durationSeconds !== undefined
      ? { duration: formatSetDuration(set.durationSeconds) }
      : {}),
    ...(set.distanceM !== undefined
      ? { distance: String(metersToDisplay(set.distanceM, distanceUnitFor(unit))) }
      : {}),
  };
}

const draftKey = (activeExerciseId: string, setId: string) => `${activeExerciseId}:${setId}`;

const SET_TYPES: SetType[] = ['normal', 'warmup', 'drop', 'failure'];

export const WorkoutEditModal: React.FC<Props> = ({
  visible,
  workout,
  gyms,
  gymTrackingEnabled,
  unit,
  exerciseUnits,
  onClose,
  onSave,
}) => {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedGymId, setSelectedGymId] = useState('');
  const [hours, setHours] = useState('');
  const [minutes, setMinutes] = useState('');
  const [exercises, setExercises] = useState<ActiveExercise[]>([]);
  const [draftValues, setDraftValues] = useState<Record<string, SetDraftValues>>({});
  const { trackingTypesEnabled, trackingTypeOverrides } = useSettings();
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [dateText, setDateText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !workout) return;

    setName(workout.name);
    setNotes(workout.notes || '');
    setSelectedGymId(workout.gymId);
    setDateText(toLocalDateInput(workout.startTime));

    const { hours: h, minutes: m } = secondsToHoursMinutes(workout.durationSeconds);
    setHours(h > 0 ? String(h) : '');
    setMinutes(String(m));

    const clonedExercises: ActiveExercise[] = (workout.exercises || []).map((ex, exIdx) => ({
      ...ex,
      id: ex.id || `we-legacy-${exIdx}-${Date.now()}`,
      sets: (ex.sets || []).map(s => ({ ...s })),
    }));
    setExercises(clonedExercises);

    const nextDrafts: Record<string, SetDraftValues> = {};
    for (const ex of clonedExercises) {
      const exerciseUnit = unitForExercise(ex.exerciseId, exerciseUnits, unit);
      for (const set of ex.sets) {
        nextDrafts[draftKey(ex.id, set.id)] = {
          weight: String(kgToDisplay(set.weightKg, exerciseUnit)),
          reps: String(set.reps),
          ...trackedDrafts(set, exerciseUnit),
        };
      }
    }
    setDraftValues(nextDrafts);
    setError(null);
  }, [visible, workout, unit, exerciseUnits]);

  const unitOfExercise = (ex: ActiveExercise) =>
    unitForExercise(ex.exerciseId, exerciseUnits, unit);

  const updateDraft = (
    activeExerciseId: string,
    setId: string,
    field: keyof SetDraftValues,
    val: string,
  ) => {
    const key = draftKey(activeExerciseId, setId);
    const sanitized =
      field === 'reps'
        ? sanitizeRepsInput(val)
        : field === 'duration'
          ? sanitizeDurationInput(val)
          : sanitizeWeightInput(val);
    setDraftValues(prev => ({
      ...prev,
      [key]: {
        ...(prev[key] || { weight: '', reps: '' }),
        [field]: sanitized,
      },
    }));
  };

  const handleAddExercise = (newExercise: Exercise) => {
    setShowExercisePicker(false);
    const newActiveId = `we-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newSetId = `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-1`;

    const trackingType = resolveTrackingTypeForExercise(
      newExercise,
      trackingTypesEnabled,
      trackingTypeOverrides,
    );
    const newSet: WorkoutSet = {
      id: newSetId,
      setNumber: 1,
      type: 'normal',
      weightKg: 0,
      reps: usesReps(trackingType) ? 10 : 0,
      isCompleted: true,
    };

    const newActiveExercise: ActiveExercise = withTrackingType<ActiveExercise>(
      {
        id: newActiveId,
        exerciseId: newExercise.id,
        exercise: newExercise,
        sets: [newSet],
        restTimerSeconds: 90,
      },
      trackingType,
    );

    setExercises(prev => [...prev, newActiveExercise]);
    setDraftValues(prev => ({
      ...prev,
      [draftKey(newActiveId, newSetId)]: {
        weight: '0',
        reps: String(newSet.reps),
      },
    }));
  };

  const handleRemoveExercise = (activeExerciseId: string) => {
    setExercises(prev => prev.filter(ex => ex.id !== activeExerciseId));
  };

  const handleAddSet = (activeExerciseId: string) => {
    setExercises(prev =>
      prev.map(ex => {
        if (ex.id !== activeExerciseId) return ex;
        const lastSet = ex.sets[ex.sets.length - 1];
        const lastDraft = lastSet ? draftValues[draftKey(activeExerciseId, lastSet.id)] : null;
        const newSetId = `set-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${ex.sets.length + 1}`;
        const newSet: WorkoutSet = {
          id: newSetId,
          setNumber: ex.sets.length + 1,
          type: lastSet?.type || 'normal',
          weightKg: lastSet?.weightKg || 0,
          reps: lastSet ? lastSet.reps : 10,
          ...(lastSet?.durationSeconds !== undefined
            ? { durationSeconds: lastSet.durationSeconds }
            : {}),
          ...(lastSet?.distanceM !== undefined ? { distanceM: lastSet.distanceM } : {}),
          isCompleted: true,
        };

        setDraftValues(dPrev => ({
          ...dPrev,
          [draftKey(activeExerciseId, newSetId)]: {
            weight: lastDraft?.weight || String(kgToDisplay(newSet.weightKg, unitOfExercise(ex))),
            reps: lastDraft?.reps || String(newSet.reps),
            ...(lastDraft?.duration !== undefined ? { duration: lastDraft.duration } : {}),
            ...(lastDraft?.distance !== undefined ? { distance: lastDraft.distance } : {}),
          },
        }));

        return {
          ...ex,
          sets: [...ex.sets, newSet],
        };
      }),
    );
  };

  const handleRemoveSet = (activeExerciseId: string, setId: string) => {
    setExercises(prev =>
      prev.map(ex => {
        if (ex.id !== activeExerciseId) return ex;
        const filtered = ex.sets.filter(s => s.id !== setId);
        return {
          ...ex,
          sets: filtered.map((s, idx) => ({ ...s, setNumber: idx + 1 })),
        };
      }),
    );
  };

  const handleToggleSetComplete = (activeExerciseId: string, setId: string) => {
    setExercises(prev =>
      prev.map(ex => {
        if (ex.id !== activeExerciseId) return ex;
        return {
          ...ex,
          sets: ex.sets.map(s => (s.id === setId ? { ...s, isCompleted: !s.isCompleted } : s)),
        };
      }),
    );
  };

  const handleCycleSetType = (activeExerciseId: string, setId: string) => {
    setExercises(prev =>
      prev.map(ex => {
        if (ex.id !== activeExerciseId) return ex;
        return {
          ...ex,
          sets: ex.sets.map(s => {
            if (s.id !== setId) return s;
            const curIdx = SET_TYPES.indexOf(s.type);
            const nextType = SET_TYPES[(curIdx + 1) % SET_TYPES.length];
            return { ...s, type: nextType };
          }),
        };
      }),
    );
  };

  const handleAutoEstimateDuration = () => {
    const estimated = estimateWorkoutDuration({ exercises });
    const { hours: eh, minutes: em } = secondsToHoursMinutes(estimated);
    setHours(eh > 0 ? String(eh) : '');
    setMinutes(String(em));
  };

  const handleSave = async () => {
    if (!workout) return;

    if (gymTrackingEnabled && !gyms.some(gym => gym.id === selectedGymId)) {
      setError(t('history.edit.invalidGym'));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      // Reconstitute exercises with latest draft values
      const finalizedExercises: ActiveExercise[] = exercises.map(ex => {
        const exerciseUnit = unitOfExercise(ex);
        return {
          ...ex,
          sets: ex.sets.map(s => {
            const draft = draftValues[draftKey(ex.id, s.id)];
            const rawWeight = draft?.weight?.trim();
            const rawReps = draft?.reps?.trim();

            let repsNum: number;

            if (s.isCompleted) {
              repsNum = rawReps !== undefined && rawReps !== '' ? Number(rawReps) : NaN;
            } else {
              // Incomplete sets must never become NaN; default empty or invalid fields to clean numbers
              if (rawReps !== undefined && rawReps !== '') {
                const parsed = Number(rawReps);
                repsNum =
                  Number.isFinite(parsed) && Number.isInteger(parsed) && parsed >= 0
                    ? parsed
                    : Number.isFinite(s.reps)
                      ? s.reps
                      : 0;
              } else {
                repsNum = Number.isFinite(s.reps) ? s.reps : 0;
              }
            }

            const trackingType = getTrackingType(ex);
            if (!usesReps(trackingType) && (rawReps === undefined || rawReps === '')) repsNum = 0;
            const weightKg =
              !usesWeight(trackingType) && (rawWeight === undefined || rawWeight === '')
                ? 0
                : draftWeightToKg(s, rawWeight, exerciseUnit);
            const durationSeconds =
              draft?.duration !== undefined ? parseSetDuration(draft.duration) : s.durationSeconds;
            const parsedDistance =
              draft?.distance !== undefined && draft.distance.trim() !== ''
                ? Number(draft.distance)
                : undefined;
            const distanceM =
              draft?.distance === undefined
                ? s.distanceM
                : parsedDistance !== undefined && Number.isFinite(parsedDistance)
                  ? displayToMeters(parsedDistance, distanceUnitFor(exerciseUnit))
                  : undefined;
            const { durationSeconds: _duration, distanceM: _distance, ...rest } = s;

            return {
              ...rest,
              weightKg,
              reps: repsNum,
              ...(durationSeconds !== undefined ? { durationSeconds } : {}),
              ...(distanceM !== undefined ? { distanceM } : {}),
              isWeightEdited: true,
            };
          }),
        };
      });

      const totalDurationSeconds = parseDurationInput(hours, minutes);

      const updated = applyWorkoutEdits(
        workout,
        {
          name,
          notes,
          gymId: gymTrackingEnabled ? selectedGymId : workout.gymId,
          durationSeconds: totalDurationSeconds,
          startTime:
            dateText === toLocalDateInput(workout.startTime)
              ? workout.startTime
              : moveStartTimeToDate(workout.startTime, dateText, new Date(), t),
          exercises: finalizedExercises,
        },
        t,
      );

      await onSave(updated);
      onClose();
    } catch (saveError) {
      setError(failureText(saveError, t('history.edit.saveUnavailable')));
    } finally {
      setSaving(false);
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
            <Text style={styles.title}>{t('history.editWorkout')}</Text>
            <AppTouchable
              onPress={onClose}
              disabled={saving}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel={t('history.edit.close')}
            >
              <X size={24} color={colors.textSecondary} />
            </AppTouchable>
          </View>

          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {/* Workout Name */}
            <Text style={styles.label}>{t('history.edit.name')}</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder={t('history.edit.name')}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              editable={!saving}
            />

            {/* Date */}
            <Text style={styles.label}>{t('history.edit.date')}</Text>
            <View style={styles.durationCard}>
              <View style={styles.durationRow}>
                <AppTouchable
                  onPress={() => setDateText(prev => shiftDateInput(prev, -1) ?? prev)}
                  disabled={saving}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={t('history.edit.previousDay')}
                >
                  <ChevronLeft size={20} color={colors.primary} />
                </AppTouchable>
                <TextInput
                  style={[styles.durationInput, styles.dateInput]}
                  value={dateText}
                  onChangeText={setDateText}
                  placeholder={t('history.edit.datePlaceholder')}
                  placeholderTextColor={colors.textMuted}
                  maxLength={10}
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  editable={!saving}
                  accessibilityLabel={t('history.edit.dateA11y')}
                />
                <AppTouchable
                  onPress={() => setDateText(prev => shiftDateInput(prev, 1) ?? prev)}
                  disabled={saving}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={t('history.edit.nextDay')}
                >
                  <ChevronRight size={20} color={colors.primary} />
                </AppTouchable>
              </View>
            </View>

            {/* Duration Section */}
            <Text style={styles.label}>{t('logger.duration')}</Text>
            <View style={styles.durationCard}>
              <View style={styles.durationRow}>
                <Clock size={18} color={colors.primary} />
                <View style={styles.durationInputGroup}>
                  <TextInput
                    style={styles.durationInput}
                    value={hours}
                    onChangeText={setHours}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={3}
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    editable={!saving}
                  />
                  <Text style={styles.durationUnitLabel}>{t('common.duration.hoursUnit')}</Text>
                </View>
                <Text style={styles.durationColon}>:</Text>
                <View style={styles.durationInputGroup}>
                  <TextInput
                    style={styles.durationInput}
                    value={minutes}
                    onChangeText={setMinutes}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={2}
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    editable={!saving}
                  />
                  <Text style={styles.durationUnitLabel}>{t('common.duration.minutesUnit')}</Text>
                </View>

                <AppTouchable
                  style={styles.autoEstimateBtn}
                  onPress={handleAutoEstimateDuration}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityLabel={t('history.edit.autoEstimateA11y')}
                >
                  <Sparkles size={14} color={colors.warning} />
                  <Text style={styles.autoEstimateBtnText}>{t('history.edit.auto')}</Text>
                </AppTouchable>
              </View>
            </View>

            {/* Notes */}
            <Text style={styles.label}>{t('history.edit.notes')}</Text>
            <TextInput
              style={[styles.input, styles.notesInput]}
              value={notes}
              onChangeText={setNotes}
              placeholder={t('history.edit.notesPlaceholder')}
              placeholderTextColor={colors.textMuted}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              editable={!saving}
            />

            {/* Gym Selector */}
            {gymTrackingEnabled && (
              <>
                <Text style={styles.label}>{t('history.edit.gym')}</Text>
                <View style={styles.gymOptions}>
                  {gyms.map(gym => (
                    <AppTouchable
                      key={gym.id}
                      style={[
                        styles.gymOption,
                        selectedGymId === gym.id && styles.gymOptionSelected,
                      ]}
                      onPress={() => setSelectedGymId(gym.id)}
                      disabled={saving}
                      accessibilityRole="button"
                      accessibilityLabel={t('history.edit.assignGymA11y', { gym: gym.name })}
                      accessibilityState={{ selected: selectedGymId === gym.id }}
                    >
                      <View style={[styles.gymSwatch, { backgroundColor: gym.color }]} />
                      <Text
                        style={[
                          styles.gymOptionText,
                          selectedGymId === gym.id && styles.gymOptionTextSelected,
                        ]}
                      >
                        {gym.name}
                      </Text>
                    </AppTouchable>
                  ))}
                </View>
              </>
            )}

            {/* Exercises Section */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>{t('history.edit.exercisesAndSets')}</Text>
              <AppTouchable
                style={styles.addExerciseHeaderBtn}
                onPress={() => setShowExercisePicker(true)}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel={t('history.edit.addExerciseHeaderA11y')}
              >
                <Plus size={14} color={colors.primary} />
                <Text style={styles.addExerciseHeaderBtnText}>{t('history.edit.addExercise')}</Text>
              </AppTouchable>
            </View>

            {exercises.length === 0 ? (
              <View style={styles.emptyExercisesBlock}>
                <Text style={styles.emptyExercisesText}>{t('history.edit.noExercises')}</Text>
                <AppTouchable
                  style={styles.addExercisePrimaryBtn}
                  onPress={() => setShowExercisePicker(true)}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityLabel={t('history.edit.addExerciseA11y')}
                >
                  <Plus size={16} color={colors.black} />
                  <Text style={styles.addExercisePrimaryBtnText}>
                    {t('history.edit.addExercise')}
                  </Text>
                </AppTouchable>
              </View>
            ) : (
              exercises.map(exercise => (
                <View key={exercise.id} style={styles.exerciseBlock}>
                  <View style={styles.exerciseBlockHeader}>
                    <View style={styles.exerciseNameWrap}>
                      <Text style={styles.exerciseName}>{exercise.exercise.name}</Text>
                      <Text style={styles.exerciseCategory}>
                        {exercise.exercise.equipment} · {exercise.exercise.category}
                      </Text>
                    </View>
                    <AppTouchable
                      onPress={() => handleRemoveExercise(exercise.id)}
                      disabled={saving}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityRole="button"
                      accessibilityLabel={t('history.edit.removeExerciseA11y', {
                        exercise: exercise.exercise.name,
                      })}
                    >
                      <Trash2 size={16} color={colors.danger} />
                    </AppTouchable>
                  </View>

                  {/* Sets header */}
                  <View style={styles.setsTableHeader}>
                    <Text style={[styles.setsTableCol, { width: 34 }]}>
                      {t('history.edit.colSet')}
                    </Text>
                    <Text style={[styles.setsTableCol, { width: 50 }]}>
                      {t('history.edit.colType')}
                    </Text>
                    {usesWeight(getTrackingType(exercise)) && (
                      <Text style={[styles.setsTableCol, { flex: 1, textAlign: 'center' }]}>
                        {getTrackingType(exercise) === 'weighted_bodyweight'
                          ? t('history.edit.colAdded', { unit: unitOfExercise(exercise) })
                          : getTrackingType(exercise) === 'assisted_bodyweight'
                            ? t('history.edit.colAssist', { unit: unitOfExercise(exercise) })
                            : t('history.edit.colWeight', { unit: unitOfExercise(exercise) })}
                      </Text>
                    )}
                    {usesReps(getTrackingType(exercise)) && (
                      <Text style={[styles.setsTableCol, { width: 64, textAlign: 'center' }]}>
                        {t('history.edit.colReps')}
                      </Text>
                    )}
                    {usesDistance(getTrackingType(exercise)) && (
                      <Text style={[styles.setsTableCol, { flex: 1, textAlign: 'center' }]}>
                        {t('history.edit.colDistance', {
                          unit: distanceUnitFor(unitOfExercise(exercise)),
                        })}
                      </Text>
                    )}
                    {usesDuration(getTrackingType(exercise)) && (
                      <Text style={[styles.setsTableCol, { flex: 1, textAlign: 'center' }]}>
                        {t('history.edit.colTime')}
                      </Text>
                    )}
                    <View style={{ width: 30 }} />
                    <Text style={[styles.setsTableCol, { width: 24 }]} />
                  </View>

                  {/* Set rows */}
                  {exercise.sets.map(set => {
                    const key = draftKey(exercise.id, set.id);
                    const draft = draftValues[key] || { weight: '', reps: '' };
                    return (
                      <View key={set.id} style={styles.setRow}>
                        <Text style={styles.setNumber}>#{set.setNumber}</Text>

                        {/* Set Type Pill */}
                        <AppTouchable
                          style={[
                            styles.setTypePill,
                            set.type === 'warmup' && styles.setTypeWarmup,
                            set.type === 'drop' && styles.setTypeDrop,
                            set.type === 'failure' && styles.setTypeFailure,
                          ]}
                          onPress={() => handleCycleSetType(exercise.id, set.id)}
                          disabled={saving}
                          accessibilityRole="button"
                          accessibilityLabel={t('history.edit.setTypeA11y', {
                            type: t(`history.setType.${set.type}`),
                          })}
                        >
                          <Text style={styles.setTypePillText}>
                            {t(`history.setTypeShort.${set.type}`)}
                          </Text>
                        </AppTouchable>

                        {/* Weight input */}
                        {usesWeight(getTrackingType(exercise)) && (
                          <TextInput
                            style={styles.setInput}
                            value={draft.weight}
                            onChangeText={value =>
                              updateDraft(exercise.id, set.id, 'weight', value)
                            }
                            keyboardType="decimal-pad"
                            autoCapitalize="none"
                            autoCorrect={false}
                            spellCheck={false}
                            editable={!saving}
                          />
                        )}

                        {usesWeight(getTrackingType(exercise)) && (
                          <Text style={styles.timesText}>×</Text>
                        )}

                        {/* Reps input */}
                        {usesReps(getTrackingType(exercise)) && (
                          <TextInput
                            style={styles.repsInput}
                            value={draft.reps}
                            onChangeText={value => updateDraft(exercise.id, set.id, 'reps', value)}
                            keyboardType="number-pad"
                            autoCapitalize="none"
                            autoCorrect={false}
                            spellCheck={false}
                            editable={!saving}
                          />
                        )}

                        {usesDistance(getTrackingType(exercise)) && (
                          <TextInput
                            style={styles.setInput}
                            value={draft.distance ?? ''}
                            onChangeText={value =>
                              updateDraft(exercise.id, set.id, 'distance', value)
                            }
                            keyboardType="decimal-pad"
                            placeholder="-"
                            placeholderTextColor={colors.textMuted}
                            accessibilityLabel={t('history.edit.setDistanceA11y', {
                              n: set.setNumber,
                            })}
                            editable={!saving}
                          />
                        )}

                        {usesDuration(getTrackingType(exercise)) && (
                          <TextInput
                            style={styles.setInput}
                            value={draft.duration ?? ''}
                            onChangeText={value =>
                              updateDraft(exercise.id, set.id, 'duration', value)
                            }
                            keyboardType="numbers-and-punctuation"
                            placeholder="0:00"
                            placeholderTextColor={colors.textMuted}
                            accessibilityLabel={t('history.edit.setTimeA11y', { n: set.setNumber })}
                            editable={!saving}
                          />
                        )}

                        {/* Completed Toggle */}
                        <AppTouchable
                          style={[
                            styles.completeToggle,
                            set.isCompleted && styles.completeToggleActive,
                          ]}
                          onPress={() => handleToggleSetComplete(exercise.id, set.id)}
                          disabled={saving}
                          accessibilityRole="button"
                          accessibilityLabel={t('history.edit.toggleCompletedA11y')}
                        >
                          <Check
                            size={14}
                            color={set.isCompleted ? colors.black : colors.textMuted}
                          />
                        </AppTouchable>

                        {/* Delete Set */}
                        <AppTouchable
                          onPress={() => handleRemoveSet(exercise.id, set.id)}
                          disabled={saving}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityRole="button"
                          accessibilityLabel={t('history.edit.deleteSetA11y', { n: set.setNumber })}
                        >
                          <X size={16} color={colors.textMuted} />
                        </AppTouchable>
                      </View>
                    );
                  })}

                  {/* Add Set Button */}
                  <AppTouchable
                    style={styles.addSetButton}
                    onPress={() => handleAddSet(exercise.id)}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel={t('history.edit.addSetA11y', {
                      exercise: exercise.exercise.name,
                    })}
                  >
                    <Plus size={14} color={colors.primary} />
                    <Text style={styles.addSetButtonText}>{t('history.edit.addSet')}</Text>
                  </AppTouchable>
                </View>
              ))
            )}

            {error && <Text style={styles.errorText}>{error}</Text>}
          </ScrollView>

          {/* Footer */}
          <View style={styles.footer}>
            <AppTouchable
              style={styles.cancelButton}
              onPress={onClose}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={t('history.edit.cancelA11y')}
            >
              <Text style={styles.cancelText}>{t('common.cancel')}</Text>
            </AppTouchable>
            <AppTouchable
              style={styles.saveButton}
              onPress={handleSave}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={t('history.edit.saveA11y')}
              accessibilityState={{ busy: saving, disabled: saving }}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.black} />
              ) : (
                <Check size={18} color={colors.black} />
              )}
              <Text style={styles.saveText}>
                {saving ? t('logger.saving') : t('history.edit.save')}
              </Text>
            </AppTouchable>
          </View>
        </View>

        <ExercisePickerModal
          visible={showExercisePicker}
          title={t('history.edit.pickerTitle')}
          onClose={() => setShowExercisePicker(false)}
          onSelectExercise={handleAddExercise}
        />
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
    maxHeight: '94%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    ...sheetChrome.title,
  },
  content: {
    padding: 20,
    paddingBottom: 16,
  },
  label: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.border,
    borderRadius: 10,
    color: colors.text,
    fontSize: 15,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  durationCard: {
    backgroundColor: colors.border,
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  durationInputGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.control,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 4,
  },
  durationInput: {
    width: 32,
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 2,
  },
  dateInput: {
    flex: 1,
    width: undefined,
    fontSize: 16,
  },
  durationUnitLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  durationColon: {
    color: colors.textMuted,
    fontSize: 16,
    fontWeight: '800',
  },
  autoEstimateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 'auto',
    backgroundColor: colors.warningSoft,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  autoEstimateBtnText: {
    color: colors.gold,
    fontSize: 12,
    fontWeight: '700',
  },
  notesInput: {
    minHeight: 60,
    textAlignVertical: 'top',
  },
  gymOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  gymOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  gymOptionSelected: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  gymSwatch: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 7,
  },
  gymOptionText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  gymOptionTextSelected: {
    color: colors.text,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 10,
  },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  addExerciseHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySoft,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  addExerciseHeaderBtnText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  emptyExercisesBlock: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 12,
  },
  emptyExercisesText: {
    color: colors.textMuted,
    fontSize: 13,
  },
  addExercisePrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  addExercisePrimaryBtnText: {
    color: colors.black,
    fontSize: 13,
    fontWeight: '700',
  },
  exerciseBlock: {
    backgroundColor: colors.surfaceSunken,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 12,
  },
  exerciseBlockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  exerciseNameWrap: {
    flex: 1,
    marginRight: 8,
  },
  exerciseName: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  exerciseCategory: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 2,
    textTransform: 'capitalize',
  },
  setsTableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceAlt,
    marginBottom: 8,
    gap: 6,
  },
  setsTableCol: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 6,
  },
  setNumber: {
    width: 30,
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  setTypePill: {
    width: 48,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setTypeWarmup: {
    backgroundColor: colors.warningSoft,
  },
  setTypeDrop: {
    backgroundColor: colors.purpleSoft,
  },
  setTypeFailure: {
    backgroundColor: colors.dangerSoft,
  },
  setTypePillText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  setInput: {
    flex: 1,
    minWidth: 52,
    backgroundColor: colors.border,
    borderRadius: 8,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 6,
    textAlign: 'center',
  },
  repsInput: {
    width: 52,
    backgroundColor: colors.border,
    borderRadius: 8,
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 6,
    textAlign: 'center',
  },
  timesText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: '700',
  },
  completeToggle: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeToggleActive: {
    backgroundColor: colors.success,
  },
  addSetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 8,
    paddingVertical: 8,
    marginTop: 4,
  },
  addSetButtonText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  errorText: {
    color: colors.dangerLight,
    fontSize: 13,
    marginTop: 4,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  cancelButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.control,
    paddingVertical: 12,
  },
  cancelText: {
    color: colors.textSoft,
    fontSize: 14,
    fontWeight: '700',
  },
  saveButton: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    backgroundColor: colors.success,
    paddingVertical: 12,
  },
  saveText: {
    color: colors.black,
    fontSize: 14,
    fontWeight: '800',
  },
});
