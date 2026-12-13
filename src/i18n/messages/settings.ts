export const en = {
  'settings.defaultRestTitle': 'Default rest timer',
  'settings.defaultRestSubtitle': 'Used for exercises added during a workout and new routine rows.',
  'settings.defaultRestA11y': 'Default rest timer, {value}',
  'settings.off': 'Off',
  'settings.hapticsTitle': 'Haptic feedback',
  'settings.hapticsSubtitle':
    'Vibration when you tap, complete sets and reorder. The rest timer alert is not affected.',
  'settings.oneRmTitle': 'Estimated 1RM formula',
  'settings.oneRmSubtitle': 'Used for records, charts and stats. Average is the default.',
  'settings.oneRmAverage': 'Average',
  'settings.languageTitle': 'Language',
  'settings.languageSubtitle': 'System follows your device language.',
  'settings.languageSystem': 'System',
  'settings.languageEnglish': 'English',
  'settings.languageGerman': 'Deutsch',
  'settings.weekStartTitle': 'Week starts on',
  'settings.weekStartMonday': 'Monday',
  'settings.weekStartSunday': 'Sunday',
  'settings.restSoundTitle': 'Rest end sound',
  'settings.restSoundSubtitleAndroid':
    'Beeps at 3, 2, 1 and when your rest ends, in addition to the vibration. Plays at media volume.',
  'settings.restSoundSubtitleIos':
    'Plays the notification sound when your rest ends, also while the app is open.',
  'settings.restSoundSubtitleWeb': 'Plays two beeps when your rest ends while this tab is open.',
} as const;

export const de: Record<keyof typeof en, string> = {
  'settings.defaultRestTitle': 'Standard-Pausenzeit',
  'settings.defaultRestSubtitle':
    'Gilt für Übungen, die du im Training hinzufügst, und für neue Übungen in Trainingsplänen.',
  'settings.defaultRestA11y': 'Standard-Pausenzeit, {value}',
  'settings.off': 'Aus',
  'settings.hapticsTitle': 'Haptisches Feedback',
  'settings.hapticsSubtitle':
    'Vibration bei Berührungen, abgeschlossenen Sätzen und beim Sortieren. Der Alarm am Pausenende bleibt davon unberührt.',
  'settings.oneRmTitle': 'Formel für das geschätzte 1RM',
  'settings.oneRmSubtitle':
    'Gilt für Rekorde, Diagramme und Statistiken. Standard ist Durchschnitt.',
  'settings.oneRmAverage': 'Durchschnitt',
  'settings.languageTitle': 'Sprache',
  'settings.languageSubtitle': '„Systemsprache“ folgt der Sprache deines Geräts.',
  'settings.languageSystem': 'Systemsprache',
  'settings.languageEnglish': 'English',
  'settings.languageGerman': 'Deutsch',
  'settings.weekStartTitle': 'Woche beginnt am',
  'settings.weekStartMonday': 'Montag',
  'settings.weekStartSunday': 'Sonntag',
  'settings.restSoundTitle': 'Ton am Pausenende',
  'settings.restSoundSubtitleAndroid':
    'Piept bei 3, 2, 1 und am Ende der Pause, zusätzlich zur Vibration. Spielt in Medienlautstärke.',
  'settings.restSoundSubtitleIos':
    'Spielt den Mitteilungston am Ende der Pause, auch während die App geöffnet ist.',
  'settings.restSoundSubtitleWeb':
    'Spielt zwei Pieptöne am Ende der Pause, solange dieser Tab geöffnet ist.',
};
