# QoL and Feature Gaps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the 22 gaps found in the 2026-12-13 app survey: logger quick wins, history and routine tools, exercise-library tools, progress insights, full localisation, onboarding and workout reminders.

**Architecture:** Every new preference is a string setting read through one small hook (`usePersistedSetting`) and exposed on `SettingsContext`; per-exercise data (units, pinned notes, favourites, goals) are JSON maps in settings, so they need no schema migration and travel with backups. Rules live as pure functions in `src/workout/` and `src/utils/` with Node tests; screens and modals only wire them. Only two store methods are added (`getExerciseUsage`, `deleteCustomExercise`), each implemented in both the SQLite and IndexedDB stores and pinned by the shared contract suite.

**Tech Stack:** Expo SDK 57, React Native 0.86, TypeScript 6, `node:test` with `tsx`, `expo-sqlite` / IndexedDB, `expo-notifications` (iOS only), the local `modules/rest-alarm` Kotlin module (Android). No new npm dependencies.

**Spec:** None. The requirements come from the survey in the planning conversation and are restated in each task's **Requirement** line.

## How this plan is organised

Six phases. Each phase is its own branch off `develop` and its own PR into `develop`, and ships working software on its own. Phases 2 to 6 depend only on Task 1 (Phase 1), except where a task's **Consumes** line says otherwise. Phases can be executed as six separate runs.

| Phase | Branch | Tasks |
| :--- | :--- | :--- |
| 1. Logger quick wins | `feature/logger-quick-wins` | 1–8 |
| 2. History and routines | `feature/history-tools` | 9–15 |
| 3. Exercise library | `feature/exercise-library-tools` | 16–20 |
| 4. Progress | `feature/progress-insights` | 21–23 |
| 5. Localisation | `feature/i18n` | 24–29 |
| 6. First run and reminders | `feature/onboarding-reminders` | 30–32 |

**Phase close-out (run at the end of every phase):** add the phase's user-facing changes to `CHANGELOG.md` under `[Unreleased]`; tick or add the matching lines in `ROADMAP.md` and the feature list in `README.md`; run `npm run lint && npm run format:check && npm run typecheck && npm run typecheck:tests && npm test && npm run test:integration && npm run test:coverage`; open the PR into `develop` using `.github/pull_request_template.md`.

**Single test file:** `node --experimental-test-module-mocks --import tsx --test tests/unit/NAME.test.ts`

## Product decisions made in this plan

Change any of these before execution if you disagree; each is local to one task.

1. The rest-end sound is off by default; on Android it plays on the media stream, so it reaches headphones and follows media volume (Task 6).
2. Deleting a workout or a set no longer asks "are you sure"; it shows a 5-second Undo instead (Tasks 7, 11).
3. A custom exercise can only be deleted when no workout, routine or draft uses it (Task 20).
4. The default 1RM formula stays the Epley/Brzycki average, so no existing record changes (Task 21).
5. Strength standards keep the male reference ratios and scale them to the logged body weight; no sex setting is added (Task 22).
6. Enter-to-complete-set is web only; the native keyboard's Done key keeps its current behaviour (Task 8).
7. Android reminders need the notification permission (asked only when reminders are switched on) and the boot permission (Task 32). This reverses "Lifts no longer asks for notification permission on Android" for users who opt in.
8. Exercise names and instructions (876 records) stay English (Phase 5).
9. Onboarding is shown only on installs with no workouts and no drafts (Task 30).

## Global Constraints

- No new npm dependencies and no new Gradle dependencies. The Android build stays Firebase-free and builds from source for F-Droid; `scripts/check-android-nonfree.sh` and the `Firebase-free Android build` tests stay green. `expo-notifications` is imported only from `.ios.ts` files.
- No SQLite schema migration and no backup format bump. New data lives in the `settings` table.
- Defaults keep today's behaviour: every new setting is off or equal to the current hard-coded value until the user changes it.
- Weights are stored in kg. Unit conversion happens only at display and input edges, through `src/utils/units.ts`.
- Setting parsers never throw: a missing, corrupt or wrong-typed stored value yields the default.
- Per-item maps are serialised with sorted keys. Device-specific keys are added to `DEVICE_LOCAL_SETTING_KEYS` in `src/utils/settings.ts`.
- New user-facing strings are added to the i18n catalog in `en` and `de` and rendered with `t()`. German copy is informal ("du") and uses the terms already in the catalog: "Training" (workout), "Studio" (gym), "Übung" (exercise), "Satz" (set), "Wdh." (reps).
- Raw touchables outside `ui.tsx` carry `accessibilityLabel` and `accessibilityRole` in the tag (A11Y-06 scan). Touch targets in the logger are at least 44 px.
- Platform-specific modules follow `docs/platform-dispatch.md`: `.ios` / `.android` / `.web` variants, and a Node-safe base file.
- Motion follows Reduce Motion; new floating surfaces use the glass kit in `src/components/glass` and `sheetChrome`.
- Coverage thresholds must hold (lines 90, branches 83, functions 89), so logic goes into pure modules with tests, not into components.
- Commits use `feat:` / `fix:` / `test:` / `docs:` prefixes, lowercase, no emojis. Commits and PR text carry no AI attribution of any kind (no `Co-Authored-By`, no "Generated with" line, no mention of AI assistance).

## Review Focus

- A stored setting is corrupt JSON or the wrong type (hand-edited backup, older build): the app starts with defaults and the next save overwrites it. → Task 1 tests `parse* returns the default for garbage` and `parseRecord drops invalid entries`.
- The set stopwatch is running when the app is backgrounded for minutes, or its set or exercise is deleted: elapsed time comes from the wall clock, and nothing is written to a set that no longer exists. → Task 5 tests `elapsedSeconds` and `stopwatchTargetExists`.
- Undo is tapped after the thing it restores has changed (the exercise was removed, a second delete was requested, the tab was left): restore is a no-op or the first delete is committed, never a crash or a resurrected duplicate. → Task 7 test `restoreSetAt returns the input when the exercise is gone`; Task 11 test `a second request commits the first`.
- An exercise's unit differs from the app unit: the logger, ghost values, next target, plate calculator, exercise detail and history all show that exercise in its own unit, and the stored kg value is unchanged by a round trip. → Task 18 tests `unitForExercise` and `100 lb survives kg storage`.
- Names and notes with commas, quotes, line breaks, umlauts or regex characters: CSV export stays parseable and history search neither throws nor misses. → Task 15 test `escapes RFC 4180 fields and round-trips`; Task 9 test `search is case- and diacritic-insensitive and regex-safe`.

---

# Phase 1: Logger quick wins

### Task 1: Settings foundation and the persisted RPE column

**Requirement:** One reusable way to add a persisted setting; the "Show RPE column" toggle survives across workouts and restarts.

**Files:**
- Create: `src/workout/preferences.ts`, `src/workout/exercise-prefs.ts`, `src/context/usePersistedSetting.ts`
- Modify: `src/utils/settings.ts`, `src/utils/restore.ts:267-290`, `src/context/SettingsContext.tsx`, `src/screens/activeWorkout/useActiveWorkoutController.ts:109`
- Test: `tests/unit/preferences.test.ts`, `tests/unit/exercise-prefs.test.ts`, `tests/unit/persisted-setting.test.ts`, `tests/unit/settings.test.ts`

**Interfaces:**
- Produces, in `preferences.ts` (key constant, then parser):
  - `SHOW_RPE_COLUMN_KEY = 'show_rpe_column'`, `parseShowRpeColumn(raw: string | null): boolean` (true only for `'true'`)
  - `DEFAULT_REST_SECONDS_KEY = 'default_rest_seconds'`, `parseDefaultRestSeconds(raw): number` (integer 0–3600, otherwise 0)
  - `HAPTICS_ENABLED_KEY = 'haptics_enabled'`, `parseHapticsEnabled(raw): boolean` (false only for `'false'`)
  - `REST_SOUND_ENABLED_KEY = 'rest_sound_enabled'`, `parseRestSoundEnabled(raw): boolean` (true only for `'true'`)
  - `type OneRmFormula = 'average' | 'epley' | 'brzycki'`, `ONE_RM_FORMULA_KEY = 'one_rm_formula'`, `parseOneRmFormula(raw): OneRmFormula` (default `'average'`)
  - `type WeekStart = 'monday' | 'sunday'`, `WEEK_START_KEY = 'week_start'`, `parseWeekStart(raw): WeekStart` (default `'monday'`)
  - `type LocalePreference = 'system' | 'en' | 'de'`, `LOCALE_KEY = 'locale'`, `parseLocalePreference(raw): LocalePreference` (default `'system'`)
  - `boolSetting(value: boolean): string` (`'true'` / `'false'`)
- Produces, in `exercise-prefs.ts`:
  - `parseRecord<T>(raw: string | null | undefined, isValid: (value: unknown) => value is T): Record<string, T>`
  - `serializeRecord<T>(record: Record<string, T>): string` (keys sorted)
  - `mergeRecordsKeepingExisting(existing: string | undefined, incoming: string): string`
- Produces, in `usePersistedSetting.ts`:
  ```ts
  export interface PersistedSetting<T> {
    value: T;
    hydrate(raw: string | null): void;
    set(next: T): Promise<void>;
    /** Reads the stored value first, so entries a restore merged in since launch are kept. */
    update(change: (stored: T) => T): Promise<void>;
  }
  export function usePersistedSetting<T>(spec: {
    key: string;
    parse: (raw: string | null) => T;
    serialize: (value: T) => string;
    failureMessage: string;
  }): PersistedSetting<T>;
  ```
  On a failed write it restores the previous value, calls `notify({ title: 'Settings Error', message })` and rethrows, matching the existing setters.
- Produces, in `settings.ts`: `SETTING_MERGERS: Record<string, (existing: string | undefined, incoming: string) => string>` holding the four existing mergers; `isMergedOnRestore(key)` becomes `key in SETTING_MERGERS`. `DEVICE_LOCAL_SETTING_KEYS` gains `'locale'`, `'haptics_enabled'`, `'rest_sound_enabled'`, `'onboarding_completed'`, `'workout_reminders'`.
- Produces, on `SettingsContextType`: `showRpeColumn: boolean`, `setShowRpeColumn(show: boolean): Promise<void>`.

- [ ] Step 1: Write the tests. `preferences.test.ts`: each parser returns its default for `null`, `''`, `'garbage'`, `'{}'`; `parseDefaultRestSeconds('90') === 90`, `('3601') === 0`, `('-5') === 0`, `('12.5') === 0`; `parseOneRmFormula('epley') === 'epley'`; `parseWeekStart('sunday') === 'sunday'`. `exercise-prefs.test.ts`: `parseRecord('{"a":"kg","b":7}', isString)` → `{ a: 'kg' }`; `parseRecord('[1]', …)`, `('not json', …)`, `(null, …)` → `{}`; `serializeRecord({ b: 1, a: 2 }) === '{"a":2,"b":1}'`; `mergeRecordsKeepingExisting('{"a":1}', '{"a":2,"b":3}') === '{"a":1,"b":3}'`. `settings.test.ts`: `isMergedOnRestore('exercise_tracking_types')` true, `('unit')` false; `isDeviceLocalSetting('locale')` true. `persisted-setting.test.ts` (rntl harness, mocked `database/db` and `DialogContext`): `set(true)` writes `'true'` under the key; a rejecting `setSetting` restores the old value, notifies once and rejects; `update` applies the change to the freshly read stored value, not the in-memory one.
- [ ] Step 2: Run the four files; they fail (modules missing).
- [ ] Step 3: Implement the three new modules and the `settings.ts` changes; replace the nested ternary in `restore.ts` with a lookup in `SETTING_MERGERS`.
- [ ] Step 4: In `SettingsProvider`, add `showRpeColumn` through `usePersistedSetting`, read its key in the existing `Promise.all`, and call `hydrate` before `loading` turns false. In `useActiveWorkoutController.ts`, replace `useState(false)` at line 109 with the context value and setter.
- [ ] Step 5: Run `npm test && npm run test:integration && npm run typecheck`; all pass, including `backup-roundtrip`. Commit `feat(settings): persisted-setting hook and remembered rpe column`.

