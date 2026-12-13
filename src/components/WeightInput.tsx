import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { TextInput, StyleProp, TextStyle } from 'react-native';
import { kgToDisplay, displayToKg, WeightUnit } from '../utils/units';
import { sanitizeWeightInput } from '../workout/sets';
import { colors } from '../theme';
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
  },
  ref,
) {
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

  // When unit changes while editing, commit using the old unit first
  useEffect(() => {
    if (prevUnitRef.current !== unit) {
      if (isFocused && localText !== '') {
        const cleaned = sanitizeWeightInput(localText).trim();
        const parsed = parseFloat(cleaned);
        if (!isNaN(parsed) && Number.isFinite(parsed) && parsed >= 0) {
          latestCommitRef.current(displayToKg(parsed, prevUnitRef.current), true);
        }
      }
      prevUnitRef.current = unit;
    }
  }, [unit, isFocused, localText]);

  const commitWeight = (text: string) => {
    const cleaned = sanitizeWeightInput(text).trim();
    if (cleaned === '' || cleaned === '.') {
      latestCommitRef.current(0, false);
      return;
    }
    const parsed = parseFloat(cleaned);
    if (!isNaN(parsed) && Number.isFinite(parsed) && parsed >= 0) {
      latestCommitRef.current(displayToKg(parsed, latestUnitRef.current), true);
    }
  };

  const handleFocus = (e: any) => {
    setIsFocused(true);
    setLocalText(displayValue);
    onFocus?.(e, inputRef);
  };

  const handleTextChange = (text: string) => {
    const sanitized = sanitizeWeightInput(text);
    setLocalText(sanitized);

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
      accessibilityLabel={`${accessibilityLabel ?? 'Weight'} in ${unit}`}
      accessibilityValue={{ text: shownText === '' ? 'not set' : shownText }}
    />
  );
});
