import { displayToKg, kgToDisplay, WeightUnit } from '../utils/units';
import { sanitizeWeightInput } from './sets';

export interface PlateVisualSpec {
  weight: number;
  height: number;
  width: number;
  backgroundColor: string;
  borderColor: string;
  textColor: string;
  label: string;
}

/**
 * Returns color, size, and label specifications for Olympic bumper and change plates.
 * Follows standard IPF / IWF color conventions:
 * 25kg / 55lb = Red
 * 20kg / 45lb = Blue
 * 15kg / 35lb = Yellow
 * 10kg / 25lb = Green
 * 5kg / 10lb = White / Grey
 * 2.5kg / 5lb = Black
 * 1.25kg / 2.5lb = Silver / Slate
 */
export function getPlateVisualSpec(weight: number, unit: WeightUnit): PlateVisualSpec {
  if (unit === 'lb') {
    switch (weight) {
      case 55:
        return {
          weight,
          height: 72,
          width: 18,
          backgroundColor: '#DC2626',
          borderColor: '#991B1B',
          textColor: '#FFFFFF',
          label: '55',
        };
      case 45:
        return {
          weight,
          height: 72,
          width: 17,
          backgroundColor: '#2563EB',
          borderColor: '#1D4ED8',
          textColor: '#FFFFFF',
          label: '45',
        };
      case 35:
        return {
          weight,
          height: 64,
          width: 15,
          backgroundColor: '#EAB308',
          borderColor: '#CA8A04',
          textColor: '#000000',
          label: '35',
        };
      case 25:
        return {
          weight,
          height: 56,
          width: 14,
          backgroundColor: '#16A34A',
          borderColor: '#15803D',
          textColor: '#FFFFFF',
          label: '25',
        };
      case 15:
        return {
          weight,
          height: 48,
          width: 12,
          backgroundColor: '#EA580C',
          borderColor: '#C2410C',
          textColor: '#FFFFFF',
          label: '15',
        };
      case 10:
        return {
          weight,
          height: 42,
          width: 12,
          backgroundColor: '#1F2937',
          borderColor: '#4B5563',
          textColor: '#FFFFFF',
          label: '10',
        };
      case 5:
        return {
          weight,
          height: 36,
          width: 10,
          backgroundColor: '#F3F4F6',
          borderColor: '#9CA3AF',
          textColor: '#111827',
          label: '5',
        };
      case 2.5:
        return {
          weight,
          height: 30,
          width: 9,
          backgroundColor: '#94A3B8',
          borderColor: '#64748B',
          textColor: '#0F172A',
          label: '2.5',
        };
      default:
        return {
          weight,
          height: 28,
          width: 8,
          backgroundColor: '#7C3AED',
          borderColor: '#6D28D9',
          textColor: '#FFFFFF',
          label: String(weight),
        };
    }
  }

  // Metric KG plates
  switch (weight) {
    case 25:
      return {
        weight,
        height: 72,
        width: 18,
        backgroundColor: '#DC2626',
        borderColor: '#991B1B',
        textColor: '#FFFFFF',
        label: '25',
      };
    case 20:
      return {
        weight,
        height: 72,
        width: 17,
        backgroundColor: '#2563EB',
        borderColor: '#1D4ED8',
        textColor: '#FFFFFF',
        label: '20',
      };
    case 15:
      return {
        weight,
        height: 64,
        width: 15,
        backgroundColor: '#EAB308',
        borderColor: '#CA8A04',
        textColor: '#000000',
        label: '15',
      };
    case 10:
      return {
        weight,
        height: 56,
        width: 14,
        backgroundColor: '#16A34A',
        borderColor: '#15803D',
        textColor: '#FFFFFF',
        label: '10',
      };
    case 5:
      return {
        weight,
        height: 46,
        width: 12,
        backgroundColor: '#F3F4F6',
        borderColor: '#9CA3AF',
        textColor: '#111827',
        label: '5',
      };
    case 2.5:
      return {
        weight,
        height: 38,
        width: 10,
        backgroundColor: '#1F2937',
        borderColor: '#4B5563',
        textColor: '#FFFFFF',
        label: '2.5',
      };
    case 1.25:
      return {
        weight,
        height: 30,
        width: 9,
        backgroundColor: '#94A3B8',
        borderColor: '#64748B',
        textColor: '#0F172A',
        label: '1.2',
      };
    default:
      return {
        weight,
        height: 28,
        width: 8,
        backgroundColor: '#7C3AED',
        borderColor: '#6D28D9',
        textColor: '#FFFFFF',
        label: String(weight),
      };
  }
}

export const CUSTOM_BARS_KEY = 'custom_bars';
export const MAX_CUSTOM_BARS = 12;
export const MAX_CUSTOM_BAR_NAME_LENGTH = 24;
export const MAX_CUSTOM_BAR_WEIGHT_KG = 100;

export interface CustomBar {
  id: string;
  name: string;
  weightKg: number;
}