### Task 2: Default rest timer

**Requirement:** A global default rest time, applied to exercises added during a workout and to new routine rows. Routine rows that store 0 stay off.

**Files:**
- Modify: `src/workout/sets.ts`, `src/context/SettingsContext.tsx`, `src/context/workout/useWorkoutMutations.ts:131-137,383`, `src/components/RoutineEditorModal.tsx:165,200`, `src/components/SettingsModal.tsx`
- Test: `tests/unit/workout-sets.test.ts`, `tests/unit/critical-flows.test.ts`

**Interfaces:**
- Consumes: `usePersistedSetting`, `DEFAULT_REST_SECONDS_KEY`, `parseDefaultRestSeconds` (Task 1).
- Produces: `formatRestSetting(seconds: number): string` in `sets.ts`; `SettingsContextType.defaultRestSeconds: number` and `setDefaultRestSeconds(seconds: number): Promise<void>`.

- [ ] Step 1: Tests. `formatRestSetting(0) === 'Off'`, `(45) === '0:45'`, `(90) === '1:30'`, `(3600) === '60:00'`. In `critical-flows.test.ts`: with `defaultRestSeconds: 120`, an exercise added to an active workout has `restTimerSeconds === 120`; a workout started from a routine whose row stores 0 keeps 0; with the default at 0 an added exercise still has 0.
- [ ] Step 2: Run both files; the new cases fail.
- [ ] Step 3: Implement `formatRestSetting`; add the setting to the provider; read it through the existing settings ref in `useWorkoutMutations` and use it at line 383; use it for new rows in `RoutineEditorModal`.
- [ ] Step 4: Add a "Default rest timer" row to `SettingsModal` showing `formatRestSetting(defaultRestSeconds)`; tapping opens `RestTimeWheelModal` (`initialSeconds` = current value, no apply-to-all) and saves through `setDefaultRestSeconds`.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Commit `feat(logger): default rest timer setting`.

### Task 3: Haptics switch

**Requirement:** A Settings switch that turns touch haptics off. The rest-end alert (in-app countdown pulses and the Android alarm cue) is not touch feedback and stays on.

**Files:**
- Modify: `src/utils/haptics.ts`, `src/context/SettingsContext.tsx`, `src/components/SettingsModal.tsx`, `src/context/workout/useWorkoutMutations.ts:922`, `src/components/RestTimeWheelModal.tsx:99`
- Test: `tests/unit/haptics.test.ts`, `tests/unit/haptics-scan.test.ts`

**Interfaces:**
- Consumes: `HAPTICS_ENABLED_KEY`, `parseHapticsEnabled` (Task 1).
- Produces: `setHapticsEnabled(enabled: boolean): void` and `hapticsEnabled(): boolean` in `haptics.ts`; `bestEffortHaptic` returns without calling `run` when disabled. `SettingsContextType.hapticsEnabled`, `setHapticsEnabled(enabled): Promise<void>`; the provider mirrors the value into the module on hydrate and on change.

- [ ] Step 1: Tests. `haptics.test.ts`: `run` is called once when enabled and zero times after `setHapticsEnabled(false)`; a throwing or rejecting `run` is still swallowed; `afterEach` re-enables. `haptics-scan.test.ts` (same file walk as `accessibility-touchable-scan.test.ts`): every `Haptics.impactAsync|notificationAsync|selectionAsync(` call in `src/` sits inside a `bestEffortHaptic(` call, except in `src/context/workout/useRestTimerEngine.ts`.
- [ ] Step 2: Run; the scan fails on `useWorkoutMutations.ts` and `RestTimeWheelModal.tsx`.
- [ ] Step 3: Implement the module flag; wrap the two direct calls in `bestEffortHaptic`.
- [ ] Step 4: Add the setting to the provider and a "Haptic feedback" switch to `SettingsModal`, hidden on web.
- [ ] Step 5: Run `npm test && npm run typecheck`; pass. Commit `feat(settings): haptic feedback switch`.

### Task 4: Pinned exercise notes

**Requirement:** A note per exercise (seat height, pin position, cues) that appears every time the exercise is logged, separate from the per-session note.

**Files:**
- Create: `src/components/PinnedNoteModal.tsx`
- Modify: `src/workout/exercise-prefs.ts`, `src/utils/settings.ts`, `src/context/SettingsContext.tsx`, `src/components/ActiveExerciseCard.tsx`, `src/screens/activeWorkout/ExerciseStream.tsx`, `src/screens/activeWorkout/ExerciseOptionsMenu.tsx`, `src/components/ExerciseDetailModal.tsx`
- Test: `tests/unit/exercise-prefs.test.ts`, `tests/unit/active-workout-components.test.ts`, `tests/unit/active-workout-memoization.test.ts`

**Interfaces:**
- Produces, in `exercise-prefs.ts`: `EXERCISE_STICKY_NOTES_KEY = 'exercise_sticky_notes'`, `MAX_STICKY_NOTE_LENGTH = 500`, `type StickyNotes = Record<string, string>`, `parseStickyNotes(raw): StickyNotes`, `withStickyNote(notes: StickyNotes, exerciseId: string, text: string): StickyNotes` (trims, cuts at 500, and removes the entry when the result is empty).
- Produces: `SETTING_MERGERS[EXERCISE_STICKY_NOTES_KEY] = mergeRecordsKeepingExisting`; `SettingsContextType.stickyNotes: StickyNotes`, `setStickyNote(exerciseId: string, text: string): Promise<void>`; `ActiveExerciseCardProps.stickyNote?: string`.

- [ ] Step 1: Tests. `withStickyNote({}, 'a', '  seat 4  ')` → `{ a: 'seat 4' }`; `withStickyNote({ a: 'x' }, 'a', '   ')` → `{}`; a 600-character text is stored with length 500; `parseStickyNotes('{"a":"x","b":5}')` → `{ a: 'x' }`. Component: a card with `stickyNote="seat 4"` renders that text with the accessibility label `Pinned note: seat 4`; a card without it renders no pinned row. Memoization: changing only `stickyNote` re-renders the card.
- [ ] Step 2: Run the three files; new cases fail.
- [ ] Step 3: Implement the helpers, merger registration and provider value.
- [ ] Step 4: Render the pinned row above the session note in `ActiveExerciseCard` (add `stickyNote` to its props comparison); pass `stickyNotes[exercise.exerciseId]` from `ExerciseStream`; add "Pinned note" to `ExerciseOptionsMenu`, opening `PinnedNoteModal` (multiline input, Save, Clear); show and edit the same note in `ExerciseDetailModal`.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Commit `feat(logger): pinned exercise notes`.

### Task 5: Stopwatch for timed sets

**Requirement:** For exercises tracked by time or by distance and time, a start/stop button on each open set that counts up and fills in the duration.

**Files:**
- Create: `src/workout/set-stopwatch.ts`
- Modify: `src/components/ActiveSetRow.tsx`, `src/components/ActiveExerciseCard.tsx`, `src/screens/activeWorkout/ExerciseStream.tsx`, `src/screens/activeWorkout/useActiveWorkoutController.ts`
- Test: `tests/unit/set-stopwatch.test.ts`, `tests/unit/active-workout-components.test.ts`

**Interfaces:**
- Produces, in `set-stopwatch.ts`:
  ```ts
  export interface SetStopwatch { exerciseId: string; setId: string; startedAt: number }
  export function elapsedSeconds(stopwatch: SetStopwatch, now: number): number; // whole seconds, never negative
  export function stopwatchTargetExists(stopwatch: SetStopwatch, exercises: ActiveExercise[]): boolean;
  ```
- Produces: `ActiveSetRowProps.stopwatchStartedAt?: number` and `onToggleStopwatch: (exerciseId: string, setId: string) => void` (threaded through the card and stream). `exerciseId` here is the active-exercise instance id, as in the other row callbacks.
- Behaviour: one stopwatch at a time, held in controller state. Stopping writes `durationSeconds = max(1, elapsed)` through `updateSet` and does not complete the set. Starting a second stopwatch stops and writes the first. If the target set no longer exists, the stopwatch is cleared without writing. The stopwatch is not saved in the draft: after an app kill the set is simply unchanged.

- [ ] Step 1: Tests. `elapsedSeconds({ …, startedAt: 1_000 }, 61_999) === 60`; `now` before `startedAt` → 0; `stopwatchTargetExists` is true for a present set, false after the set is removed, false after the exercise is removed. Component: a duration row that is not completed shows a button labelled `Start timer for set 1`; with `stopwatchStartedAt` set it is labelled `Stop timer for set 1`; pressing calls `onToggleStopwatch` with the exercise and set ids; a completed row and a weight × reps row show no timer button.
- [ ] Step 2: Run; fails (module and props missing).
- [ ] Step 3: Implement `set-stopwatch.ts`; add the button (44 px, Play / Square glyph) next to `DurationInput`, and show the live `formatSetDuration(elapsed)` in `colors.live` while running, refreshed once a second.
- [ ] Step 4: Hold `activeStopwatch` in the controller with the behaviour above; add the two props to `areRowPropsEqual` and the card's comparison.
- [ ] Step 5: Run `npm test && npm run typecheck`; pass. Commit `feat(logger): stopwatch for timed sets`.

### Task 6: Audible rest-end cue

**Requirement:** An optional sound when rest ends, on Android, iOS and web, off by default.

**Files:**
- Create: `src/utils/restSound.ts`, `src/utils/restSound.web.ts`
- Modify: `modules/rest-alarm/RestAlarm.types.ts`, `modules/rest-alarm/android/src/main/java/expo/modules/restalarm/RestAlarm.kt`, `RestAlarmModule.kt`, `RestAlarmReceiver.kt`, `src/utils/restNotificationsAndroid.ts`, `src/utils/restNotifications{,.ios,.web,.android}.ts`, `src/utils/restTimer.ts`, `src/context/workout/useRestTimerEngine.ts`, `src/context/SettingsContext.tsx`, `src/components/SettingsModal.tsx`, `docs/platform-dispatch.md`
- Test: `tests/unit/rest-sound.test.ts`, `tests/unit/rest-alarm-android.test.ts`, `tests/unit/rest-notifications.test.ts`, `tests/unit/rest-timer.test.ts`

