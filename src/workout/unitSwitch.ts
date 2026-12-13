import { displayToKg, kgToDisplay, type WeightUnit } from '../utils/units';
import { sanitizeWeightInput } from './sets';
import { displayToMeters, distanceUnitFor, metersToDisplay } from './tracking';

/** How a set field reads typed text in a unit and shows a stored value in a unit. */
export interface UnitCodec {
  /** The stored value for text typed in `unit`; undefined when the text holds no usable number. */
  parse(text: string, unit: WeightUnit): number | undefined;
  /** The stored value shown in `unit`, formatted as the field shows it when not focused. */
  format(stored: number, unit: WeightUnit): string;
}

function parseTypedNumber(text: string): number | undefined {
  const cleaned = sanitizeWeightInput(text).trim();
  if (cleaned === '' || cleaned === '.') return undefined;
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

/** Weight: typed in kg or lb, stored in kg. */
export const weightCodec: UnitCodec = {
  parse: (text, unit) => {
    const typed = parseTypedNumber(text);
    return typed === undefined ? undefined : displayToKg(typed, unit);
  },
  format: (kg, unit) => kgToDisplay(kg, unit).toString(),
};

/** Distance: typed in km or mi (following the weight unit), stored in metres. */
export const distanceCodec: UnitCodec = {
  parse: (text, unit) => {
    const typed = parseTypedNumber(text);
    return typed === undefined ? undefined : displayToMeters(typed, distanceUnitFor(unit));
  },
  format: (meters, unit) =>
    meters > 0 ? metersToDisplay(meters, distanceUnitFor(unit)).toString() : '',
};

export interface UnitSwitchResult {
  /** The stored value to commit: the typed text read in the old unit. */
  commit: number;
  /** The text the field shows next: that stored value in the new unit. */
  text: string;
}

/**
 * The value a blur or submit commits instead of re-reading the text: while the text is still the one
 * a unit switch put there, the value committed at the switch is committed again, so reading rounded
 * text in another unit cannot store a second, different value. Undefined when the text was changed.
 */
export function carriedValue(text: string, carried: UnitSwitchResult | null): number | undefined {
  return carried !== null && carried.text === text ? carried.commit : undefined;
}

/**
 * The unit of a field changed while it held typed text. The text was typed in `fromUnit`, so it is
 * committed once in that unit, and the field then shows the stored value in `toUnit`. Text an
 * earlier switch put there keeps that switch's value. Returns null when the text holds no number:
 * nothing is committed and the text stays as it is.
 */
export function resolveUnitSwitch(
  text: string,
  fromUnit: WeightUnit,
  toUnit: WeightUnit,
  codec: UnitCodec,
  carried: UnitSwitchResult | null = null,
): UnitSwitchResult | null {
  const stored = carriedValue(text, carried) ?? codec.parse(text, fromUnit);
  if (stored === undefined) return null;
  return { commit: stored, text: codec.format(stored, toUnit) };
}
