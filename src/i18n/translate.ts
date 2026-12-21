import { catalogs, DEFAULT_LOCALE, type Locale, type MessageKey, type PluralKey } from './catalog';

export type MessageParams = Record<string, string | number>;

function resolve(locale: Locale, key: string, params?: MessageParams): string {
  const messages: Record<string, string | undefined> = catalogs[locale] ?? catalogs[DEFAULT_LOCALE];
  const fallback: Record<string, string | undefined> = catalogs[DEFAULT_LOCALE];
  const template = messages[key] ?? fallback[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : placeholder,
  );
}

/**
 * Resolves a message key for the given locale, falling back to English and
 * finally to the key itself. `{name}` placeholders are interpolated; unknown
 * placeholders are left untouched so missing params are visible in tests.
 */
export function translate(locale: Locale, key: MessageKey, params?: MessageParams): string {
  return resolve(locale, key, params);
}

/**
 * Resolves `${key}.one` when `count === 1` and `${key}.other` otherwise, with
 * `{count}` filled in (`params` may override it). Missing keys fall back the
 * same way `translate` does.
 */
export function translatePlural(
  locale: Locale,
  key: PluralKey,
  count: number,
  params?: MessageParams,
): string {
  return resolve(locale, `${key}.${count === 1 ? 'one' : 'other'}`, { count, ...params });
}
