export const en = {
  'startup.errorTitle': 'Your data could not be opened',
  'startup.errorFallback': 'Unable to open or migrate database.',
  'startup.retry': 'Try again',
  'startup.retryHint': 'Opens the local database again',
  'common.undo': 'Undo',
  'weightUnit.title': 'Weight unit',
  'weightUnit.appDefault': 'App default ({unit})',
  'weightUnit.distanceNote': 'Distance follows this unit.',
  'weightUnit.menu': 'Weight unit · {unit}',
  'weightUnit.menuA11y': 'Change weight unit, currently {unit}',
  'common.error': 'Error',
  'common.cancel': 'Cancel',
} as const;

export const de: Record<keyof typeof en, string> = {
  'startup.errorTitle': 'Deine Daten konnten nicht geöffnet werden',
  'startup.errorFallback': 'Die Datenbank konnte nicht geöffnet oder migriert werden.',
  'startup.retry': 'Erneut versuchen',
  'startup.retryHint': 'Öffnet die lokale Datenbank erneut',
  'common.undo': 'Rückgängig',
  'weightUnit.title': 'Gewichtseinheit',
  'weightUnit.appDefault': 'App-Standard ({unit})',
  'weightUnit.distanceNote': 'Die Distanz folgt dieser Einheit.',
  'weightUnit.menu': 'Gewichtseinheit · {unit}',
  'weightUnit.menuA11y': 'Gewichtseinheit ändern, aktuell {unit}',
  'common.error': 'Fehler',
  'common.cancel': 'Abbrechen',
};
