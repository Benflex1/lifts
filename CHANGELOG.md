# Changelog

All notable changes to Lifts are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/). Each `## [X.Y.Z]` section becomes the
GitHub Release notes for tag `vX.Y.Z`.

## [Unreleased]

## [1.3.1]

### Added
- Lifts is available in German. The whole app is translated, and Settings has a Language choice: System, English or Deutsch. System follows the language of your device and falls back to English.
- Dates, counts and durations follow the chosen language and your device's region. Weights keep a decimal point ("82.5 kg") in every language.
- A week-start setting (Monday or Sunday) for the weekly summary, the History calendar and the weekly charts.
- A German F-Droid listing, with its title, short description and full description.
- A default rest timer setting. It applies to exercises you add during a workout and to new routine rows.
- A haptic feedback switch. Rest-end alerts are not affected by it.
- Recently used exercises are listed first in the exercise picker and on the Exercises tab.
- Favourite exercises. Star an exercise to list it at the top of the picker and the Exercises tab.
- A weight unit per exercise. An exercise can be logged in kg or lb whatever the app unit is, and its distance unit follows it. Workout totals, charts, shared text and CSV stay in the app unit.
- Custom bars in the plate calculator. Add your own bars, such as a 25 kg power bar or an EZ bar, and pick them like the standard ones.
- A choice of estimated-1RM formula in Settings. Records, charts and stats follow it. The default is unchanged, so existing records stay the same until you change it.
- Strength standards scaled to your logged body weight. With a body weight logged, the Progress tab scales the beginner, intermediate and advanced targets to it, using male reference ratios.
- Exercise goals. Set a target weight for an exercise, measured by its top set or its estimated 1RM, in the exercise's own unit. The exercise details show progress toward it and mark it reached, and the chart draws a dashed goal line.
- Delete a custom exercise that nothing uses. If a workout, routine or paused workout still uses it, Lifts says which and keeps it.
- Pinned exercise notes. A pinned note shows every time you log that exercise.
- A start and stop stopwatch on timed sets. It keeps running while the workout is minimized. Completing the set stops it and fills in the time. With distance and time both shown, the inline RPE column is left out to make room; RPE stays in the set options.
- An optional rest-end sound. Android beeps at 3, 2, 1 and 0 on the media stream, iOS plays the notification sound in the foreground too, and the web plays two beeps.
- A welcome guide on first run. It lets you choose your unit, import or restore existing data and pick optional features, and you can reopen it from Settings.
- Workout reminders on iOS and Android. Choose your training days and a time, and Lifts sends a reminder that names the routine up next. A day you have already trained is skipped. The reminders are scheduled on the device, and Android re-arms them after a reboot. Android asks for notification permission only if you turn on workout reminders.
- Deleting a set shows a 5-second Undo.
- Routine import. Paste routines as JSON in the Lifts routine format under Progress → Tools. Share AI Prompt hands an AI agent the format, your exercise library, the exercises you already do and your current routines, so the plan it writes imports as is. Every problem is listed with its routine and exercise before anything is saved. The format is in `docs/routine-import.md`.
- The CSV export has four more columns after Strong's: Gym, Exercise ID, Equipment and Primary Muscles. Importing a Lifts CSV keeps each workout at the gym it names and adds gyms the device does not have yet.
- On the web, Enter moves to the next field and completes the set from the last one.
- Search on History. Type to find a workout by its name, an exercise in it, or a note.
- A month calendar on History. Tap a day to see that day's workouts.
- Save a past workout as a routine from History.
- When you finish a workout whose structure differs from its routine, the summary offers to update the routine.
- Share a workout as text from the summary and from History.
- CSV export on the Tools tab: one row per completed set, in the columns Lifts and Strong's CSV import reads, plus a Set Type column, so warmup, drop and failure sets come back with their type when Lifts re-imports the file. Workout and exercise names that begin with `=`, `+`, `-` or `@` are written as they are, so a spreadsheet may treat them as formulas. A workout with a duration of 0 seconds comes back as 1 hour.

### Changed
- The Show RPE column choice is remembered between sessions.
- Deleting a workout from History shows a 5-second Undo instead of a confirmation.
- CSV import reads plain dates and day-first dates as local time, so workouts no longer land on the neighbouring day. Files imported earlier are still recognised as already imported.