**Interfaces:**
- Consumes: `REST_SOUND_ENABLED_KEY`, `parseRestSoundEnabled` (Task 1).
- Produces: `SettingsContextType.restSoundEnabled`, `setRestSoundEnabled(enabled): Promise<void>`.
- Produces: `scheduleRestNotification(endsAtMs: number, exerciseName?: string, options?: { sound: boolean }): Promise<string | null>` on every platform variant.
- Produces: `RestAlarmNativeModule.schedule(endsAtMs: number, sound: boolean): Promise<boolean>`; Kotlin `RestAlarm.schedule(context, endsAtMillis, sound)` passes the flag as an intent extra to `playCue`.
- Produces, in `restSound.web.ts`: `restEndToneSchedule(): { atMs: number; frequencyHz: number; durationMs: number }[]` returning `[{ atMs: 0, frequencyHz: 880, durationMs: 150 }, { atMs: 250, frequencyHz: 880, durationMs: 150 }]`, and `playRestEndTone(): void` (Web Audio oscillator; never throws). The base `restSound.ts` exports a no-op `playRestEndTone`.
- Platform behaviour: **Android** plays `ToneGenerator(AudioManager.STREAM_MUSIC, 80)` with `TONE_PROP_BEEP` on each 3-2-1 pulse and `TONE_PROP_BEEP2` at zero, released when the pulses finish. **iOS**: when the setting is on, the rest notification is scheduled at rest start instead of on backgrounding (the handler already allows sound in the foreground), and cancelled when the rest is skipped. **Web**: the engine calls `playRestEndTone()` when a rest reaches zero in the foreground.

- [ ] Step 1: Tests. `rest-sound.test.ts`: `restEndToneSchedule()` deep-equals the two entries above; `playRestEndTone()` does not throw when `AudioContext` is undefined. `rest-alarm-android.test.ts`: `scheduleRestNotification(endsAt, 'Bench', { sound: true })` calls native `schedule(endsAt, true)`, and without options calls `schedule(endsAt, false)`; update the Kotlin/TypeScript signature-parity case to the two-argument form. `rest-timer.test.ts`: `restAlarmForAppState` with the new `alwaysArmed: true` option never returns `cancel` on foregrounding. `rest-notifications.test.ts`: the iOS path sets `sound: true` on the notification content only when the option is on.
- [ ] Step 2: Run the four files; the new cases fail.
- [ ] Step 3: Implement the TypeScript side: options parameter, `alwaysArmed`, the web tone, and the engine reading `restSoundEnabled` from settings.
- [ ] Step 4: Implement the Kotlin side and add the "Rest end sound" switch to `SettingsModal`. Add the `restSound` family to `docs/platform-dispatch.md`.
- [ ] Step 5: Run `npm test && npm run typecheck`, then `scripts/check-android-nonfree.sh`; pass. On a device: with the switch on, a 10-second rest beeps at 3, 2, 1 and 0 with the phone locked and music playing; with it off there is vibration only. Commit `feat(rest): optional rest-end sound`.

### Task 7: Undo for deleted sets

**Requirement:** Deleting a set (swipe or menu) shows a 5-second Undo that puts it back in place.

**Files:**
- Create: `src/components/UndoToast.tsx`
- Modify: `src/workout/sets.ts`, `src/context/workout/useWorkoutMutations.ts:684-710`, `src/context/WorkoutContext.tsx`, `src/screens/activeWorkout/useActiveWorkoutController.ts`, `src/screens/ActiveWorkoutScreen.tsx`
- Test: `tests/unit/workout-sets.test.ts`, `tests/unit/undo-toast.test.ts`

**Interfaces:**
- Produces, in `sets.ts`:
  ```ts
  export interface RemovedSet { activeExerciseId: string; set: WorkoutSet; index: number }
  export function removeSetAt(exercises: ActiveExercise[], activeExerciseId: string, setId: string): { exercises: ActiveExercise[]; removed: RemovedSet | null };
  export function restoreSetAt(exercises: ActiveExercise[], removed: RemovedSet): ActiveExercise[];
  ```
  Both renumber `setNumber` from 1. `restoreSetAt` returns its input array unchanged when the exercise is gone or a set with that id already exists, and clamps `index` to the current length.
- Produces: `WorkoutMutations.removeSet(activeExerciseId, setId): RemovedSet | null` and `restoreSet(removed: RemovedSet): void`.
- Produces: `UndoToast` with props `{ visible: boolean; message: string; actionLabel?: string; durationMs?: number; onUndo: () => void; onExpire: () => void }`; `durationMs` defaults to 5000; the container has `accessibilityLiveRegion="polite"`.

- [ ] Step 1: Tests. Removing the middle of three sets leaves set numbers 1, 2 and returns `index: 1`; restoring gives the original id order and numbers 1, 2, 3; `restoreSetAt` after the exercise was removed returns the same array reference; restoring with `index: 9` appends; restoring twice does not duplicate. `undo-toast.test.ts` (`mock.timers`): `onExpire` fires once after 5000 ms; pressing Undo calls `onUndo` and `onExpire` never fires; changing `message` while visible restarts the timer.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement the two pure functions and use them in `removeSet` / `restoreSet`.
- [ ] Step 4: Build `UndoToast` (glass capsule above the rest overlay) and show `Set {n} deleted` from the controller; a second delete while one is pending replaces the pending undo.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Commit `feat(logger): undo for deleted sets`.

### Task 8: Web keyboard: Enter moves on and completes the set

**Requirement:** On web, Enter in a set field moves to the next field, and Enter in the last field completes the set.

**Files:**
- Modify: `src/screens/activeWorkout/activeWorkoutLogic.ts`, `src/components/WeightInput.tsx`, `src/components/RepsInput.tsx`, `src/components/TrackedValueInput.tsx`, `src/components/ActiveSetRow.tsx`
- Test: `tests/unit/active-workout-logic.test.ts`, `tests/unit/active-workout-components.test.ts`

**Interfaces:**
- Produces: `type SetField = 'weight' | 'reps' | 'distance' | 'duration'` and `nextSubmitAction(field: SetField, trackingType: TrackingType, isCompleted: boolean): 'focus-next' | 'complete' | 'none'` in `activeWorkoutLogic.ts`.
- Produces: optional `onSubmit?: () => void` on `WeightInput`, `RepsInput`, `DurationInput` and `DistanceInput`, called after the pending debounced value has been committed.

- [ ] Step 1: Tests. `nextSubmitAction('weight', 'weight_reps', false) === 'focus-next'`; `('reps', 'weight_reps', false) === 'complete'`; `('reps', 'weight_reps', true) === 'none'`; `('reps', 'bodyweight_reps', false) === 'complete'`; `('weight', 'weighted_bodyweight', false) === 'focus-next'`; `('duration', 'duration', false) === 'complete'`; `('distance', 'distance_duration', false) === 'focus-next'`; `('duration', 'distance_duration', false) === 'complete'`. Component: typing `100` and submitting before the 250 ms debounce calls the commit with 100 first and `onSubmit` second.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement `nextSubmitAction` and the `onSubmit` prop (flush the debounce, then call).
- [ ] Step 4: In `ActiveSetRow`, pass `onSubmit` only when `Platform.OS === 'web'`: focus the next input, or call `onToggleSet`.
- [ ] Step 5: Run `npm test && npm run typecheck`; pass. Run the Phase close-out. Commit `feat(web): enter key advances and completes sets`.

---

# Phase 2: History and routines

### Task 9: History search

**Requirement:** A search field on History that matches workout names, exercise names and notes.

**Files:**
- Modify: `src/screens/history/historyLogic.ts`, `src/screens/history/useHistoryController.ts`, `src/screens/HistoryScreen.tsx`, `src/screens/historyStyles.ts`, `src/utils/search.ts` (export the existing text normaliser if it is private)
- Test: `tests/unit/history-logic.test.ts`

**Interfaces:**
- Produces: `filterHistory(history: WorkoutHistorySummary[], filter: { gymId: string | null; query: string }): WorkoutHistorySummary[]`, replacing the call to `filterHistoryByGym`. The query is split on whitespace; every token must appear in the lower-cased, diacritic-stripped text of `name`, `exerciseNames` and `notes`. An empty or blank query applies the gym filter only.

- [ ] Step 1: Tests. `bench` matches a workout whose `exerciseNames` contains `Bench Press`; `push bench` needs both tokens; `uber` matches the name `Über Push`; `BENCH` matches; a note match counts; a blank query returns the gym-filtered items in the same order; the query `a+b(` returns `[]` without throwing; the gym filter and query combine.
- [ ] Step 2: Run `history-logic.test.ts`; fails.
- [ ] Step 3: Implement `filterHistory`.
- [ ] Step 4: Add `search: { query, onChangeQuery, onClear }` to the controller; render the field under the header with the same look as the Exercises search; the header totals and the empty state (`No workouts match "{query}"`) follow the filtered list.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Commit `feat(history): search workouts`.

### Task 10: History calendar

**Requirement:** A month calendar on History showing training days; tapping a day filters the list to it.

**Files:**
- Create: `src/screens/history/calendarLogic.ts`, `src/screens/history/HistoryCalendar.tsx`
- Modify: `src/screens/history/useHistoryController.ts`, `src/screens/HistoryScreen.tsx`, `src/screens/history/historyLogic.ts`
- Test: `tests/unit/history-calendar.test.ts`

**Interfaces:**
- Consumes: `WeekStart` (Task 1; `'monday'` until Task 25 adds the setting), `toDateKey` from `src/workout/body-weight.ts`.
- Produces:
  ```ts
  export interface CalendarDay { dateKey: string; day: number; inMonth: boolean; isToday: boolean; workoutIds: string[] }
  export function buildMonthGrid(year: number, monthIndex: number, history: WorkoutHistorySummary[], weekStart: WeekStart, now: Date): CalendarDay[][];
  export function shiftMonth(year: number, monthIndex: number, delta: number): { year: number; monthIndex: number };
  export function weekdayOrder(weekStart: WeekStart): number[]; // getDay() values, first column first
  ```
- Produces: `filterHistory`'s filter gains `dateKey?: string | null` (local day of `startTime`).
- UI: a `SegmentedControl` (`List` | `Calendar`) in the header; in calendar mode the grid sits above the list; days with workouts show an Arc bead (and the count when above 1); tapping a day sets the date filter, tapping it again clears it.

- [ ] Step 1: Tests. `buildMonthGrid(2026, 11, history, 'monday', new Date(2026, 11, 13))` has 5 rows of 7; `[0][0]` is `{ dateKey: '2026-11-30', inMonth: false }`; `[0][1].dateKey === '2026-12-01'`; only `2026-12-13` has `isToday`; a workout starting at local `2026-12-12T23:30` lands on `2026-12-12`; two workouts on one day give `workoutIds.length === 2`. February 2027 has 4 rows with `'monday'` and 5 rows with `'sunday'`, where `[0][0].dateKey === '2027-01-31'`. `shiftMonth(2026, 11, 1)` → `{ year: 2027, monthIndex: 0 }`; `shiftMonth(2027, 0, -1)` → `{ year: 2026, monthIndex: 11 }`. `weekdayOrder('sunday')` → `[0,1,2,3,4,5,6]`; `('monday')` → `[1,2,3,4,5,6,0]`. `filterHistory` with `dateKey: '2026-12-12'` keeps only that day.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement `calendarLogic.ts` and the `dateKey` filter.
- [ ] Step 4: Build `HistoryCalendar` and wire the mode and date filter into the controller and screen.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Commit `feat(history): month calendar`.

### Task 11: Undo for deleted workouts

**Requirement:** Deleting a workout hides it at once and shows a 5-second Undo; the delete is written when the toast expires.

