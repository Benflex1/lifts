import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { TextInput, StyleProp, TextStyle } from 'react-native';
import { kgToDisplay, WeightUnit } from '../utils/units';
import { sanitizeWeightInput } from '../workout/sets';
import {
  carriedValue,
  resolveUnitSwitch,
  UnitSwitchResult,
  weightCodec,
} from '../workout/unitSwitch';
import { colors } from '../theme';
import { useI18n } from '../i18n';
import type { SetInputHandle } from './setInputHandle';

interface Props {
  /** The unit the typed number is in: the exercise's unit, resolved by the caller. */
  unit: WeightUnit;
  value: number;
  isEdited?: boolean;
  onCommit: (weightKg: number, isEdited?: boolean) => void;
  placeholder?: string;
  completed?: boolean;
  style?: StyleProp<TextStyle>;
  onFocus?: (e: any, inputRef?: React.RefObject<TextInput | null>) => void;
  accessibilityLabel?: string;
  /** Called after the pending value is committed when the user submits (Enter on web). */
  onSubmit?: () => void;
  /** Called with the sanitised text on every keystroke, before the debounced commit. */
  onTextChange?: (text: string) => void;
}

export const WeightInput = forwardRef<SetInputHandle, Props>(function WeightInput(
  {
    unit,
    value,
    isEdited,
    onCommit,
    placeholder,
    completed,
    style,
    onFocus,
    accessibilityLabel,
    onSubmit,
    onTextChange,
  },
  ref,
) {
  const { t } = useI18n();
  const inputRef = useRef<TextInput>(null);
  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }), []);
  const [isFocused, setIsFocused] = useState(false);
  const [localText, setLocalText] = useState<string>('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestCommitRef = useRef(onCommit);
  latestCommitRef.current = onCommit;
  const latestUnitRef = useRef(unit);
  latestUnitRef.current = unit;
  const prevUnitRef = useRef(unit);
  // The value committed when the unit changed mid-edit, with the text shown for it afterwards.
  const carriedRef = useRef<UnitSwitchResult | null>(null);

  const effectiveEdited = completed || (isEdited !== undefined ? isEdited : value > 0);
  const displayValue = effectiveEdited ? kgToDisplay(value, unit).toString() : '';

  // Clean up debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // When the unit changes mid-edit, the typed text was meant in the old unit: commit it once in that
  // unit and show the stored value in the new one, so a later blur cannot store the digits again.
  useLayoutEffect(() => {
    const fromUnit = prevUnitRef.current;
    if (fromUnit === unit) return;
    prevUnitRef.current = unit;
    if (!isFocused) return;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const result = resolveUnitSwitch(localText, fromUnit, unit, weightCodec, carriedRef.current);
    if (!result) return;
    carriedRef.current = result;
    latestCommitRef.current(result.commit, true);
    setLocalText(result.text);
  }, [unit, isFocused, localText]);

  const commitWeight = (text: string) => {
    const carried = carriedValue(text, carriedRef.current);
    if (carried !== undefined) {
      latestCommitRef.current(carried, true);
      return;
    }
    const cleaned = sanitizeWeightInput(text).trim();
    if (cleaned === '' || cleaned === '.') {
      latestCommitRef.current(0, false);
      return;
    }
    const weightKg = weightCodec.parse(cleaned, latestUnitRef.current);
    if (weightKg !== undefined) latestCommitRef.current(weightKg, true);
  };

  const handleFocus = (e: any) => {
    carriedRef.current = null;
    setIsFocused(true);
    setLocalText(displayValue);
    onFocus?.(e, inputRef);
  };

  const handleTextChange = (text: string) => {
    const sanitized = sanitizeWeightInput(text);
    carriedRef.current = null;
    setLocalText(sanitized);
    onTextChange?.(sanitized);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Debounce the commit during typing so rapid inputs don't cause parent re-render lag or cursor jumps
    debounceTimerRef.current = setTimeout(() => {
      commitWeight(sanitized);
    }, 250);
  };

  const handleBlur = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setIsFocused(false);
    commitWeight(localText);
  };

  const handleSubmit = () => {
    handleBlur();
    onSubmit?.();
  };

  const shownText = isFocused ? localText : displayValue;

  return (
    <TextInput
      ref={inputRef}
      style={style}
      keyboardType="decimal-pad"
      returnKeyType="done"
      value={shownText}
      placeholder={placeholder !== undefined ? placeholder : '-'}
      placeholderTextColor={colors.textMuted}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      onFocus={handleFocus}
      onChangeText={handleTextChange}
      onBlur={handleBlur}
      onSubmitEditing={handleSubmit}
      accessibilityLabel={t('logger.input.inUnit', {
        label: accessibilityLabel ?? t('logger.input.weight'),
        unit,
      })}
      accessibilityValue={{ text: shownText === '' ? t('logger.input.notSet') : shownText }}
    />
  );
});