### Fixed
- Restoring a backup on a fresh install no longer merges the original Default Gym into the backup's default gym when another gym had been made the default. Both gyms' machine and cable history landed in one gym, so suggestions and records showed numbers from the other gym's machines.
- Repeating a workout at a different gym now suggests machine and cable numbers from that gym's own history, when it has some, instead of the other gym's numbers.
- The CSV export writes an empty RPE instead of `null` for a set whose RPE was cleared.

## [1.3.0]

### Changed
- A new look, Obsidian. Lifts is now true black with Liquid Glass controls that float above your training: a glass tab dock you can tap or slide along, a capsule for the live or paused workout, glass sheets and menus, and a floating header in the logger that keeps the clock, volume and set count in view. On iOS 26 and later the glass is the system's own; on the web it blurs what passes beneath it, and in Chromium browsers bends it at the edges; on Android it is drawn as optical glass, so the F-Droid build needs no new libraries.
- Chalk white is the primary action and a single blue marks what is live: the session clock, the rest ring and progress. Gold marks personal records and amber marks warm-ups, deloads and the last three seconds of rest.
- Numbers you read mid-set (weights, reps, timers and stats) use a condensed face with even-width digits, and labels are in sentence case instead of spaced capitals.
- The Workout tab leads with your program's next workout and a large Start button, with the week shown as seven day beads. Ticking a set fills its bead with a small pop, and the rest timer is a capsule with a draining ring.
- Motion follows the system Reduce Motion setting, and glass turns solid when Reduce Transparency is on. All your data, settings and features are unchanged.

## [1.2.0]

### Added
- Edit the date of a finished workout. The Edit Workout screen now has a date field with previous and next day buttons. The time of day and duration are kept, future dates are rejected, and streaks, records and charts follow the new date.

### Fixed
- Personal records are counted correctly after restoring a backup and for workouts that contain several exercises. A fresh restore could call an exercise done many times "first time logged", and only the first exercise sharing a past workout was ranked against its history.

## [1.1.0]

### Added
- Progress charts for timed and distance exercises. With time and distance tracking on, the exercise progression chart shows the longest set and total time for timed exercises, and distance, best pace and total time for distance exercises, with PRs marked. Faster paces plot higher, so up always means better.
- Optional body weight log, off by default. Turn it on in Settings to log a weigh-in from the Progress tab, for today or the last two days. The card shows your latest weight, the change over about 30 days, a 7-day average, and a chart of your weigh-ins with a smoothed trend line. Weigh-ins travel with backups, and a restore adds the backup's days without overwriting yours.
- Rotations: turn a routine folder into a program like Push, Pull, Legs. The Workout tab shows what's up next with the cycle's progress, and finishing a workout moves the rotation on. You can skip a day or choose another workout, reorder the rotation, and add an optional deload week every few cycles, when next targets drop to about 90%. Folders without a rotation look the same as before.
- Next targets for each exercise, from your last session. Once every working set reaches the top of the routine's rep range, Lifts suggests the next weight step and the bottom of the range; until then it suggests the same weight with one more rep. Warmups and drop sets are ignored, and a set logged at RPE 9.5 or harder holds the weight. Tap the green target in a workout to fill your remaining sets, or hold it to see why. It can be turned off in Settings.
- Optional Android backups after each completed workout, saved to a chosen folder with a manual backup action, status display, and retention of the newest 10 copies.
- Settings switch to turn off exercise photos downloaded from GitHub. When off, exercises show the built-in illustrations.
- Optional time, distance and bodyweight tracking, off by default. When turned on in Settings, each exercise can log weight and reps, bodyweight reps, weighted or assisted bodyweight, time (planks, stretches) or distance and time (cardio), chosen from the exercise's menu in a workout. Records, history, backups and the Strong, Hevy and FitNotes CSV import keep these sets. With the setting off, nothing changes.

### Changed
- Android builds no longer request the draw-over-other-apps or legacy storage permissions that the Expo template adds.
- Android rests end with a vibration cue instead of a notification: a pulse at 3, 2 and 1 seconds left and a harder buzz at 0. It plays on time with the phone locked or the app closed. Lifts no longer asks for notification permission on Android.
- On the first rest, Android 14 and later ask once to allow alarms, which keeps the cue on time.

