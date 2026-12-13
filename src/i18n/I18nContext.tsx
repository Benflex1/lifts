import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { LocalePreference } from '../workout/preferences';
import { deviceLocaleTags, resolveFormatLocale, resolveLocale } from './detectLocale';
import { DEFAULT_LOCALE, type Locale, type MessageKey, type PluralKey } from './catalog';
import { setDateLocale } from '../utils/dates';
import { translate, translatePlural, type MessageParams } from './translate';

export type Translate = (key: MessageKey, params?: MessageParams) => string;
export type TranslatePlural = (key: PluralKey, count: number, params?: MessageParams) => string;

interface I18nValue {
  /** False for the English fallback used outside an `I18nProvider`. */
  provided: boolean;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** BCP 47 tag for dates and numbers: the device region for the active language. */
  formatLocale: string;
  /** The preference last applied with `setLocalePreference`; `null` until then. */
  appliedPreference: LocalePreference | null;
  /** Resolves `locale` and `formatLocale` from the device tags this provider owns. */
  setLocalePreference: (preference: LocalePreference) => void;
  t: Translate;
  /** Picks the `.one` or `.other` message for `count` and fills `{count}`. */
  tn: TranslatePlural;
}

/** The English translator: the default for pure modules and for rendering outside a provider. */
export const englishTranslate: Translate = (key, params) => translate(DEFAULT_LOCALE, key, params);
export const englishPlural: TranslatePlural = (key, count, params) =>
  translatePlural(DEFAULT_LOCALE, key, count, params);

export const I18nContext = createContext<I18nValue>({
  provided: false,
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  formatLocale: 'en-US',
  appliedPreference: null,
  setLocalePreference: () => {},
  t: englishTranslate,
  tn: englishPlural,
});

/**
 * PROD-04: holds the active locale and exposes the translator. Switching the
 * locale re-renders every consumer without touching screen logic.
 */
export function I18nProvider({
  children,
  initialLocale,
  deviceTags,
}: {
  children: React.ReactNode;
  /** Wins over detection. */
  initialLocale?: Locale;
  /** Device language tags; read from the platform when omitted. Tests inject these. */
  deviceTags?: string[];
}) {
  const [tags] = useState<string[]>(() => deviceTags ?? deviceLocaleTags());
  const [locale, setLocale] = useState<Locale>(
    () => initialLocale ?? resolveLocale('system', tags),
  );
  const [appliedPreference, setAppliedPreference] = useState<LocalePreference | null>(null);
  const setLocalePreference = useCallback(
    (preference: LocalePreference) => {
      setAppliedPreference(preference);
      setLocale(resolveLocale(preference, tags));
    },
    [tags],
  );
  const formatLocale = useMemo(() => resolveFormatLocale(locale, tags), [locale, tags]);
  // Set while rendering, like the 1RM formula: children format dates in this same pass.
  setDateLocale(formatLocale);
  const t = useCallback<Translate>((key, params) => translate(locale, key, params), [locale]);
  const tn = useCallback<TranslatePlural>(
    (key, count, params) => translatePlural(locale, key, count, params),
    [locale],
  );
  const value = useMemo(
    () => ({
      provided: true,
      locale,
      setLocale,
      formatLocale,
      appliedPreference,
      setLocalePreference,
      t,
      tn,
    }),
    [locale, formatLocale, appliedPreference, setLocalePreference, t, tn],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/**
 * Returns the active locale and translator. Outside an `I18nProvider` it
 * resolves to the English fallback, which keeps isolated component renders and
 * tests working without a provider.
 */
export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