**Files:**
- Create: `src/screens/history/pendingDelete.ts`
- Modify: `src/screens/history/useHistoryController.ts:91-108`, `src/screens/HistoryScreen.tsx`
- Test: `tests/unit/history-pending-delete.test.ts`

**Interfaces:**
- Consumes: `UndoToast` (Task 7).
- Produces:
  ```ts
  export interface PendingDelete { id: string | null }
  export type PendingDeleteAction = { type: 'request'; id: string } | { type: 'undo' } | { type: 'expire' } | { type: 'flush' };
  export function reducePendingDelete(state: PendingDelete, action: PendingDeleteAction): { state: PendingDelete; commitId: string | null };
  export function withoutPending<T extends { id: string }>(items: T[], pendingId: string | null): T[];
  ```
- Behaviour: `request` while another id is pending commits the earlier id. `flush` (History tab hidden, app backgrounded, controller unmounted) commits the pending id. A failed commit reloads the list and notifies `Failed to delete workout.`

- [ ] Step 1: Tests. `request a` → pending `a`, `commitId: null`; `undo` → pending `null`, `commitId: null`; `expire` → `commitId: 'a'`; `request b` while `a` is pending → pending `b`, `commitId: 'a'`; `flush` with nothing pending → `commitId: null`; `withoutPending` removes only the pending item and returns the same array reference when nothing is pending.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement `pendingDelete.ts`.
- [ ] Step 4: Replace the confirm dialog in `handleDelete` with the reducer, render `UndoToast` (`Workout deleted`), and flush on `AppState` background and unmount.
- [ ] Step 5: Run `npm test && npm run typecheck`; pass. Commit `feat(history): undo for deleted workouts`.

### Task 12: Save a workout as a routine

**Requirement:** "Save as Routine" on a past workout opens the routine editor prefilled from it.

**Files:**
- Create: `src/workout/routine-from-workout.ts`
- Modify: `src/screens/history/useHistoryController.ts:218-232`, `src/screens/HistoryScreen.tsx`, `src/components/RoutineEditorModal.tsx`
- Test: `tests/unit/routine-from-workout.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface RoutineExerciseInput { exerciseId: string; targetSets: number; targetReps: string; restTimerSeconds: number; supersetId?: string }
  export function routineExercisesFromWorkout(workout: Workout): RoutineExerciseInput[];
  ```
  `targetSets` is the number of non-warmup sets, at least 1. `targetReps` is the exercise's target (via `resolveHistoricalTargetReps`), otherwise the most common reps among its non-warmup sets (ties go to the higher number), otherwise `'10'`. `restTimerSeconds` and `supersetId` are copied. Order is kept.
- Produces: `RoutineEditorModal` prop `initialDraft?: { name: string; exercises: (RoutineExerciseInput & { exercise: Exercise })[] }`, used only when no routine is being edited; saving uses the modal's existing save path.

- [ ] Step 1: Tests. Three working sets and one warmup → `targetSets: 3`; only warmups → 1; no sets → 1; a target of `8-12` is kept; no target with reps 8, 8, 6 → `'8'`; no target and no reps → `'10'`; superset ids and exercise order are preserved; the same exercise twice yields two rows.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement `routineExercisesFromWorkout`.
- [ ] Step 4: Add the `Save as Routine` action (icon `ListPlus`) between Perform Again and Delete; it loads the detail and opens `RoutineEditorModal` with `initialDraft` (name = workout name).
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Commit `feat(history): save a workout as a routine`.

### Task 13: Update the routine from a finished workout

**Requirement:** When a finished workout's structure differs from its routine, the summary offers to update the routine.

**Files:**
- Modify: `src/workout/routine-from-workout.ts`, `src/components/WorkoutSummaryModal.tsx`
- Test: `tests/unit/routine-from-workout.test.ts`, `tests/unit/workout-screen-components.test.ts`

**Interfaces:**
- Consumes: `RoutineExerciseInput`, `routineExercisesFromWorkout` (Task 12); `getRoutineById`, `saveRoutine` from `src/database/db`.
- Produces:
  ```ts
  export function routineDiffersFromWorkout(routine: Routine, workout: Workout): boolean;
  export function applyWorkoutToRoutine(routine: Routine, workout: Workout): RoutineExerciseInput[];
  ```
  The comparison covers the ordered exercise ids, the non-warmup set count at each position and the superset grouping; weights, reps, notes and warmups are ignored. `applyWorkoutToRoutine` keeps the routine's `targetReps` and `restTimerSeconds` for exercises that still exist (matched by exercise id and occurrence), takes set counts and order from the workout, and uses `routineExercisesFromWorkout` values for new exercises.

- [ ] Step 1: Tests. Identical structure → false; an added exercise → true; one working set fewer → true; reordered → true; only weights differ → false; an extra warmup → false. Apply: an existing exercise keeps `8-12` and 120 s while its `targetSets` becomes 4; a removed exercise is dropped; a new one gets its workout-derived values; an exercise that appears twice is matched by occurrence. Component: the summary shows `Update routine` only when the workout has a `routineId`, the routine exists and they differ; pressing it calls `saveRoutine` with the routine's name, folder, notes and id, then shows `Routine updated`.
- [ ] Step 2: Run both files; new cases fail.
- [ ] Step 3: Implement the two functions.
- [ ] Step 4: Add the "You changed this workout" card to `WorkoutSummaryModal`, loading the routine when the modal opens; a save failure notifies and leaves the button in place.
- [ ] Step 5: Run `npm test && npm run typecheck`; pass. Commit `feat(logger): offer to update the routine after a changed workout`.

### Task 14: Share a workout summary

**Requirement:** Share a finished workout as text from the summary and from History.

**Files:**
- Create: `src/workout/share-text.ts`, `src/utils/shareText.ts`, `src/utils/shareText.web.ts`
- Modify: `src/components/WorkoutSummaryModal.tsx`, `src/screens/history/useHistoryController.ts`, `docs/platform-dispatch.md`
- Test: `tests/unit/share-text.test.ts`

**Interfaces:**
- Produces: `formatWorkoutShareText(workout: Workout, unit: WeightUnit, dateLabel: string): string`. Layout: line 1 `{name} · {dateLabel}`; line 2 `{formatDuration(durationSeconds)} · {volume} {unit} · {n} sets`; a blank line; then per exercise with at least one completed set, its name followed by one indented line per completed set from `formatTrackedSet`, warmups prefixed `W `; a blank line; `Logged with Lifts`. Exercises without completed sets are omitted. Volume is rounded to a whole number.
- Produces: `shareText(text: string): Promise<'shared' | 'copied' | 'unavailable'>`. Native: `Share.share({ message })` from `react-native`. Web: `navigator.share` when present, otherwise `navigator.clipboard.writeText` → `'copied'`, otherwise `'unavailable'`. A dismissed share sheet resolves `'shared'` and never rejects.

- [ ] Step 1: Tests. For a fixture (Push Day, 3120 s, bench 100 kg × 5 twice plus a 60 kg × 8 warmup, an untouched exercise, a 60-second plank) assert the full text in kg, and in lb that the bench lines read `220.5 lb × 5`; the untouched exercise is absent; the plank line uses the time format. Web `shareText`: only clipboard present → `'copied'` and the text was written; neither present → `'unavailable'`; a rejecting `navigator.share` with `AbortError` → `'shared'`.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement both modules; add the `shareText` family to `docs/platform-dispatch.md`.
- [ ] Step 4: Add a Share button to the summary header and a `Share` action to the History sheet; `'copied'` notifies `Copied to clipboard`.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Commit `feat(share): share a workout as text`.

### Task 15: CSV export

**Requirement:** Export every completed set as a CSV file that spreadsheets and Lifts' own importer can read.

**Files:**
- Create: `src/utils/csvExport.ts`, `src/utils/saveTextFile.ts`, `src/utils/saveTextFile.native.ts`, `src/utils/saveTextFile.web.ts`
- Modify: `src/screens/analytics/DataTransferSection.tsx`, `src/hooks/useBackupTransfer.ts`, `docs/platform-dispatch.md`
- Test: `tests/unit/csv-export.test.ts`, `tests/integration/csv-import.test.ts`

**Interfaces:**
- Produces: `CSV_EXPORT_HEADER = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Weight Unit,Reps,RPE,Distance,Distance Unit,Seconds,Notes,Workout Notes'` (the Strong column set, which `detectFormat` already recognises) and `buildWorkoutsCsv(workouts: Workout[], unit: WeightUnit): string`. One row per completed set, newest workout first, CRLF line ends, no byte-order mark. Fields containing a comma, a quote or a line break are quoted, with quotes doubled. `Date` and `Duration` use the exact forms the Strong path in `src/utils/importer/csv-parser.ts` parses; read that path first. Set types use the markers that path already reads; if it reads none, export set numbers only and say so in the changelog.
- Produces: `saveTextFile(filename: string, mimeType: string, contents: string): Promise<void>` (web: anchor download; native: write to the cache directory and open the share sheet, as `src/utils/export.ts` does today).

- [ ] Step 1: Tests. Zero workouts → the header line only. The exercise name `Bench, "Paused"` is written as `"Bench, ""Paused"""`; a note with a line break stays inside one quoted field. With `'lb'`, a 100 kg set has `Weight` 220.5 and `Weight Unit` lbs. Uncompleted sets and workouts without `endTime` are skipped. `detectFormat` on the header returns `'strong'`. Round trip in `csv-import.test.ts`: `parseWorkoutCsv(buildWorkoutsCsv(fixture, 'kg'))` gives the same workout names, start times to the minute, exercise names, weights, reps and durations, including a name with an umlaut.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement `csvExport.ts` and `saveTextFile` (add the family to `docs/platform-dispatch.md`).
- [ ] Step 4: Add an `Export CSV` row (`Spreadsheet of every set`) to `DataTransferSection`; it reads `readSnapshot().workouts` and saves `lifts-workouts-YYYY-MM-DD.csv` with type `text/csv`.
- [ ] Step 5: Run `npm test && npm run test:integration && npm run typecheck`; pass. Run the Phase close-out. Commit `feat(data): csv export`.

---

# Phase 3: Exercise library

### Task 16: Exercise usage and recents in the picker

**Requirement:** With an empty search, the exercise picker and the Exercises tab list recently used exercises first.

**Files:**
- Create: `src/utils/exercise-sections.ts`
- Modify: `src/database/contract.ts`, `src/database/nativeStore.ts`, `src/database/webStore.ts`, `src/database/db.native.ts`, `src/database/db.web.ts`, `src/components/ExercisePickerModal.tsx`, `src/screens/ExercisesScreen.tsx`, `tests/helpers/storeContract.ts`
- Test: `tests/unit/exercise-sections.test.ts`, `tests/integration/store-contract.test.ts`

**Interfaces:**
- Produces, on `Store` and both `db.*` facades: `getExerciseUsage(): Promise<Record<string, { count: number; lastUsedAt: string }>>`. `count` is the number of completed workouts with at least one completed set of the exercise; `lastUsedAt` is the latest such workout's `startTime`. Drafts are not counted.
- Produces:
  ```ts
  export type ExerciseUsage = Record<string, { count: number; lastUsedAt: string }>;
  export interface PickerSections { favourites: Exercise[]; recent: Exercise[]; rest: Exercise[] }
  export function buildPickerSections(exercises: Exercise[], usage: ExerciseUsage, favouriteIds: string[], recentLimit?: number): PickerSections; // recentLimit defaults to 8
  export type PickerRow = { type: 'header'; key: string; title: string } | { type: 'exercise'; key: string; exercise: Exercise };
  export function toPickerRows(sections: PickerSections, titles: { favourites: string; recent: string; rest: string }): PickerRow[];
  ```
  `recent` is ordered by `lastUsedAt`, newest first, and excludes favourites; `rest` keeps the input order and excludes both. Empty sections produce no header; when only `rest` has items there are no headers at all.

