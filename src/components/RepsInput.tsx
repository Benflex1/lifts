import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { TextInput, StyleProp, TextStyle } from 'react-native';
import { sanitizeRepsInput } from '../workout/sets';
import { colors } from '../theme';
import { useI18n } from '../i18n';
import type { SetInputHandle } from './setInputHandle';

interface Props {
  value: number;
  onCommit: (reps: number) => void;
  placeholder?: string;
  completed?: boolean;
  style?: StyleProp<TextStyle>;
  selectTextOnFocus?: boolean;
  onFocus?: (e: any, inputRef?: React.RefObject<TextInput | null>) => void;
  accessibilityLabel?: string;
  /** Called after the pending value is committed when the user submits (Enter on web). */
  onSubmit?: () => void;
}

export const RepsInput = forwardRef<SetInputHandle, Props>(function RepsInput(
  {
    value,
    onCommit,
    placeholder,
    style,
    selectTextOnFocus = false,
    onFocus,
    accessibilityLabel,
    onSubmit,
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

  const displayValue = value > 0 ? value.toString() : '';

  // Clean up debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const commitReps = (text: string) => {
    const cleaned = sanitizeRepsInput(text).trim();
    if (cleaned === '') {
      latestCommitRef.current(0);
      return;
    }
    const parsed = parseInt(cleaned, 10);
    if (!isNaN(parsed) && Number.isFinite(parsed) && parsed >= 0) {
      latestCommitRef.current(parsed);
    }
  };

  const handleFocus = (e: any) => {
    setIsFocused(true);
    setLocalText(displayValue);
    onFocus?.(e, inputRef);
  };

  const handleTextChange = (text: string) => {
    const sanitized = sanitizeRepsInput(text);
    setLocalText(sanitized);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Debounce the commit during typing to prevent keystroke lag / cursor jumping
    debounceTimerRef.current = setTimeout(() => {
      commitReps(sanitized);
    }, 250);
  };

  const handleBlur = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setIsFocused(false);
    commitReps(localText);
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
      keyboardType="number-pad"
      returnKeyType="done"
      value={shownText}
      placeholder={placeholder !== undefined ? placeholder : '-'}
      placeholderTextColor={colors.textMuted}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      selectTextOnFocus={selectTextOnFocus}
      onFocus={handleFocus}
      onChangeText={handleTextChange}
      onBlur={handleBlur}
      onSubmitEditing={handleSubmit}
      accessibilityLabel={accessibilityLabel ?? t('logger.input.reps')}
      accessibilityValue={{ text: shownText === '' ? t('logger.input.notSet') : shownText }}
    />
  );
});
