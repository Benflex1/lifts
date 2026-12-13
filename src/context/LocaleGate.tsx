import React, { useEffect, useState } from 'react';
import { localeGate, useI18n } from '../i18n';
import { useSettings } from './SettingsContext';

/**
 * Holds its children (showing `fallback`) until the stored language preference is known and applied,
 * so the UI never paints in the wrong language first. After that first release it never hides them
 * again: a later language change is applied while the children stay mounted.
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
  const [released, setReleased] = useState(false);
  const gate = localeGate(loading, localePreference, appliedPreference, released);
  const show = gate.show;
  const apply = gate.apply;

  // Latch on the first release (state set while rendering is re-run before anything paints).
  if (show && !released) setReleased(true);

  useEffect(() => {
    if (apply) setLocalePreference(localePreference);
  }, [apply, localePreference, setLocalePreference]);

  return <>{show ? children : fallback}</>;
}