- [ ] Step 1: Tests. Contract scenario (runs on both stores): two completed workouts with exercise A and a draft with exercise B → `{ [A]: { count: 2, lastUsedAt: <later startTime> } }` and no entry for B; a workout whose only set of A is not completed does not count. Sections: ordering by `lastUsedAt`; favourites are excluded from `recent` and `rest`; the limit of 8 applies; empty usage gives `recent: []`; `toPickerRows` with only `rest` returns exercise rows and no header.
- [ ] Step 2: Run both; fails.
- [ ] Step 3: Implement the store method (one grouped query on native; one pass over workouts on web) and `exercise-sections.ts`.
- [ ] Step 4: In the picker and the Exercises screen, when the query is empty, load usage once per open and render `toPickerRows` in the existing `FlatList` (pass `[]` for favourites until Task 17); keep `EXERCISE_LIST_PERFORMANCE_PROPS`. With a query, the list is unchanged.
- [ ] Step 5: Run `npm test && npm run test:integration && npm run typecheck`; pass. Commit `feat(exercises): recently used exercises first`.

### Task 17: Favourite exercises

**Requirement:** Star an exercise; favourites lead the picker and the Exercises tab.

**Files:**
- Modify: `src/workout/exercise-prefs.ts`, `src/utils/settings.ts`, `src/context/SettingsContext.tsx`, `src/components/ExerciseDetailModal.tsx`, `src/components/ExerciseListRow.tsx`, `src/components/ExercisePickerModal.tsx`, `src/screens/ExercisesScreen.tsx`
- Test: `tests/unit/exercise-prefs.test.ts`, `tests/unit/exercise-ui.test.ts`

**Interfaces:**
- Consumes: `buildPickerSections` (Task 16).
- Produces: `FAVORITE_EXERCISES_KEY = 'favorite_exercises'`, `parseFavourites(raw): string[]` (strings only, duplicates removed, order kept), `toggleFavourite(ids: string[], exerciseId: string): string[]`, `mergeFavourites(existing: string | undefined, incoming: string): string` (existing order, then new ids); registered in `SETTING_MERGERS`.
- Produces: `SettingsContextType.favouriteExerciseIds: string[]`, `toggleFavouriteExercise(exerciseId: string): Promise<void>`; `ExerciseListRow` prop `favourite?: boolean`.

- [ ] Step 1: Tests. `parseFavourites('["a","a",3,"b"]')` → `['a','b']`; `parseFavourites('{}')` → `[]`; toggling adds at the end and removes; `mergeFavourites('["a"]', '["b","a"]') === '["a","b"]'`. Row: with `favourite` the row's accessibility label ends with `, favourite`.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement the helpers, merger and provider value.
- [ ] Step 4: Add a star toggle to the `ExerciseDetailModal` header (`Add to favourites` / `Remove from favourites`), the star mark on rows, and pass `favouriteExerciseIds` to `buildPickerSections`.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Commit `feat(exercises): favourites`.

### Task 18: Per-exercise weight unit

**Requirement:** Log a single exercise in kg or lb regardless of the app unit.

**Files:**
- Modify: `src/workout/exercise-prefs.ts`, `src/utils/settings.ts`, `src/context/SettingsContext.tsx`, `src/screens/activeWorkout/ExerciseStream.tsx:126`, `src/screens/activeWorkout/ExerciseOptionsMenu.tsx`, `src/screens/activeWorkout/useActiveWorkoutController.ts` (plate calculator, warm-up and quick warm-up units), `src/components/ExerciseDetailModal.tsx`, `src/screens/history/HistoryCard.tsx`, `src/components/WorkoutEditModal.tsx`
- Test: `tests/unit/exercise-prefs.test.ts`, `tests/unit/units.test.ts`, `tests/unit/active-workout-components.test.ts`, `tests/unit/history-card.test.ts`

**Interfaces:**
- Produces: `EXERCISE_UNITS_KEY = 'exercise_units'`, `type ExerciseUnits = Record<string, WeightUnit>`, `parseExerciseUnits(raw): ExerciseUnits`, `unitForExercise(exerciseId: string, units: ExerciseUnits, appUnit: WeightUnit): WeightUnit`; registered in `SETTING_MERGERS` with `mergeRecordsKeepingExisting`.
- Produces: `SettingsContextType.exerciseUnits: ExerciseUnits`, `setExerciseUnit(exerciseId: string, unit: WeightUnit | null): Promise<void>` (`null` removes the override, so the exercise follows the app unit again).
- Scope: the override applies wherever one exercise's weights are shown or typed (logger rows, ghost values, next target, plate and warm-up calculators opened from that exercise, exercise detail, history card lines, workout edit). Workout totals, charts, shared text and CSV stay in the app unit.

- [ ] Step 1: Tests. `unitForExercise('a', { a: 'lb' }, 'kg') === 'lb'`; with no entry it returns the app unit; `parseExerciseUnits('{"a":"lb","b":"stone"}')` → `{ a: 'lb' }`. `units.test.ts`: `kgToDisplay(displayToKg(100, 'lb'), 'lb') === 100`, and the same for 45, 2.5 and 315. Component: with app unit kg and an override of lb, the card's weight column label reads `lb` and a stored 45.3592 kg shows as `100`; the history card prints that exercise's sets in lb while the workout volume stays in kg.
- [ ] Step 2: Run the four files; new cases fail.
- [ ] Step 3: Implement the helpers, merger and provider value.
- [ ] Step 4: Resolve the unit per exercise at each site listed above, and add `Weight unit · {unit}` to `ExerciseOptionsMenu` and the detail modal, opening an `ActionSheet` with `App default`, `kg`, `lb`.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Commit `feat(exercises): per-exercise weight unit`.

### Task 19: Custom bars in the plate calculator

**Requirement:** Add your own bars (trap bar, EZ bar) to the plate calculator.

**Files:**
- Modify: `src/workout/barbell.ts`, `src/context/SettingsContext.tsx`, `src/components/PlateCalculatorModal.tsx:53-55`
- Test: `tests/unit/barbell.test.ts` (new), `tests/unit/sheet-chrome.test.ts` only if it asserts the modal's bar chips

**Interfaces:**
- Produces, in `barbell.ts`:
  ```ts
  export const CUSTOM_BARS_KEY = 'custom_bars';
  export const MAX_CUSTOM_BARS = 12;
  export interface CustomBar { id: string; name: string; weightKg: number }
  export const STANDARD_BARS: Record<WeightUnit, number[]>; // { kg: [20, 15, 10], lb: [45, 35, 15] }, moved from the modal
  export function parseCustomBars(raw: string | null): CustomBar[];
  export function addCustomBar(bars: CustomBar[], bar: CustomBar): CustomBar[]; // unchanged when invalid or at the cap
  export function removeCustomBar(bars: CustomBar[], id: string): CustomBar[];
  export interface BarOption { key: string; label: string; weight: number; customId?: string }
  export function barOptions(unit: WeightUnit, custom: CustomBar[]): BarOption[];
  ```
  A valid bar has a trimmed name of 1–24 characters and `0 < weightKg <= 100`. `barOptions` lists the standard bars first, then the custom ones converted to the unit and rounded to 0.1, labelled `{name} · {weight}`.
- Produces: `SettingsContextType.customBars: CustomBar[]`, `updateCustomBars(change: (bars: CustomBar[]) => CustomBar[]): Promise<void>`.

- [ ] Step 1: Tests. `parseCustomBars` drops a weight of 0, 101 or `NaN`, an empty name and a 25-character name, and keeps at most 12; `addCustomBar` at the cap returns the same array; `barOptions('kg', [])` has weights `[20, 15, 10]`; `barOptions('lb', [{ id: 't', name: 'Trap bar', weightKg: 25 }])` ends with `{ label: 'Trap bar · 55.1', weight: 55.1, customId: 't' }`.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement the helpers and provider value.
- [ ] Step 4: Render `barOptions` as the modal's bar chips, add a `+ Bar` chip opening a two-field form (name, weight in the modal's unit), and remove a custom bar with a long press plus confirm.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Commit `feat(plates): custom bars`.

### Task 20: Delete custom exercises

**Requirement:** Delete a custom exercise that nothing uses.

**Files:**
- Modify: `src/database/contract.ts`, `src/database/nativeStore.ts`, `src/database/webStore.ts`, `src/database/db.native.ts`, `src/database/db.web.ts`, `src/workout/exercise-prefs.ts`, `src/context/SettingsContext.tsx`, `src/components/CustomExerciseModal.tsx`, `tests/helpers/storeContract.ts`
- Test: `tests/integration/store-contract.test.ts`, `tests/unit/exercise-prefs.test.ts`, `tests/unit/custom-exercise.test.ts`

**Interfaces:**
- Produces, on `Store` and both facades:
  ```ts
  deleteCustomExercise(id: string): Promise<
    { deleted: true } | { deleted: false; workouts: number; routines: number; drafts: number }
  >;
  ```
  It rejects with `Only custom exercises can be deleted` for a bundled or unknown id. It refuses, returning the counts, while any completed workout, routine or draft references the exercise. On success it also removes the exercise's gym-scope row.
- Produces: `describeExerciseInUse(counts: { workouts: number; routines: number; drafts: number }): string` in `exercise-prefs.ts`, and `SettingsContextType.forgetExercise(exerciseId: string): Promise<void>`, which removes the id from tracking-type overrides, units, pinned notes, favourites and goals (whichever of those maps exist when this task runs).
- Produces: `CustomExerciseSaveMode` gains `'deleted'`.

- [ ] Step 1: Tests. Contract (both stores): an unused custom exercise → `{ deleted: true }`, `getExerciseById` returns null, and it is absent from `readSnapshot().exercises`; used in one completed workout → `{ deleted: false, workouts: 1, routines: 0, drafts: 0 }` and still present; used in a routine or a draft likewise; a bundled id rejects; its scope row is gone after deletion. `describeExerciseInUse({ workouts: 3, routines: 1, drafts: 0 }) === 'Used in 3 workouts and 1 routine.'`; `{ workouts: 0, routines: 0, drafts: 1 }` → `'Used in 1 paused workout.'`. Component: in edit mode a `Delete exercise` button is shown; a refusal shows the description followed by `Move its history to another exercise from Exercise details, and remove it from routines.`
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement the store method in both stores inside their write queue or transaction, and the helper.
- [ ] Step 4: Add the destructive button with a confirm; on success call `forgetExercise`, close the modal and report `'deleted'` so the lists reload.
- [ ] Step 5: Run `npm test && npm run test:integration && npm run typecheck`; pass. Run the Phase close-out. Commit `feat(exercises): delete unused custom exercises`.

---

# Phase 4: Progress

### Task 21: 1RM formula choice

**Requirement:** Choose which formula estimated 1RM uses in records, charts and stats.

