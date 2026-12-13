import type { LocalePreference } from '../workout/preferences';
import { SUPPORTED_LOCALES, type Locale } from './catalog';

const DEFAULT_FORMAT_LOCALE: Record<Locale, string> = { en: 'en-US', de: 'de-DE' };

/**
 * The device's language tags, most preferred first, exactly as the platform reports them.
 * Returns `[]` when the platform exposes none or reading them throws.
 */
export function deviceLocaleTags(): string[] {
  try {
    const tags: string[] = [Intl.DateTimeFormat().resolvedOptions().locale];
    const languages = (globalThis as { navigator?: { languages?: readonly string[] } }).navigator
      ?.languages;
    if (languages) tags.push(...languages);
    return tags.filter(tag => typeof tag === 'string' && tag.length > 0);
  } catch {
    return [];
  }
}

/** The supported locale a device tag names (`de-AT`, `DE_de`), or null. */
function tagLanguage(tag: string): Locale | null {
  const language = tag.split(/[-_]/)[0].toLowerCase();
  return SUPPORTED_LOCALES.find(locale => locale === language) ?? null;
}

/** An explicit choice wins; `system` takes the first device tag in a supported language. */
export function resolveLocale(preference: LocalePreference, deviceTags: string[]): Locale {
  if (preference !== 'system') return preference;
  for (const tag of deviceTags) {
    const language = tagLanguage(tag);
    if (language) return language;
  }
  return 'en';
}

/**
 * The BCP 47 tag dates and numbers are formatted with: the first device tag in the locale's
 * language (so `de-AT` keeps its region), else the language's default. A malformed device tag
 * never gets through.
 */
export function resolveFormatLocale(locale: Locale, deviceTags: string[]): string {
  const match = deviceTags.find(tag => tagLanguage(tag) === locale);
  if (match !== undefined) {
    try {
      return Intl.getCanonicalLocales(match.replace(/_/g, '-'))[0] ?? DEFAULT_FORMAT_LOCALE[locale];
    } catch {
      // Malformed tag: use the default below.
    }
  }
  return DEFAULT_FORMAT_LOCALE[locale];
}

export type LocaleGate = 'hold' | 'apply' | 'show';

/**
 * Whether content may paint, given whether settings are still loading, the stored preference, and
 * the preference the i18n provider currently shows (`null` before any was applied). A failed load
 * ends `loading` with the default `system` preference, so it applies the detected language.
 */
export function localeGate(
  loading: boolean,
  stored: LocalePreference,
  applied: LocalePreference | null,
): LocaleGate {
  if (loading) return 'hold';
  return applied === stored ? 'show' : 'apply';
}
