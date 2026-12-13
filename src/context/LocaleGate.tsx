import React, { useEffect } from 'react';
import { localeGate, useI18n } from '../i18n';
import { useSettings } from './SettingsContext';

/**
 * Holds its children (showing `fallback`) until the stored language preference is known and applied,
 * so the UI never paints in the wrong language first. A failed settings load still ends `loading`
 * with the default preference, which applies the detected device language.
 */
export function LocaleGate({
  children,
  fallback,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
}) {
  const { localePreference, loading } = useSettings();
  const { appliedPreference, setLocalePreference } = useI18n();
  const gate = localeGate(loading, localePreference, appliedPreference);

  useEffect(() => {
    if (gate === 'apply') setLocalePreference(localePreference);
  }, [gate, localePreference, setLocalePreference]);

  return <>{gate === 'show' ? children : fallback}</>;
}