**Files:**
- Modify: `src/utils/calculator.ts`, `src/workout/gym-records.ts:34`, the callers that pass `estimate1RM` into `src/workout/tracking.ts:372`, `src/context/SettingsContext.tsx`, `src/components/SettingsModal.tsx`, `src/screens/AnalyticsScreen.tsx`, `src/hooks/useAnalyticsData.ts`, `src/hooks/useWorkoutHistory.ts`, `src/components/ExerciseDetailModal.tsx`
- Test: `tests/unit/calculator.test.ts` (new), `tests/unit/gym-records.test.ts`, `tests/unit/pr.test.ts`

**Interfaces:**
- Consumes: `OneRmFormula`, `ONE_RM_FORMULA_KEY`, `parseOneRmFormula` (Task 1).
- Produces, in `calculator.ts`: `setOneRmFormula(formula: OneRmFormula): void`, `currentOneRmFormula(): OneRmFormula`, `estimate1RM(weight: number, reps: number, formula?: OneRmFormula): number` (defaults to the current formula; `'average'` returns exactly `calculate1RM(weight, reps).average`, the others the rounded single formula). `calculate1RM` is unchanged.
- Produces: `SettingsContextType.oneRmFormula`, `setOneRmFormula(formula): Promise<void>`; the provider mirrors the value into the module, and the hooks and modal listed above include `oneRmFormula` in the dependencies of anything that caches an estimate.

- [ ] Step 1: Tests. `estimate1RM(100, 5, 'epley') === 117`; `(100, 5, 'brzycki') === 113`; `(100, 5, 'average') === 115`; `reps === 1` → 100 for all three; `(100, 40, 'brzycki') === 233` (falls back to Epley past 36 reps); for weights 60/100/142.5 and reps 1/3/5/8/12, `estimate1RM(w, r)` with no setter call equals `calculate1RM(w, r).average`; after `setOneRmFormula('epley')` the default changes; `afterEach` resets to `'average'`. `gym-records.test.ts`: `estimated1RM` follows the module formula.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement the functions and replace the two estimate sites.
- [ ] Step 4: Add the setting, a `SegmentedControl` (`Average` | `Epley` | `Brzycki`) under "Estimated 1RM formula" in Settings, and highlight the chosen formula in the 1RM calculator card.
- [ ] Step 5: Run `npm test && npm run test:integration && npm run typecheck`; pass. Commit `feat(progress): choose the 1rm formula`.

### Task 22: Personal strength standards

**Requirement:** The Strength Level Standards card shows the user's own best lifts against thresholds scaled to their logged body weight.

**Files:**
- Create: `src/workout/strength-standards.ts`, `src/screens/analytics/StrengthStandardsCard.tsx`
- Modify: `src/screens/AnalyticsScreen.tsx:184-222` (replace the static card)
- Test: `tests/unit/strength-standards.test.ts`

**Interfaces:**
- Consumes: `getExerciseStats` from `src/database/db`; the body weight log (`parseBodyWeightLog`, `BODY_WEIGHT_LOG_KEY`, `bodyWeightEnabled`).
- Produces:
  ```ts
  export const REFERENCE_BODY_WEIGHT_KG = 80;
  export type StrengthLevel = 'untrained' | 'beginner' | 'intermediate' | 'advanced';
  export interface LiftStandard { key: 'bench' | 'squat' | 'deadlift' | 'ohp'; label: string; exerciseIds: string[]; ratios: { beginner: number; intermediate: number; advanced: number } }
  export const STANDARD_LIFTS: LiftStandard[];
  export function thresholdsFor(lift: LiftStandard, bodyWeightKg: number | null): { beginnerKg: number; intermediateKg: number; advancedKg: number };
  export function classifyLift(e1rmKg: number, lift: LiftStandard, bodyWeightKg: number | null): { level: StrengthLevel; ratio: number; nextLevelKg: number | null; progressToNext: number };
  ```
  Each ratio is the kg value hard-coded in the current card divided by 80 (bench 60 / 100 / 135 → 0.75 / 1.25 / 1.6875; apply the same rule to the squat, deadlift and overhead press rows). `exerciseIds` are the bundled barbell variants of each lift, looked up by name in `src/database/defaultExercises.json`. A `null` body weight means the 80 kg reference.
- UI: per lift, the best estimated 1RM across its exercise ids (`—` when none), a level chip, a bar toward the next level and the three thresholds. Caption: `Scaled to your body weight ({weight}) · male reference standards`, or the current "adult male (~80 kg)" caption when no body weight is logged.

- [ ] Step 1: Tests. `thresholdsFor(bench, null)` → 60 / 100 / 135; `thresholdsFor(bench, 100)` → 75 / 125 / 168.75; `classifyLift(110, bench, 80)` → `{ level: 'intermediate', ratio: 1.375, nextLevelKg: 135 }` with `progressToNext` ≈ 0.2857; `classifyLift(50, bench, 80)` → `untrained`, `nextLevelKg: 60`; `classifyLift(200, bench, 80)` → `advanced`, `nextLevelKg: null`, `progressToNext: 1`; `classifyLift(0, bench, null)` → `untrained`, `ratio: 0`. Every id in `STANDARD_LIFTS` exists in `getDefaultExercises()`.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement `strength-standards.ts`.
- [ ] Step 4: Build `StrengthStandardsCard` and swap it into `AnalyticsScreen`.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Commit `feat(progress): personal strength standards`.

### Task 23: Exercise goals

**Requirement:** Set a target weight for an exercise and see progress toward it in the exercise detail and on its chart.

**Files:**
- Create: `src/components/GoalModal.tsx`
- Modify: `src/workout/exercise-prefs.ts`, `src/utils/settings.ts`, `src/context/SettingsContext.tsx`, `src/components/ExerciseDetailModal.tsx`, `src/components/ProgressionCurveView.tsx`, `src/screens/analytics/ProgressCharts.tsx`
- Test: `tests/unit/exercise-prefs.test.ts`, `tests/unit/analytics-progression.test.ts`

**Interfaces:**
- Produces, in `exercise-prefs.ts`:
  ```ts
  export const EXERCISE_GOALS_KEY = 'exercise_goals';
  export interface ExerciseGoal { targetKg: number; metric: 'weight' | '1rm'; createdAt: string }
  export function parseExerciseGoals(raw: string | null): Record<string, ExerciseGoal>;
  export function goalProgress(goal: ExerciseGoal, stats: ExerciseStats): { currentKg: number; fraction: number; reached: boolean };
  export function extendDomainForGoal(domain: [number, number], goalValue: number | undefined): [number, number];
  ```
  `'weight'` compares against `maxWeightKg`, `'1rm'` against `estimated1RM`; `fraction` is clamped to 0–1. Registered in `SETTING_MERGERS` with `mergeRecordsKeepingExisting`.
