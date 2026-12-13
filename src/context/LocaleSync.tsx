import { useEffect, useState } from 'react';
import { deviceLocaleTags, nextLocale, useI18n } from '../i18n';
import { useSettings } from './SettingsContext';

/**
 * Applies the stored language preference to the i18n provider once settings have loaded, and on
 * every change after. Until then (or if loading fails) the detected device language stays.
 */
export function LocaleSync() {
  const { localePreference, loading } = useSettings();
  const { setLocale } = useI18n();
  const [tags] = useState(deviceLocaleTags);

  useEffect(() => {
    const locale = nextLocale(loading, localePreference, tags);
    if (locale) setLocale(locale);
  }, [loading, localePreference, tags, setLocale]);

  return null;
}
