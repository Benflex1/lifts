/**
 * PROD-04: message catalog. `en` is the source of truth for keys; every other
 * locale must implement the same keys (the type below enforces completeness).
 *
 * The catalog currently covers the navigation shell, the Workout screen, the
 * workout header, the workout options menu, and the rest overlay. Remaining
 * screens are tracked in PROD-07.
 */

export type Locale = 'en' | 'de';

const en = {
  'nav.workout': 'Workout',
  'nav.history': 'History',
  'nav.exercises': 'Exercises',
  'nav.progress': 'Progress',

  'history.searchPlaceholder': 'Search workouts',
  'history.searchA11y': 'Search workouts',
  'history.clearSearchA11y': 'Clear search',
  'history.emptySearch': 'No workouts match "{query}"',
  'history.emptyGym': 'No workouts at this gym',
  'history.emptyNone': 'No workouts logged yet',

  'workout.title': 'Workout',
  'workout.openSettings': 'Open settings',
  'workout.quickStartTitle': 'Start empty workout',
  'workout.quickStartSubtitle': 'Log exercises as you go',
  'workout.startEmptyA11y': 'Start empty workout',
  'workout.routines': 'Routines',
  'workout.newRoutine': '+ New',
  'workout.manageFolders': 'Manage folders',
  'workout.emptyTitle': 'Create your first routine',
  'workout.emptySubtitle': 'Save your go-to workouts and start them in one tap.',
  'workout.emptyText': 'No routines in this folder.',
  'workout.routineMetaOne': '{exercises} exercise · {sets} sets',
  'workout.routineMetaOther': '{exercises} exercises · {sets} sets',
  'workout.startRoutine': 'Start Routine',
  'workout.startRoutineOf': 'Start {name}',
  'workout.supersets': 'Supersets',
  'workout.deloadWeek': 'Deload week',
  'workout.makeRotationTitle': 'Make this folder a rotation',
  'workout.makeRotationSubtitle': 'Always know which workout is next',
  'workout.rotationPausedTitle': 'Rotation paused',
  'workout.rotationPausedSubtitle': 'Add a routine to resume it, or stop it',
  'workout.makeRotationA11y': 'Make {folder} a rotation',
  'workout.editRotationA11y': 'Edit {folder} rotation',

  'logger.duration': 'Duration',
  'logger.volume': 'Volume',
  'logger.sets': 'Sets',
  'logger.finish': 'Finish',
  'logger.saving': 'Saving...',
  'logger.workoutDuration': 'Workout duration',
  'logger.durationHint': 'Opens workout duration options',
  'logger.minimize': 'Minimize workout',
  'logger.menu': 'Workout menu',
  'logger.finishA11y': 'Finish workout',
  'logger.setDeleted': 'Set {n} deleted',
  'common.undo': 'Undo',

  'menu.close': 'Close workout options',
  'menu.expandAll': 'Expand all exercises',
  'menu.expandAllVisible': 'Expand All Exercises',
  'menu.collapseAll': 'Collapse all exercises',
  'menu.collapseAllVisible': 'Collapse All Exercises',
  'menu.reorder': 'Reorder exercises',
  'menu.reorderVisible': 'Reorder Exercises',
  'menu.changeGym': 'Change Gym · {gym}',
  'menu.changeGymA11y': 'Change workout gym, currently {gym}',
  'menu.adjustTime': 'Adjust workout duration',
  'menu.adjustTimeVisible': 'Adjust Workout Time',
  'menu.showRpe': 'Show RPE Column',
  'menu.showRpeA11y': 'Show RPE column',
  'menu.hideRpe': 'Hide RPE Column',
  'menu.hideRpeA11y': 'Hide RPE column',
  'menu.discard': 'Discard Workout',
  'menu.discardA11y': 'Discard workout',

  'stopwatch.start': 'Start timer for set {n}',
  'stopwatch.stop': 'Stop timer for set {n}',

  'pinned.menu': 'Pinned Note',
  'pinned.menuA11y': 'Edit pinned note',
  'pinned.rowA11y': 'Pinned note: {note}',
  'pinned.title': 'Pinned Note',
  'pinned.description': 'Shown every time you log {exercise}.',
  'pinned.placeholder': 'Seat height, pin position, cues...',
  'pinned.inputA11y': 'Pinned note',
  'pinned.save': 'Save',
  'pinned.clear': 'Clear',
  'pinned.close': 'Close pinned note',
  'pinned.empty': 'Add a pinned note',

  'rest.title': 'Rest Time',
  'rest.remaining': 'Rest time remaining',
  'rest.getReady': 'Get Ready! ({seconds})',
  'rest.next': 'Next',
  'rest.increase': 'Increase rest timer by 30 seconds',
  'rest.decrease': 'Decrease rest timer by 30 seconds',
  'rest.skip': 'Skip rest',
  'settings.defaultRestTitle': 'Default rest timer',
  'settings.defaultRestSubtitle': 'Used for exercises added during a workout and new routine rows.',
  'settings.defaultRestA11y': 'Default rest timer, {value}',
  'settings.off': 'Off',
  'settings.hapticsTitle': 'Haptic feedback',
  'settings.hapticsSubtitle':
    'Vibration when you tap, complete sets and reorder. The rest timer alert is not affected.',
  'settings.restSoundTitle': 'Rest end sound',
  'settings.restSoundSubtitleAndroid':
    'Beeps at 3, 2, 1 and when your rest ends, in addition to the vibration. Plays at media volume.',
  'settings.restSoundSubtitleIos':
    'Plays the notification sound when your rest ends, also while the app is open.',
  'settings.restSoundSubtitleWeb': 'Plays two beeps when your rest ends while this tab is open.',
} as const;

