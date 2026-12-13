import React, { useEffect, useState } from 'react';
import { localeGate, useI18n } from '../i18n';
import { useSettings } from './SettingsContext';

/**
 * Holds its children (showing `fallback`) until the stored language preference is known and applied,
 * so the UI never paints in the wrong language first. After that first release it never hides them
 * again: a later language change is applied while the children stay mounted. A settings load slower
 * than `ceilingMs` releases the gate in the detected language; the stored choice, once it arrives,
 * is applied like any other language change.
 */
export function LocaleGate({
  children,
  fallback,
  ceilingMs,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
  /** Longest the fallback is shown while settings are still loading. */
  ceilingMs: number;
}) {
  const { localePreference, loading } = useSettings();
  const { appliedPreference, setLocalePreference } = useI18n();
  const [released, setReleased] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const gate = localeGate(loading, localePreference, appliedPreference, released, timedOut);
  const show = gate.show;
  const apply = gate.apply;

  // Latch on the first release (state set while rendering is re-run before anything paints).
  if (show && !released) setReleased(true);

  // Runs once from mount: the ceiling counts from the first frame, not from each re-render.
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), ceilingMs);
    return () => clearTimeout(timer);
  }, [ceilingMs]);

  useEffect(() => {
    if (apply) setLocalePreference(localePreference);
  }, [apply, localePreference, setLocalePreference]);

  return <>{show ? children : fallback}</>;
}
