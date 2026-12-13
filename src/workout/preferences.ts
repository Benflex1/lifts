// Pure parsers for simple persisted preferences. They never throw: a missing,
// corrupt or wrong-typed stored value yields the default.

export function boolSetting(value: boolean): string {
  return value ? 'true' : 'false';
}

export const SHOW_RPE_COLUMN_KEY = 'show_rpe_column';

export function parseShowRpeColumn(raw: string | null): boolean {
  return raw === 'true';
}

export const DEFAULT_REST_SECONDS_KEY = 'default_rest_seconds';

export function parseDefaultRestSeconds(raw: string | null): number {
  if (raw === null || !/^\d+$/.test(raw)) return 0;
  const seconds = Number(raw);
  return seconds <= 3600 ? seconds : 0;
}

export const HAPTICS_ENABLED_KEY = 'haptics_enabled';

export function parseHapticsEnabled(raw: string | null): boolean {
  return raw !== 'false';
}

export const REST_SOUND_ENABLED_KEY = 'rest_sound_enabled';

export function parseRestSoundEnabled(raw: string | null): boolean {
  return raw === 'true';
}

export type OneRmFormula = 'average' | 'epley' | 'brzycki';
export const ONE_RM_FORMULAS: readonly OneRmFormula[] = ['average', 'epley', 'brzycki'];
export const ONE_RM_FORMULA_KEY = 'one_rm_formula';

export function parseOneRmFormula(raw: string | null): OneRmFormula {
  return raw === 'epley' || raw === 'brzycki' ? raw : 'average';
}

/** Formula names stay as they are in every language; only "Average" is translated. */
export function oneRmFormulaLabel(
  formula: OneRmFormula,
  t: (key: 'settings.oneRmAverage') => string,
): string {
  if (formula === 'epley') return 'Epley'; // i18n-ignore: formula name, the same in every language
  if (formula === 'brzycki') return 'Brzycki'; // i18n-ignore: formula name, the same in every language
  return t('settings.oneRmAverage');
}

export type WeekStart = 'monday' | 'sunday';
export const WEEK_START_KEY = 'week_start';

export function parseWeekStart(raw: string | null): WeekStart {
  return raw === 'sunday' ? 'sunday' : 'monday';
}

export type LocalePreference = 'system' | 'en' | 'de';
export const LOCALE_KEY = 'locale';

export function parseLocalePreference(raw: string | null): LocalePreference {
  return raw === 'en' || raw === 'de' ? raw : 'system';
}