export type MessageKey = keyof typeof en;

const de: Record<MessageKey, string> = {
  'nav.workout': 'Training',
  'nav.history': 'Verlauf',
  'nav.exercises': 'Übungen',
  'nav.progress': 'Fortschritt',

  'history.searchPlaceholder': 'Trainings durchsuchen',
  'history.searchA11y': 'Trainings durchsuchen',
  'history.clearSearchA11y': 'Suche löschen',
  'history.emptySearch': 'Keine Trainings passen zu "{query}"',
  'history.emptyGym': 'Keine Trainings in diesem Studio',
  'history.emptyNone': 'Noch keine Trainings erfasst',

  'workout.title': 'Training',
  'workout.openSettings': 'Einstellungen öffnen',
  'workout.quickStartTitle': 'Leeres Training starten',
  'workout.quickStartSubtitle': 'Übungen während des Trainings erfassen',
  'workout.startEmptyA11y': 'Leeres Training starten',
  'workout.routines': 'Trainingspläne',
  'workout.newRoutine': '+ Neu',
  'workout.manageFolders': 'Ordner verwalten',
  'workout.emptyTitle': 'Erstelle deinen ersten Trainingsplan',
  'workout.emptySubtitle': 'Speichere deine Lieblingspläne und starte sie mit einem Tipp.',
  'workout.emptyText': 'In diesem Ordner gibt es keine Trainingspläne.',
  'workout.routineMetaOne': '{exercises} Übung · {sets} Sätze',
  'workout.routineMetaOther': '{exercises} Übungen · {sets} Sätze',
  'workout.startRoutine': 'Plan starten',
  'workout.startRoutineOf': '{name} starten',
  'workout.supersets': 'Supersätze',
  'workout.deloadWeek': 'Deload-Woche',
  'workout.makeRotationTitle': 'Diesen Ordner zur Rotation machen',
  'workout.makeRotationSubtitle': 'Immer wissen, welches Training als Nächstes ansteht',
  'workout.rotationPausedTitle': 'Rotation pausiert',
  'workout.rotationPausedSubtitle': 'Füge ein Training hinzu, um sie fortzusetzen, oder beende sie',
  'workout.makeRotationA11y': '{folder} zur Rotation machen',
  'workout.editRotationA11y': 'Rotation {folder} bearbeiten',

  'logger.duration': 'Dauer',
  'logger.volume': 'Volumen',
  'logger.sets': 'Sätze',
  'logger.finish': 'Beenden',
  'logger.saving': 'Speichern...',
  'logger.workoutDuration': 'Trainingsdauer',
  'logger.durationHint': 'Öffnet die Optionen für die Trainingsdauer',
  'logger.minimize': 'Training minimieren',
  'logger.menu': 'Trainingsmenü',
  'logger.finishA11y': 'Training beenden',
  'logger.setDeleted': 'Satz {n} gelöscht',
  'common.undo': 'Rückgängig',

  'menu.close': 'Trainingsoptionen schließen',
  'menu.expandAll': 'Alle Übungen ausklappen',
  'menu.expandAllVisible': 'Alle Übungen ausklappen',
  'menu.collapseAll': 'Alle Übungen einklappen',
  'menu.collapseAllVisible': 'Alle Übungen einklappen',
  'menu.reorder': 'Übungen neu anordnen',
  'menu.reorderVisible': 'Übungen neu anordnen',
  'menu.changeGym': 'Studio wechseln · {gym}',
  'menu.changeGymA11y': 'Trainingsstudio ändern, aktuell {gym}',
  'menu.adjustTime': 'Trainingsdauer anpassen',
  'menu.adjustTimeVisible': 'Trainingszeit anpassen',
  'menu.showRpe': 'RPE-Spalte anzeigen',
  'menu.showRpeA11y': 'RPE-Spalte anzeigen',
  'menu.hideRpe': 'RPE-Spalte ausblenden',
  'menu.hideRpeA11y': 'RPE-Spalte ausblenden',
  'menu.discard': 'Training verwerfen',
  'menu.discardA11y': 'Training verwerfen',

  'stopwatch.start': 'Timer für Satz {n} starten',
  'stopwatch.stop': 'Timer für Satz {n} stoppen',

  'pinned.menu': 'Angepinnte Notiz',
  'pinned.menuA11y': 'Angepinnte Notiz bearbeiten',
  'pinned.rowA11y': 'Angepinnte Notiz: {note}',
  'pinned.title': 'Angepinnte Notiz',
  'pinned.description': 'Wird jedes Mal angezeigt, wenn du {exercise} trainierst.',
  'pinned.placeholder': 'Sitzhöhe, Pin-Position, Hinweise...',
  'pinned.inputA11y': 'Angepinnte Notiz',
  'pinned.save': 'Speichern',
  'pinned.clear': 'Löschen',
  'pinned.close': 'Angepinnte Notiz schließen',
  'pinned.empty': 'Angepinnte Notiz hinzufügen',

  'rest.title': 'Pausenzeit',
  'rest.remaining': 'Verbleibende Pausenzeit',
  'rest.getReady': 'Bereit machen! ({seconds})',
  'rest.next': 'NÄCHSTES',
  'rest.increase': 'Pausenzeit um 30 Sekunden erhöhen',
  'rest.decrease': 'Pausenzeit um 30 Sekunden verringern',
  'rest.skip': 'Pause überspringen',
  'settings.defaultRestTitle': 'Standard-Pausenzeit',
  'settings.defaultRestSubtitle':
    'Gilt für Übungen, die du im Training hinzufügst, und für neue Übungen in Trainingsplänen.',
  'settings.defaultRestA11y': 'Standard-Pausenzeit, {value}',
  'settings.off': 'Aus',
  'settings.hapticsTitle': 'Haptisches Feedback',
  'settings.hapticsSubtitle':
    'Vibration bei Berührungen, abgeschlossenen Sätzen und beim Sortieren. Der Alarm am Pausenende bleibt davon unberührt.',
  'settings.restSoundTitle': 'Ton am Pausenende',
  'settings.restSoundSubtitleAndroid':
    'Piept bei 3, 2, 1 und am Ende der Pause, zusätzlich zur Vibration. Spielt in Medienlautstärke.',
  'settings.restSoundSubtitleIos':
    'Spielt den Mitteilungston am Ende der Pause, auch während die App geöffnet ist.',
  'settings.restSoundSubtitleWeb':
    'Spielt zwei Pieptöne am Ende der Pause, solange dieser Tab geöffnet ist.',
};

export const catalogs: Record<Locale, Record<MessageKey, string>> = { en, de };

export const DEFAULT_LOCALE: Locale = 'en';

export const SUPPORTED_LOCALES: Locale[] = ['en', 'de'];
