export interface RestAlarmNativeModule {
  canScheduleExactAlarms(): boolean;
  /** Opens the system "Alarms & reminders" page for Lifts; false below Android 12. */
  openExactAlarmSettings(): boolean;
  /**
   * Arms the end-of-rest vibration cue: a pulse at 3, 2 and 1 seconds left and a harder buzz
   * when the rest ends. Plays from an alarm, so it works with the phone locked and posts no
   * notification. With [sound] a beep plays on each pulse and a longer one at the end. Resolves true
   * when scheduled exactly, false when Android may defer it.
   */
  schedule(endsAtMs: number, sound: boolean): Promise<boolean>;
  /** Disarms the cue and stops it if it is playing. */
  cancel(): Promise<void>;
  /** Whether notifications are allowed for Lifts (the runtime permission on Android 13+). */
  canPostNotifications(): boolean;
  /**
   * Asks for the notification permission on Android 13+ and resolves whether notifications are
   * allowed. Below 13 it only resolves the current state. Resolves false without an activity.
   */
  requestPostNotifications(): Promise<boolean>;
  /**
   * Replaces the workout reminders with one notification per time (milliseconds since the epoch;
   * past times are ignored). The set is stored so it is armed again after a reboot. Resolves true
   * when every reminder was armed.
   */
  scheduleReminders(timesMs: number[], title: string, body: string): Promise<boolean>;
  /** Removes every workout reminder and its notification. The rest cue is not touched. */
  cancelReminders(): Promise<void>;
}