- Produces: `SettingsContextType.exerciseGoals`, `setExerciseGoal(exerciseId: string, goal: ExerciseGoal | null): Promise<void>`; `ProgressionCurveViewProps.goalValue?: number` (in the chart's display unit), drawn as a dashed line with a `Goal` label. `forgetExercise` (Task 20) also removes the goal.
- Scope: weight-based tracking types only (`countsLoad`). The goal line shows when the chart metric matches the goal metric (top-set weight or estimated 1RM).

- [ ] Step 1: Tests. `parseExerciseGoals` drops a target of 0, a negative or non-finite target and an unknown metric; `goalProgress({ targetKg: 100, metric: 'weight' }, { maxWeightKg: 90 })` → `{ currentKg: 90, fraction: 0.9, reached: false }`; at 100 → `fraction: 1, reached: true`; at 110 → `fraction: 1`; the `'1rm'` metric reads `estimated1RM`. `extendDomainForGoal([40, 90], 100)` → `[40, 100]`; `([40, 90], 60)` → `[40, 90]`; `([40, 90], undefined)` → `[40, 90]`.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement the helpers, merger and provider value.
- [ ] Step 4: Add the Goal row and `GoalModal` (weight in the exercise's unit, `Top set` | `Est. 1RM`, Save, Clear) to the detail modal with a progress bar and a gold `Goal reached` mark; pass `goalValue` to the chart and use `extendDomainForGoal` for its y-range.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Run the Phase close-out. Commit `feat(progress): exercise goals`.

---

# Phase 5: Localisation

### Task 24: Language selection

**Requirement:** Lifts follows the device language (English or German) and offers a language setting.

**Files:**
- Create: `src/i18n/detectLocale.ts`
- Modify: `src/i18n/I18nContext.tsx`, `src/i18n/index.ts`, `src/context/SettingsContext.tsx`, `src/components/SettingsModal.tsx`
- Test: `tests/unit/i18n.test.ts`

**Interfaces:**
- Consumes: `LocalePreference`, `LOCALE_KEY`, `parseLocalePreference` (Task 1).
- Produces: `deviceLocaleTags(): string[]` (from `Intl.DateTimeFormat().resolvedOptions().locale`, plus `navigator.languages` when present; returns `[]` if anything throws); `resolveLocale(preference: LocalePreference, deviceTags: string[]): Locale` (the first tag whose language subtag is `en` or `de`, otherwise `'en'`); `resolveFormatLocale(locale: Locale, deviceTags: string[]): string` (the first device tag with the same language, otherwise `'en-US'` / `'de-DE'`).
- Produces: `I18nValue.formatLocale: string`; `I18nProvider` starts from `resolveLocale('system', deviceLocaleTags())`. `SettingsContextType.localePreference`, `setLocalePreference(preference): Promise<void>`; once settings load, and on every change, the provider calls `setLocale`.

- [ ] Step 1: Tests. `resolveLocale('system', ['de-AT', 'en-US']) === 'de'`; `('system', ['fr-FR']) === 'en'`; `('system', []) === 'en'`; `('en', ['de-DE']) === 'en'`; `('system', ['DE_de']) === 'de'`; `resolveFormatLocale('de', ['de-AT'])` → `'de-AT'`; `resolveFormatLocale('de', ['en-GB'])` → `'de-DE'`; `deviceLocaleTags()` returns `[]` when `Intl.DateTimeFormat` throws. Rendering under a provider with device tag `de-DE` shows `Training` for `nav.workout`.
- [ ] Step 2: Run `i18n.test.ts`; fails.
- [ ] Step 3: Implement `detectLocale.ts` and the provider changes.
- [ ] Step 4: Add a "Language" row to Settings with `System`, `English`, `Deutsch`.
- [ ] Step 5: Run `npm test && npm run typecheck`; pass. Commit `feat(i18n): follow the device language and add a language setting`.

### Task 25: Locale-aware dates and the week start

**Requirement:** Dates follow the app language, and the first day of the week is a setting.

**Files:**
- Create: `src/utils/dates.ts`
- Modify (date formatting): `src/screens/history/historyLogic.ts:16`, `src/workout/analytics.ts:41`, `src/workout/body-weight.ts:181-182`, `src/components/BodyWeightCard.tsx:48`, `src/components/ExercisePodiumView.tsx:101`, `src/components/DraftRecoveryModal.tsx:35`, `src/screens/workout/workoutScreenLogic.ts:41`, `src/components/SettingsModal.tsx:442`, `src/components/ExerciseDetailModal.tsx:620`, `src/components/RecordsView.tsx:53`
- Modify (week start): `src/workout/week-summary.ts:33`, `src/workout/analytics.ts` (weekly volume and consistency), `src/screens/history/useHistoryController.ts`, `src/context/SettingsContext.tsx`, `src/components/SettingsModal.tsx`, `src/i18n/I18nContext.tsx`
- Test: `tests/unit/dates.test.ts`, `tests/unit/week-summary.test.ts`, `tests/unit/analytics.test.ts`, `tests/unit/dates-scan.test.ts`

**Interfaces:**
- Consumes: `WeekStart`, `WEEK_START_KEY`, `parseWeekStart` (Task 1); `formatLocale` (Task 24).
- Produces, in `dates.ts`: `type DateStyle = 'weekdayShortDate' | 'shortDate' | 'shortDateYear' | 'monthShort' | 'weekdayShort' | 'dateTime'`; `setDateLocale(tag: string): void`; `dateLocale(): string` (default `'en-US'`); `formatDate(value: Date | string, style: DateStyle, localeTag?: string): string` (returns the input as a string for an invalid date). `I18nProvider` calls `setDateLocale(formatLocale)` whenever it changes.
- Produces: `startOfLocalWeek(date: Date, weekStart?: WeekStart): Date` and a `weekStart` parameter (default `'monday'`) on `buildWeekSnapshot`, `buildWeeklyVolume` and `buildConsistencySummary`; `SettingsContextType.weekStart`, `setWeekStart(weekStart): Promise<void>`.
- Out of scope: the two `toLocaleLowerCase('en-US')` calls (slug generation) stay as they are.

- [ ] Step 1: Tests. `formatDate('2026-12-12T10:00:00', 'weekdayShortDate', 'en-US') === 'Sat, Dec 12'`; with `'de-DE'` the result matches `/^Sa\.?,? 12\. Dez\.?$/`; `formatDate('nonsense', 'shortDate')` returns `'nonsense'`; after `setDateLocale('de-DE')` the default follows; `afterEach` resets. `startOfLocalWeek(new Date(2026, 11, 13), 'monday')` is 7 Dec and with `'sunday'` is 13 Dec; for Wednesday 16 Dec they are 14 Dec and 13 Dec. `buildWeekSnapshot` with `'sunday'` returns days starting on Sunday. A workout on Sunday 13 Dec falls in the week of 7 Dec with `'monday'` and the week of 13 Dec with `'sunday'` in `buildWeeklyVolume`. Scan: no `toLocaleDateString(`, `toLocaleTimeString(` or date `toLocaleString(` in `src/` outside `src/utils/dates.ts`.
- [ ] Step 2: Run the four files; fails.
- [ ] Step 3: Implement `dates.ts`, replace the ten formatting sites, and add the `weekStart` parameters.
- [ ] Step 4: Add the setting and a "Week starts on" control (`Monday` | `Sunday`) to Settings; pass `weekStart` to the Workout tab's week card, the charts and `HistoryCalendar`.
- [ ] Step 5: Run `npm test && npm run test:integration && npm run typecheck`; pass. Commit `feat(i18n): locale-aware dates and week start setting`.

### Task 26: Catalog structure and the translation guard

**Requirement:** A catalog that scales to every screen, with a test that stops untranslated text from being added to a translated file.

**Files:**
- Create: `src/i18n/messages/{common,nav,workout,logger,history,exercises,progress,settings,routines,data,dialogs}.ts`, `tests/unit/i18n-coverage.test.ts`, `tests/helpers/translatedFiles.ts`
- Modify: `src/i18n/catalog.ts`, `src/i18n/translate.ts`, `src/i18n/I18nContext.tsx`
- Test: `tests/unit/i18n.test.ts`, `tests/unit/i18n-coverage.test.ts`

**Interfaces:**
- Produces: each `messages/*.ts` exports `en` and `de` objects; `catalog.ts` spreads them into the two catalogs, keeps `MessageKey` as the keys of the merged `en`, and keeps `de` typed as `Record<MessageKey, string>`. All existing keys keep their names.
- Produces: `translatePlural(locale: Locale, key: string, count: number, params?: MessageParams): string`, which uses `${key}.one` when `count === 1` and `${key}.other` otherwise, with `{count}` available as a parameter; `I18nValue.tn(key, count, params?)`.
- Produces: `TRANSLATED_FILES: string[]` and `UNTRANSLATED_EXCLUSIONS: string[]` in `tests/helpers/translatedFiles.ts`. The exclusions are the glass kit (`src/components/glass/**`), `glyphs.tsx`, `SetBead.tsx`, `LiveDot.tsx`, `RestRing.tsx`, `ScrollEdgeFade.tsx` and `ConfettiCelebration.tsx` (no text).
- Guard rules, for every file in `TRANSLATED_FILES`: no JSX text node containing a letter; no string-literal value for `accessibilityLabel`, `accessibilityHint`, `title`, `subtitle`, `label`, `placeholder`, `message`, `confirmLabel` or `cancelLabel`. Units and symbols (`kg`, `lb`, `×`, `·`, digits) are allowed.

- [ ] Step 1: Tests. `i18n-coverage.test.ts`: `en` and `de` have the same keys; for every key the set of `{placeholder}` names is the same in both; every `.one` key has an `.other`; the guard rules hold for `TRANSLATED_FILES`; the guard reports file and line for a seeded violation string. `i18n.test.ts`: `translatePlural('en', 'history.workouts', 1)` uses `.one` and `2` uses `.other`.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Split the catalog into the message files, moving the existing keys into `nav`, `workout`, `logger`; implement `translatePlural` and `tn`.
- [ ] Step 4: Seed `TRANSLATED_FILES` with the files that already use `t()` for all of their text (the app shell `App.tsx`, `WorkoutScreen.tsx`, `WorkoutHeader.tsx`, `WorkoutOptionsMenu.tsx`, `RestTimerOverlay.tsx`) and fix whatever the guard finds in them.
- [ ] Step 5: Run `npm test && npm run typecheck`; pass. Commit `refactor(i18n): split the catalog and guard translated files`.

### Task 27: Translate History, Exercises and Progress

**Requirement:** These three tabs and the modals they own are fully in English and German.

**Files:**
- Modify: `src/screens/HistoryScreen.tsx`, `src/screens/history/*`, `src/components/WorkoutEditModal.tsx`, `src/components/WorkoutStartModal.tsx`, `src/screens/ExercisesScreen.tsx`, `src/components/Exercise{DetailModal,FilterBar,ListRow,PickerModal,PodiumView,ScopeModal,NoteInput,ReorderModal}.tsx`, `src/components/CustomExerciseModal.tsx`, `src/components/GoalModal.tsx`, `src/screens/AnalyticsScreen.tsx`, `src/screens/analytics/*`, `src/components/{RecordsView,ProgressionCurveView,BodyWeightCard,BodyWeightModal,PRBadge}.tsx`, `src/workout/{pr,progression-metrics,body-weight,exercise-options}.ts`, `src/i18n/messages/{history,exercises,progress,common}.ts`, `tests/helpers/translatedFiles.ts`
- Test: `tests/unit/i18n-coverage.test.ts` and the existing tests of each touched file

**Interfaces:**
- Consumes: `t`, `tn`, the guard and `TRANSLATED_FILES` (Task 26); `formatDate` (Task 25).
- Produces: pure modules that build user-facing text (`formatPRDescription`, `formatPRBadgeLabel`, progression metric labels, `formatWeighInDate`, muscle and equipment option labels) take a trailing optional `t: Translate` that defaults to the English translator, so every existing caller and test keeps working.
- Rule: stored values stay English (muscle and equipment identifiers, set types); only their labels are translated, through `exercises.muscle.{id}` and `exercises.equipment.{id}` keys.

- [ ] Step 1: Add every file above to `TRANSLATED_FILES` and run `i18n-coverage.test.ts`; it fails and lists each untranslated string.
- [ ] Step 2: Move the strings into the message files with `en` and `de` values, replacing each literal with `t()` / `tn()`; thread `t` into the pure modules.
- [ ] Step 3: Add one German rendering test per tab to its existing test file: History's empty state reads `Noch keine Trainings protokolliert`, the Exercises header reads `Übungen`, the Progress header reads `Fortschritt`.
- [ ] Step 4: Run `npm test && npm run typecheck && npm run lint`; all pass, with the existing English assertions unchanged.
- [ ] Step 5: Commit `feat(i18n): translate history, exercises and progress`.

### Task 28: Translate the logger

**Requirement:** The active workout and everything opened from it are fully in English and German.

**Files:**
- Modify: `src/screens/ActiveWorkoutScreen.tsx`, `src/screens/activeWorkout/*`, `src/components/Active{ExerciseCard,SetRow,WorkoutMiniBar}.tsx`, `src/components/{SwipeableSetRow,WeightInput,RepsInput,TrackedValueInput,PinnedNoteModal,UndoToast,RestTimeWheelModal,WarmupModal,SupersetModal,PlateCalculatorModal,BarbellSleeveVisual,TrackingTypeModal,WorkoutSummaryModal,WorkoutDurationModal,PRCelebrationToast,GymPickerModal}.tsx`, `src/workout/{tracking,overload,warmup,sets,supersets,gym-display,share-text}.ts`, `src/utils/restNotificationContent.ts`, `src/i18n/messages/logger.ts`, `tests/helpers/translatedFiles.ts`
- Test: `tests/unit/i18n-coverage.test.ts` and the existing tests of each touched file

**Interfaces:**
- Consumes: Task 26 guard; the trailing-`t` convention from Task 27.
- Produces: `restNotificationContent(exerciseName?: string, t?: Translate)`; the rest engine passes the current translator so the notification text follows the app language. Validation messages from `validateCompletedSet` / `validateTargetReps` and the overload explanation take `t` the same way.

- [ ] Step 1: Add the files to `TRANSLATED_FILES`; run the guard; it fails with the list.
- [ ] Step 2: Move the strings to `messages/logger.ts` with `en` and `de`, and thread `t` into the pure modules.
- [ ] Step 3: Add German rendering tests: the summary title reads `Training abgeschlossen!`, the set-options title reads `Satz 2 – Details`, and `restNotificationContent('Bankdrücken', deTranslator).title` is German.
- [ ] Step 4: Run `npm test && npm run typecheck && npm run lint`; pass. Run the Maestro smoke journey (`.maestro/smoke-journey.yml`) on an emulator set to English; it passes unchanged.
- [ ] Step 5: Commit `feat(i18n): translate the workout logger`.

### Task 29: Translate routines, settings, data and dialogs, and close the guard

**Requirement:** No untranslated UI text remains.

**Files:**
- Modify: `src/screens/workout/*`, `src/components/{RoutineEditorModal,ProgramCard,ProgramEditorModal,FolderManageModal,SettingsModal,GymProfilesModal,CsvImportModal,DraftRecoveryModal,DraftResumeBanner,PersistenceErrorBanner,ReadOnlyBanner,AppErrorBoundary,ExerciseVisual,ExerciseVisualErrorBoundary,ui}.tsx`, `src/context/{DialogContext,SettingsContext,WorkoutContext}.tsx`, `src/context/workout/*`, `src/hooks/{useBackupTransfer,useCsvImportFlow,useGymProfiles}.ts`, `src/workout/{session-copy,programs,gym-profile,week-summary}.ts`, `src/i18n/messages/{workout,routines,settings,data,dialogs}.ts`, `tests/helpers/translatedFiles.ts`, `tests/unit/i18n-coverage.test.ts`, `fastlane/metadata/android/de-DE/{title,short_description,full_description}.txt`
- Test: `tests/unit/i18n-coverage.test.ts` and the existing tests of each touched file

**Interfaces:**
- Consumes: Task 26 guard; the trailing-`t` convention.
- Produces: the guard's final rule: every `.tsx` under `src/screens` and `src/components`, plus `App.tsx`, is in `TRANSLATED_FILES` or `UNTRANSLATED_EXCLUSIONS`, so a new component cannot be added untranslated. Dialogs raised from hooks and contexts (`notify`, `confirm`) take their text from `t`.

- [ ] Step 1: Add the files and the final rule; run the guard; it fails with the list.
- [ ] Step 2: Move the strings with `en` and `de` values and thread `t` through the hooks and pure modules.
- [ ] Step 3: Add German rendering tests: the Settings title reads `Einstellungen`; the discard confirmation uses `Training verwerfen`; the paused-workout modal title is German.
- [ ] Step 4: Add the German F-Droid listing texts under `fastlane/metadata/android/de-DE/`.
- [ ] Step 5: Run `npm test && npm run test:integration && npm run typecheck && npm run lint`; pass. Run the app in German on web and walk all four tabs, a full workout and Settings, looking for clipped or overflowing labels at 320 px width; fix any found. Run the Phase close-out. Commit `feat(i18n): translate routines, settings, data and dialogs`.

---

# Phase 6: First run and reminders

### Task 30: Onboarding

**Requirement:** A short welcome flow on a fresh install: unit, bringing history over, and a few opt-in features.

**Files:**
- Create: `src/workout/onboarding.ts`, `src/components/OnboardingModal.tsx`, `src/i18n/messages/onboarding.ts`
- Modify: `App.tsx` (mount in `MainAppContent`), `src/components/SettingsModal.tsx`, `src/i18n/catalog.ts`, `tests/helpers/translatedFiles.ts`
- Test: `tests/unit/onboarding.test.ts`

**Interfaces:**
- Consumes: `setUnit`, `setDefaultRestSeconds` (Task 2), `setBodyWeightEnabled`, `setTrackingTypesEnabled`; the existing CSV import and backup restore flows (`useCsvImportFlow`, `useBackupTransfer`).
- Produces: `ONBOARDING_COMPLETED_KEY = 'onboarding_completed'` (device-local, registered in Task 1) and `shouldShowOnboarding(input: { completedFlag: string | null; workoutCount: number; draftCount: number }): boolean` (true only when the flag is unset and both counts are 0).
- Produces: `OnboardingModal` with props `{ visible: boolean; onFinish: () => void }`. Three steps: (1) weight unit; (2) `Import from another app`, `Restore a Lifts backup`, or continue; (3) switches for the body weight log and for time, distance and bodyweight tracking, and a default rest choice (`Off`, `1:30`, `2:00`, `3:00`). `Skip` is available on every step. Finishing or skipping writes the flag.
- Mounting rule: evaluated once after settings and storage have loaded; never shown over an active workout or the draft-recovery modal. An install that already has workouts gets the flag written without seeing the flow. Settings gains `Show welcome guide`, which reopens it.

- [ ] Step 1: Tests. `shouldShowOnboarding({ completedFlag: null, workoutCount: 0, draftCount: 0 })` is true; `completedFlag: 'true'` → false; `workoutCount: 1` → false; `draftCount: 1` → false. Component: `Skip` on step 1 writes the flag and calls `onFinish`; choosing `lb` calls `setUnit('lb')`; finishing with `2:00` calls `setDefaultRestSeconds(120)`; the modal passes the Task 26 guard.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement `onboarding.ts` and the modal with `en` and `de` strings.
- [ ] Step 4: Mount it in `MainAppContent` under the rule above and add the Settings row.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Confirm the Maestro smoke journey still passes (it starts on a fresh install, so add a first step that taps `Skip`). Commit `feat(onboarding): welcome flow for fresh installs`.

### Task 31: Workout reminders: schedule, settings and iOS

**Requirement:** Choose training days and a time; get a reminder on those days unless you have already trained.

**Files:**
- Create: `src/workout/reminders.ts`, `src/utils/workoutReminders.ts`, `src/utils/workoutReminders.ios.ts`, `src/utils/workoutReminders.web.ts`, `src/components/ReminderSettings.tsx`
- Modify: `src/context/SettingsContext.tsx`, `src/components/SettingsModal.tsx`, `src/context/WorkoutContext.tsx` (resync after a workout is finished), `App.tsx` (resync at start), `docs/platform-dispatch.md`
- Test: `tests/unit/reminders.test.ts`, `tests/unit/workout-reminders.test.ts`

**Interfaces:**
- Produces, in `reminders.ts`:
  ```ts
  export const WORKOUT_REMINDERS_KEY = 'workout_reminders'; // device-local
  export interface ReminderSettings { enabled: boolean; days: number[]; hour: number; minute: number } // days: getDay() values, sorted, unique
  export const DEFAULT_REMINDER_SETTINGS: ReminderSettings; // { enabled: false, days: [], hour: 18, minute: 0 }
  export function parseReminderSettings(raw: string | null): ReminderSettings;
  export function serializeReminderSettings(settings: ReminderSettings): string;
  export function upcomingReminders(settings: ReminderSettings, now: Date, count?: number, skipDateKey?: string | null): Date[]; // count defaults to 7
  export function reminderContent(nextRoutineName: string | undefined, t?: Translate): { title: string; body: string };
  ```
  Times are local wall-clock. Today counts only while the time is still ahead of `now`. `skipDateKey` (a `toDateKey` value) leaves that day out. English content: title `Time to train`, body `Up next: {name}` or `Your workout is waiting.`
- Produces, in `workoutReminders*.ts`: `syncWorkoutReminders(input: { settings: ReminderSettings; now: Date; trainedTodayKey: string | null; nextRoutineName?: string }): Promise<'scheduled' | 'cleared' | 'denied' | 'unsupported'>`. iOS cancels every scheduled notification whose identifier starts with `workout-reminder-`, then schedules one date-triggered notification per upcoming reminder; it asks for permission only when `settings.enabled`. The base and web files resolve `'unsupported'`.
- Produces: `SettingsContextType.reminderSettings`, `setReminderSettings(settings): Promise<void>` (saves, then syncs; on `'denied'` it saves `enabled: false` and notifies).
- Sync points: settings change, app start, after a workout is finished (with today's key, so today's reminder is dropped), and when the up-next routine changes.

- [ ] Step 1: Tests. With days `[1, 3, 5]` at 18:00: from Sunday 2026-12-13 10:00 the first reminder is Monday 2026-12-14 18:00; from Monday 17:59 it is that Monday 18:00; from Monday 18:00:00 it is Wednesday 2026-12-16 18:00. `upcomingReminders` returns 7 strictly increasing dates, all on the chosen weekdays at 18:00 local; with `skipDateKey: '2026-12-14'` no date falls on 14 December; a disabled setting or empty days returns `[]`; for a reminder at 02:30 across 2027-03-28 every returned date is valid and on a chosen weekday. `parseReminderSettings('{"enabled":true,"days":[1,1,9,"x"],"hour":24,"minute":5}')` → `{ enabled: true, days: [1], hour: 18, minute: 5 }`. iOS sync (mocked `expo-notifications`): old `workout-reminder-*` notifications are cancelled before new ones are scheduled; a denied permission returns `'denied'` and schedules nothing; a disabled setting returns `'cleared'`.
- [ ] Step 2: Run; fails.
- [ ] Step 3: Implement `reminders.ts` and the three platform files; add the family to `docs/platform-dispatch.md`.
- [ ] Step 4: Build `ReminderSettings` (a switch, seven day beads ordered by `weekStart`, hour and 5-minute steppers) inside Settings, hidden when the platform is unsupported; add the sync points.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint`; pass. Commit `feat(reminders): workout reminders on ios`.

### Task 32: Workout reminders on Android

**Requirement:** The same reminders on Android, without Firebase and without `expo-notifications`.

**Files:**
- Create: `modules/rest-alarm/android/src/main/java/expo/modules/restalarm/WorkoutReminder.kt`, `ReminderReceiver.kt`, `BootReceiver.kt`, `src/utils/workoutReminders.android.ts`, `src/utils/workoutRemindersAndroid.ts`
- Modify: `modules/rest-alarm/RestAlarm.types.ts`, `RestAlarmModule.kt`, `modules/rest-alarm/android/src/main/AndroidManifest.xml`, `app.json` (permissions), `README.md` (permissions and privacy text), `SECURITY.md` if it lists permissions
- Test: `tests/unit/workout-reminders.test.ts`, `tests/unit/rest-alarm-android.test.ts`, `tests/unit/android-release.test.ts`

**Interfaces:**
- Consumes: `upcomingReminders`, `reminderContent`, the `syncWorkoutReminders` contract (Task 31).
- Produces, on `RestAlarmNativeModule`:
  ```ts
  canPostNotifications(): boolean;
  requestPostNotifications(): Promise<boolean>;
  scheduleReminders(timesMs: number[], title: string, body: string): Promise<boolean>;
  cancelReminders(): Promise<void>;
  ```
- Produces: `createAndroidWorkoutReminders(native: RestAlarmNativeModule | null)` in `workoutRemindersAndroid.ts`, returning `{ syncWorkoutReminders }`; `workoutReminders.android.ts` exports the instance built from the module. A null module resolves `'unsupported'`; a native error never rejects.
- Native behaviour: `AlarmManager.setAndAllowWhileIdle` per reminder (inexact, so the exact-alarm permission is not needed); the framework `Notification.Builder` on channel `workout_reminders` (default importance); tapping opens the launcher activity. The times, title and body are kept in `SharedPreferences`, and `BootReceiver` re-arms them after a reboot. The manifest adds `POST_NOTIFICATIONS` and `RECEIVE_BOOT_COMPLETED`; both new receivers are `android:exported="false"`. The notification permission is requested only from `syncWorkoutReminders` when reminders are enabled. Framework classes only: no new Gradle dependency.

- [ ] Step 1: Tests. Wrapper: enabling requests the permission first and, when refused, returns `'denied'` without calling `scheduleReminders`; when granted it passes the `upcomingReminders` times in milliseconds and the content strings, and returns `'scheduled'`; a disabled setting calls `cancelReminders` and returns `'cleared'`; a null module returns `'unsupported'`; a throwing native call resolves `'unsupported'`. Bridge parity: each new function has the same argument list in `RestAlarmModule.kt` and `RestAlarm.types.ts` (extend the existing parity case). Manifest: the module manifest declares both permissions and both receivers as not exported; `app.json` lists both permissions and blocks neither. The existing case `never asks for notification permission` (rest cue path) still passes unchanged.
- [ ] Step 2: Run the three files; fails.
- [ ] Step 3: Implement the TypeScript wrapper and types.
- [ ] Step 4: Implement the Kotlin classes, the module functions and the manifest and `app.json` changes; update the README permissions text and the changelog line: "Android asks for notification permission only if you turn on workout reminders."
- [ ] Step 5: Run `npm test && npm run typecheck`, then `scripts/check-android-nonfree.sh` and `scripts/fdroid-buildserver-check.sh`; pass. On a device: enable reminders for today two minutes ahead and lock the phone, and the notification arrives; reboot before a second reminder, and it still arrives; finish a workout, and today's later reminder does not arrive; switch reminders off, and none arrive. Run the Phase close-out. Commit `feat(reminders): workout reminders on android`.
