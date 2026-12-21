import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { KeyboardTypeOptions, StyleProp, TextInput, TextStyle } from 'react-native';
import type { WeightUnit } from '../utils/units';
import { sanitizeWeightInput } from '../workout/sets';
import { formatSetDuration, parseSetDuration, sanitizeDurationInput } from '../workout/tracking';
import {
  carriedValue,
  distanceCodec,
  resolveUnitSwitch,
  UnitCodec,
  UnitSwitchResult,
} from '../workout/unitSwitch';
import { colors } from '../theme';
import type { SetInputHandle } from './setInputHandle';

interface BaseProps {
  value: number | undefined;
  onCommit: (value: number | undefined) => void;
  placeholder?: string;
  style?: StyleProp<TextStyle>;
  onFocus?: (e: any, inputRef?: React.RefObject<TextInput | null>) => void;
  accessibilityLabel?: string;
  /** Called after the pending value is committed when the user submits (Enter on web). */
  onSubmit?: () => void;
}

interface Props extends BaseProps {
  format: (value: number) => string;
  parse: (text: string) => number | undefined;
  sanitize: (text: string) => string;
  keyboardType: KeyboardTypeOptions;
  /** For unit-dependent values: the unit the text is typed in and how it converts. */
  unitSwitch?: { unit: WeightUnit; codec: UnitCodec };
}

/** A set input for values that are typed in one form and stored in another, like time and distance. */
const TrackedValueInput = forwardRef<SetInputHandle, Props>(function TrackedValueInput(
  {
    value,
    onCommit,
    placeholder,
    style,
    onFocus,
    accessibilityLabel,
    format,
    parse,
    sanitize,
    keyboardType,
    onSubmit,
    unitSwitch,
  },
  ref,
) {
  const inputRef = useRef<TextInput>(null);
  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }), []);
  const [isFocused, setIsFocused] = useState(false);
  const [localText, setLocalText] = useState('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestCommitRef = useRef(onCommit);
  latestCommitRef.current = onCommit;
  const unit = unitSwitch?.unit;
  const codec = unitSwitch?.codec;
  const prevUnitRef = useRef(unit);
  // The value committed when the unit changed mid-edit, with the text shown for it afterwards.
  const carriedRef = useRef<UnitSwitchResult | null>(null);

  const displayValue = value !== undefined && value > 0 ? format(value) : '';

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  // When the unit changes mid-edit, the typed text was meant in the old unit: commit it once in that
  // unit and show the stored value in the new one, so a later blur cannot store the digits again.
  useLayoutEffect(() => {
    const fromUnit = prevUnitRef.current;
    if (fromUnit === unit) return;
    prevUnitRef.current = unit;
    if (!isFocused || !codec || fromUnit === undefined || unit === undefined) return;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const result = resolveUnitSwitch(localText, fromUnit, unit, codec, carriedRef.current);
    if (!result) return;
    carriedRef.current = result;
    latestCommitRef.current(result.commit);
    setLocalText(result.text);
  }, [unit, codec, isFocused, localText]);

  const commit = (text: string) => {
    const carried = carriedValue(text, carriedRef.current);
    if (carried !== undefined) {
      latestCommitRef.current(carried);
      return;
    }
    const cleaned = sanitize(text).trim();
    if (cleaned === '') {
      latestCommitRef.current(undefined);
      return;
    }
    const parsed = parse(cleaned);
    if (parsed !== undefined && Number.isFinite(parsed) && parsed >= 0)
      latestCommitRef.current(parsed);
  };

  const handleFocus = (e: any) => {
    carriedRef.current = null;
    setIsFocused(true);
    setLocalText(displayValue);
    onFocus?.(e, inputRef);
  };

  const handleTextChange = (text: string) => {
    const sanitized = sanitize(text);
    carriedRef.current = null;
    setLocalText(sanitized);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => commit(sanitized), 250);
  };

  const handleBlur = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setIsFocused(false);
    commit(localText);
  };

  const handleSubmit = () => {
    handleBlur();
    onSubmit?.();
  };

  return (
    <TextInput
      ref={inputRef}
      style={style}
      keyboardType={keyboardType}
      returnKeyType="done"
      value={isFocused ? localText : displayValue}
      placeholder={placeholder !== undefined ? placeholder : '-'}
      placeholderTextColor={colors.textMuted}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      accessibilityLabel={accessibilityLabel}
      onFocus={handleFocus}
      onChangeText={handleTextChange}
      onBlur={handleBlur}
      onSubmitEditing={handleSubmit}
    />
  );
});

/** Time typed as "45", "1:30" or "1:02:05", stored in seconds. */
export const DurationInput = forwardRef<SetInputHandle, BaseProps>((props, ref) => (
  <TrackedValueInput
    {...props}
    ref={ref}
    format={formatSetDuration}
    parse={parseSetDuration}
    sanitize={sanitizeDurationInput}
    keyboardType="numbers-and-punctuation"
  />
));
DurationInput.displayName = 'DurationInput'; // i18n-ignore: React component name for dev tools, not shown

/** Distance typed in km or miles (following the exercise's weight unit), stored in metres. */
export const DistanceInput = forwardRef<SetInputHandle, BaseProps & { unit: WeightUnit }>(
  ({ unit, ...props }, ref) => (
    <TrackedValueInput
      {...props}
      ref={ref}
      format={meters => distanceCodec.format(meters, unit)}
      parse={text => distanceCodec.parse(text, unit)}
      sanitize={sanitizeWeightInput}
      keyboardType="decimal-pad"
      unitSwitch={{ unit, codec: distanceCodec }}
    />
  ),
);
DistanceInput.displayName = 'DistanceInput'; // i18n-ignore: React component name for dev tools, not shown