export const STANDARD_BARS: Record<WeightUnit, number[]> = {
  kg: [20, 15, 10],
  lb: [45, 35, 15],
};

function isValidBar(bar: CustomBar): boolean {
  const name = bar.name.trim();
  return (
    bar.id.length > 0 &&
    name.length >= 1 &&
    name.length <= MAX_CUSTOM_BAR_NAME_LENGTH &&
    Number.isFinite(bar.weightKg) &&
    bar.weightKg > 0 &&
    bar.weightKg <= MAX_CUSTOM_BAR_WEIGHT_KG
  );
}

/** Never throws: malformed JSON or wrong shapes yield `[]` or the valid subset. */
export function parseCustomBars(raw: string | null): CustomBar[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const bars: CustomBar[] = [];
  for (const entry of parsed) {
    if (bars.length >= MAX_CUSTOM_BARS) break;
    if (typeof entry !== 'object' || entry === null) continue;
    const { id, name, weightKg } = entry as Record<string, unknown>;
    if (typeof id !== 'string' || typeof name !== 'string' || typeof weightKg !== 'number') {
      continue;
    }
    const bar = { id, name: name.trim(), weightKg };
    if (!isValidBar(bar) || seen.has(id)) continue;
    seen.add(id);
    bars.push(bar);
  }
  return bars;
}

/**
 * Restore merger for `custom_bars`: this device's bars first, then incoming bars with an id not
 * already present, all validated and capped at MAX_CUSTOM_BARS. A malformed side counts as empty.
 * Never throws.
 */
export function mergeCustomBars(existing: string | undefined, incoming: string): string {
  return JSON.stringify(
    parseCustomBars(
      JSON.stringify([...parseCustomBars(existing ?? null), ...parseCustomBars(incoming)]),
    ),
  );
}

/** Returns the same array when the bar is invalid, a duplicate id, or the cap is reached. */
export function addCustomBar(bars: CustomBar[], bar: CustomBar): CustomBar[] {
  const trimmed = { ...bar, name: bar.name.trim() };
  if (
    bars.length >= MAX_CUSTOM_BARS ||
    !isValidBar(trimmed) ||
    bars.some(existing => existing.id === trimmed.id)
  ) {
    return bars;
  }
  return [...bars, trimmed];
}

export function removeCustomBar(bars: CustomBar[], id: string): CustomBar[] {
  return bars.some(bar => bar.id === id) ? bars.filter(bar => bar.id !== id) : bars;
}

export interface BarOption {
  key: string;
  label: string;
  weight: number;
  customId?: string;
}

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

export function barOptions(unit: WeightUnit, custom: CustomBar[]): BarOption[] {
  const standard = STANDARD_BARS[unit].map(weight => ({
    key: `${unit}-${weight}`,
    label: `${weight}`,
    weight,
  }));
  const own = custom.map(bar => {
    const weight = roundToTenth(kgToDisplay(bar.weightKg, unit));
    return {
      key: `custom-${bar.id}`,
      label: `${bar.name} · ${weight}`,
      weight,
      customId: bar.id,
    };
  });
  return [...standard, ...own];
}

/**
 * The bar to show as selected after the options or unit changed. A custom bar stays
 * selected by id while it exists; otherwise a standard bar stays while the unit is the same, and anything
 * else falls back to the unit's first standard bar.
 */
export function resolveSelectedBar(options: BarOption[], previous: BarOption | null): BarOption {
  if (previous) {
    const match =
      previous.customId !== undefined
        ? options.find(option => option.customId === previous.customId)
        : options.find(option => option.key === previous.key);
    if (match) return match;
  }
  return options[0];
}

/**
 * The largest custom bar weight, shown in `unit` the way the app rounds weights. When that rounded
 * value would convert back above the kg cap, the next lower tenth is shown, so the stated limit is
 * one the form accepts.
 */
export function customBarWeightLimit(unit: WeightUnit): number {
  const shown = kgToDisplay(MAX_CUSTOM_BAR_WEIGHT_KG, unit);
  return displayToKg(shown, unit) > MAX_CUSTOM_BAR_WEIGHT_KG
    ? Math.round((shown - 0.1) * 10) / 10
    : shown;
}

export type CustomBarFormResult =
  { ok: true; name: string; weightKg: number } | { ok: false; error: 'name' | 'weight' };

/** Validates the add-bar form: the weight is typed in `unit` and stored in kg. */
export function validateCustomBarForm(
  name: string,
  weightText: string,
  unit: WeightUnit,
): CustomBarFormResult {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > MAX_CUSTOM_BAR_NAME_LENGTH) {
    return { ok: false, error: 'name' };
  }
  const typed = parseFloat(sanitizeWeightInput(weightText));
  const weightKg = displayToKg(typed, unit);
  if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > MAX_CUSTOM_BAR_WEIGHT_KG) {
    return { ok: false, error: 'weight' };
  }
  return { ok: true, name: trimmed, weightKg };
}