### Fixed
- The Android rest countdown buzz no longer depends on the app being on screen or on the system touch-vibration setting, which made it unreliable and silent on the lock screen.
- Adding or subtracting time during a rest keeps the progress bar in place.
- Hevy and FitNotes CSV imports no longer read a set's time as the workout's duration.
- Sets no longer show as new records while a workout's history is still loading, and a resumed workout is ranked against every other saved workout.
- Importing a backup keeps its default gym name and color and its edited built-in routines instead of stopping with a routine conflict.

## [1.0.5]

### Changed
- Release APKs are now shrunk and optimized with R8, as F-Droid asked, so they are smaller. The app's features are unchanged.

## [1.0.4]

### Fixed
- Release APKs no longer contain the IP address of the machine that built them. React Native stores it for development builds; in release builds it only made the APK differ between builders, so F-Droid could not reproduce 1.0.3. The app itself is unchanged.

## [1.0.3]

### Changed
- Every native module is now compiled with React Native's Android NDK, so a build needs a single NDK. This makes F-Droid builds more reliable; the app itself is unchanged.

## [1.0.2]

### Changed
- Android APKs are now reproducible: the GitHub Release APKs are built in F-Droid's build environment and match F-Droid's own builds byte for byte, so both carry the Lifts signature and you can switch between them without reinstalling.
- Android releases now ship one APK per CPU architecture (`arm64-v8a` for most phones, `armeabi-v7a` for older 32-bit phones, `x86_64` for emulators and Chromebooks), each about a third of the size (34 MB instead of 91 MB for `arm64-v8a`), plus a universal APK. Android version codes are now `base × 10 + architecture`, so 1.0.2 installs over 1.0.1.

## [1.0.1]

The first release built for F-Droid. The app itself is unchanged from 1.0.0.

### Changed
- Every Expo native module is now compiled from source instead of using prebuilt libraries, as F-Droid requires.
- Added F-Droid store listing metadata (description, icon, and changelog).

## [1.0.0]

The first public release of Lifts: a free, open-source, offline-first gym tracker
with no paywalls, accounts, ads, or tracking.

### Logging workouts
- One-tap set logging that pre-fills weight and reps from the current session or your last completed workout.
- Set types (warmup, normal, drop, failure) and optional RPE.
- Supersets and giant sets with grouped, alternating set navigation.
- Warmup ramp calculator with plate rounding and presets.
- Rest timer with a precision wheel, presets, a 3-2-1 haptic countdown, and an alert when rest is over, even with the phone locked. On Android 14 and later, allow "Alarms & reminders" from Settings so alerts arrive exactly on time.
- Wall-clock workout and rest timers that stay accurate when the phone is locked or the app is backgrounded.
- Draft autosave every 3 seconds with crash recovery, a floating mini-bar while browsing, and screen keep-awake.
- Edit finished workouts, including their duration.

### Routines and exercises
- Unlimited routines and folders, with duplication, reordering, in-place exercise swapping, and batch adding.
- Rep targets as fixed numbers, ranges (`8-12`), per-set lists (`10, 8, 6`), or `AMRAP`.
- 876 bundled exercises with instructions, primary and secondary muscles, two-frame movement visuals, and form references.
- Smart search that understands gym abbreviations (`ohp`, `rdl`, `db`, …), plus custom exercises.
- Multi-gym tracking that keeps machine and cable history separate per gym.

### Progress
- Personal records with in-workout celebrations and a records overview.
- Per-exercise history, and strength, volume, and estimated 1RM progression curves.
- Weekly volume, muscle frequency and balance, rep-range distribution, and consistency views.
- Plate calculator and 1RM calculator (Epley and Brzycki), in kg or lb.

### Your data
- Everything is stored on your device (SQLite on Android and iOS, IndexedDB on web). The Android app contains no Firebase or Google Play Services libraries.
- Full JSON backup and atomic restore, and CSV import from Hevy, Strong, Lyfta, FitNotes, and generic CSV.
- Optional export of completed workout sessions to Health Connect (Android) and Apple Health (iOS). Lifts never reads health data.
