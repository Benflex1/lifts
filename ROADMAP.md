# Lifts — Product Roadmap

> **The 100% Free & Open-Source Gym Workout Tracker.**  
> *Zero paywalls. Unlimited workouts, routines, folders, and analytics. Forever.*

---

## Vision & Core Philosophy

1. **No Paywalls Ever**: Most proprietary gym trackers restrict free users to 3–4 custom workouts and lock analytics behind monthly subscriptions. Lifts will always provide unlimited routines, folders, history, 1RM analytics, and plate calculations completely free.
2. **Local-First & Offline**: Gyms frequently have poor cellular reception. All workout data, routine templates, and exercise instructions live locally on the device via native SQLite (iOS & Android) and IndexedDB (Web).
3. **Gym-Floor Ergonomics**: High-contrast dark theme, large touch targets (minimum 44x44 pt), haptic feedback, 1-tap straight-set auto-filling, and non-blocking background rest timers.

---

## Feature Comparison: Proprietary Trackers vs. Lifts

| Feature | Proprietary Trackers (Freemium) | Lifts (Open Source / Free) | Current Implementation Status |
| :--- | :--- | :--- | :--- |
| **Workout Creation Limit** | Capped at 4 routines on free tier | Unlimited routines & folders | Completed (Unlimited routines with folder organization) |
| **Active Session Minimization** | Minimizes to bottom bar while browsing | Floating mini-bar | Completed with Android BackHandler minimization |
| **Set Logging & Auto-Fill** | Auto-copies previous set weight/reps | 1-tap straight-set auto-fill & 1-tap clickable ghost stats | Completed (Straight-set auto-fill & 1-tap ghost stats) |
| **Touch Targets & Sizing** | Large, high-visibility numbers | Large 44–54px gym-first touch targets | Completed (Scaled checkmarks, sets, pills, inputs & icons) |
| **Exercise Library** | ~500 exercises with animations | 876 categorized exercises + offline static visuals | Completed (876 exercises with written instructions, primary/secondary muscle metadata, two-frame movement visuals, and external form references) |
| **Set Check Haptics** | Subtle vibration on check | Tactile haptic ticks on every set completion & PR alerts | Completed (Tactile feedback on every set check + PR alerts) |
| **Exercise History & PRs** | Displays past weight/reps for that lift | Heaviest lift, Est. 1RM, session tally & full chronological log | Completed (Scalar stats, per-exercise chronological log, and PR badges) |
| **Workout History Drill-Down** | Detailed set view | Expandable set & rep breakdown | Completed (Detailed set breakdown + safe deletion) |
| **Repeat Workout ("Perform Again")** | Freemium feature | 1-tap recreate workout from history | Completed (Full workout reconstructed with ghost suggestions) |
| **Routine Duplication** | Freemium limit | 1-tap clone any routine | Completed (Clones all exercises, targets, and notes) |
| **Keep-Awake During Workout** | Screen stays on | Native keep-awake lock | Completed (Keeps screen on during active workouts) |
| **Set Types** | Normal, Warmup, Drop, Failure | Normal, Warmup, Drop, Failure | Completed (Interactive badge cycling: W, D, F, 1-2-3) |
| **Rest Timer & Alarms** | Floating popup with +30s / -30s | Floating countdown + background notifications + 3-2-1 buzzer | Completed (Rest wheel, presets, background notifications, and 3-2-1 buzzers) |
| **Plate Calculator** | Visual barbell plate calculator | Olympic kg/lb plate calculator | Completed (Color-coded kg & lb plates, 45lb/20kg bar presets) |
| **Units (kg / lb)** | Locked or buggy conversions | Reachable, persistent kg / lb toggle | Completed (Persisted in storage with rollback guard) |
| **1RM Calculator** | Locked in premium | Unlocked with Epley & Brzycki formulas | Completed (With suggested training loads table) |
| **Data Ownership & Backup** | Locked / proprietary export | Schema v2 import compatibility with current Schema v3 export & restore | Completed (Atomic cross-platform backup and restore; v2 imports, v3 exports) |
| **Crash Recovery & Drafts** | Cloud sync required | Local draft autosave & multi-draft recovery | Completed (3s periodic + background saves + recovery modal) |
| **RPE Tracking** | Premium feature | Interactive RPE cycle badge (optional, None by default) | Completed (Interactive cycle badge with None by default) |
| **Supersets & Giant Sets** | Premium feature | Grouped supersets & giant sets with alternating navigation | Completed (Routine template support and group color coding) |
| **Warmup Set Progression** | Premium feature | Automatic warmup ramps with plate rounding | Completed (Strength, Hypertrophy, Quick & Heavy presets) |
| **Progress Charts & Graphs** | Premium feature | Weekly volume, muscle-frequency & 1RM trend curves | Completed (Volume/frequency with primary/secondary roles plus strength, volume & est. 1RM curves) |
| **CSV / Third-Party Import** | Freemium feature | Cross-platform importer for Hevy, Strong, Lyfta, FitNotes & CSV | Completed (Auto-format detection, unit normalization, exercise matching) |
| **Exercise Demonstration Media**| Premium feature | Static visual cues, written instructions & form references | Two-frame movement visuals, instructions, and external form references delivered; looped animation and richer media remain planned for Phase 4 |
| **Apple Health / Health Connect** | Premium feature | Opt-in completed-workout session summary export; custom native build required | Completed (Android verified on device; iOS device acceptance pending) |

---

## Detailed Phase Roadmap

### Phase 1: Core Foundation & Storage Remediation [Completed]
- [x] React Native + Expo SDK 57 + TypeScript architecture.
- [x] Durable offline SQLite schema with write serialization and transactional migrations (`src/database/nativeStore.ts`).
- [x] Durable IndexedDB browser storage with single-writer lease protection (`src/database/webStore.ts`).
- [x] Seed data integrity: exactly 876 bundled exercises with strict verification.
- [x] Session controller with serialized lifecycle transitions (idle, active, starting, finishing, discarding).
- [x] Wall-clock accurate duration and rest timers across backgrounding and recovery.
- [x] Strict 0 kg weight preservation and set completion validation.
- [x] Cross-platform accessible confirmation dialogs replacing window.confirm/Alert.alert.
- [x] Backup compatibility and restore: Schema v2 remains import-compatible; current exports use Schema v3 for workouts, routines, custom exercises, settings, gyms, and scopes with collision-resistant atomic restore.
- [x] Reachable kg/lb settings modal in Workout header with durable storage.
- [x] History-derived statistics calculated strictly over completed workouts (`is_completed = 1`).
- [x] "Perform Again" reconstructing full workout order, counts, and historical ghost suggestions.
- [x] Olympic plate calculator with kg and lb modes and unit toggle.

### Phase 2: User Experience & Convenience [Completed]
- [x] Floating mini-workout bar with non-blocking tab navigation during training.
- [x] Android hardware and gesture back navigation minimizing workouts without data loss.
- [x] Smart search engine resolving abbreviations (`bench`, `ohp`, `rdl`, `db`, `bb`, `tri`, `bi`).
- [x] In-place exercise swapping (`⇄`), batch adding, and routine duplication.
- [x] Routine folder creation, renaming, deletion, and auto-reset on folder removal.
- [x] Dual-drum rest time wheel modal and quick presets.
- [x] Expandable workout history cards with set summaries and delete options.
- [x] Screen keep-awake lock during gym sessions.
- [x] **Multi-Gym Tracking & Machine Isolation**: Gym profiles, active-gym workout assignment, machine/cable history isolation, global/current-gym records, linked scopes, and v2 import/v3 export. Verified on Android, iOS, and Web (REL-24).

### Phase 2.1: Gym-Floor Ergonomics & Input Polish [Completed]
- [x] **Background Rest Alarms & Notifications**: Schedule local system notifications (a local `AlarmManager` module on Android, `expo-notifications` on iOS) with sound and vibration so rest timers alert reliably when the screen is locked or the app is backgrounded.
- [x] **Intense 3-2-1 Countdown Warning**: Multi-pulse haptic alerts during the final 3 seconds of rest countdown (3... 2... 1... DONE) to signal impending sets without looking at the screen.
- [x] **1-Tap Clickable Previous Stats**: Make ghost metrics (`100 kg × 8`) clickable touch targets that instantly populate active set weight and reps.
- [x] **Universal Set Completion Haptic**: Crisp tactile feedback immediately on checking off any set, independent of PR or rest timer activation.
- [x] **Default RPE to None**: Remove hardcoded default RPE (`8`) when adding sets, keeping RPE unassigned until intentionally selected.
- [x] **Smooth Numeric Input & Decimal Handling**: Debounce and stabilize `WeightInput` and `RepsInput` to prevent typing lag, comma/dot conversion conflicts, and cursor jumping.
- [x] **Active Workout Keyboard Avoidance**: Implement keyboard-aware scroll handling so soft keyboards never obscure bottom sets or inputs.
- [x] **Accordion State Stability**: Persist collapsed/expanded exercise state across tab switching, workout minimization, and set additions without unprompted re-expansion.
- [x] **In-Workout Exercise Detail Modal**: Tap exercise avatar or title to inspect form instructions, cues, and muscle targets directly from the active workout screen.
- [x] **Logger Quick Wins**: Pinned exercise notes, a stopwatch for timed sets, a default rest timer, a haptic feedback switch, an optional rest-end sound, 5-second Undo for deleted sets, and Enter-key navigation and set completion on web.
- [x] **History Tools**: Search by workout, exercise or note; a month calendar; 5-second Undo for deleted workouts; save a past workout as a routine; an offer to update the routine when a finished workout's structure differs; share a workout as text; and CSV export of every completed set.
- [x] **Exercise Library Tools**: Recently used exercises first in the picker and on the Exercises tab, favourite exercises, a weight unit per exercise (totals, charts, shared text and CSV stay in the app unit), custom bars in the plate calculator, and deleting custom exercises that nothing uses.
- [x] **Previous Stats Accuracy & Fallback**: Fix ghost set lookup inconsistencies across uncompleted set states, set count variations, and gym scoping fallbacks.

### Phase 3: Advanced Training & Deep Analytics [Completed]
- [x] **Supersets & Giant Sets**: Visual grouping brackets connecting two or more exercises with alternating set navigation, group color coding, and routine template support.
- [x] **Warmup Progression Calculator**: Automatic warmup ramp generator with Olympic plate rounding (2.5 kg / 5 lb), empty bar baselines, customizable presets (Strength, Hypertrophy, Quick, Heavy), and visual plate breakdowns.
- [x] **Weekly Volume & Muscle-Frequency Charts**: Delivered weekly completed-set volume and role-aware primary/secondary muscle-frequency views.
- [x] **Exercise Library Foundation**: Delivered 876 offline exercise records with written instructions, primary/secondary muscle metadata, local static visuals, and deterministic external form references.
- [x] **Per-Exercise Chronological History Drill-Down**: Full set-by-set workout logs per exercise with dates, gyms, loads, reps, volume, and session notes.
- [x] **Strength / 1RM Progression Curves**: Interactive strength, volume, and estimated-1RM trend views per exercise or muscle group.
- [x] **Personal Record (PR) Badges & Celebrations**: Visual badges and celebration cues when achieving a new weight, volume, or rep record.
- [x] **Comprehensive Training Analytics**: Muscle balance heatmaps, fatigue & recovery estimates, rep range distributions, and consistency timelines.
- [x] **CSV / Strong / Hevy / Lyfta Data Import**: Cross-platform importer supporting Hevy, Strong, Lyfta, FitNotes, and generic CSV exports with fuzzy exercise matching, synonym expansion, interactive exercise library assignment & custom creation picker, unit normalization, duplicate workout detection, and dry-run preview.

### Phase 4: Ecosystem & Rich Media [In Progress]
- [x] **Health Connect (Android) & Apple Health (iOS)**: Opt-in export after local completion. The Health Connect payload includes the workout title, strength-workout type, and session start/end timing and duration; the HealthKit payload includes only the strength-workout type and session start/end timing and duration. No health reads or set-level export; standard web/non-health native work remains local-first and custom native builds are required. Android verified on device (REL-35); iOS custom-build device acceptance remains unverified (REL-34).
- [ ] **Rich Exercise Media & Visual Demonstration Guides**: Additional rich media and looped vector/GIF animations beyond the delivered two-frame movement visuals, written instructions, and external form references.
- [ ] **Wear OS / Apple Watch Companion**: Companion app for quick set logging and wrist rest countdowns.
- [ ] **F-Droid & App Store Publishing**: Packaged releases with compliant data licensing and production signing identities. Signed GitHub Releases ship from `release.yml` (v1.0.0 published). The Android build no longer contains Firebase (rest alarms use a local module and CI rejects non-free Google dependencies); The F-Droid recipe (`.fdroid.yml`) is built in F-Droid's build-server image on every relevant PR; submission to fdroiddata is next (see `docs/release-checklist.md` §8). IzzyOnDroid is deferred because of its 30 MB size limit.

### Phase 5: Data Safety, Training Depth & Reach [Planned]
Ranked by priority. Finishing the F-Droid submission (Phase 4) comes first; the Phase 4 Wear OS companion and rich exercise media rank below everything here.

- [x] **Automatic Local Backups (Android)**: Opt-in timestamped backups after completed workouts to a user-chosen folder, with manual backup, visible status, and retention of the newest 10 copies. iOS and web automation remain planned. A folder synced by Syncthing or Nextcloud also gives server-free sync.
- [x] **Exercise Tracking Types (Time, Distance, Bodyweight)**: Opt-in setting (off by default) that lets each exercise log weight × reps, bodyweight reps, weighted or assisted bodyweight, time, or distance + time. Library exercises get a suggested type (cardio, stretches, body-only moves). Backups (v4 when tracked sets exist), the Strong/Hevy/FitNotes CSV importer, PRs, history and volume use the right metric per type. Progression charts follow the type: longest and total time for timed exercises, and distance, best pace and total time for distance exercises.
- [x] **Progressive Overload Suggestions**: A next target per exercise from last session's working sets, using double progression within the routine's rep range (e.g. "3×12 at 60 kg last time, try 62.5 × 8"). Warmups and drop sets are ignored, RPE 9.5 or harder holds the weight, and one tap fills the remaining sets. On by default with a Settings switch. Per-gym equipment steps arrive with the plate inventory below.
- [x] **Body Weight Log**: An opt-in body weight log on the Progress tab with the latest weigh-in, 30-day change, 7-day average and a trend chart. Stored as a setting, so it travels with backups. Body measurements, and using body weight for bodyweight volume, assisted-lift loads and relative strength, remain planned.
- [x] **Progress Insights**: A choice of estimated-1RM formula (default unchanged), strength standards scaled to logged body weight (male reference ratios), and exercise goals with progress in the exercise details and a dashed goal line on the chart.
- [ ] **Per-Gym Plate & Equipment Inventory**: Record the plates, dumbbell steps, and machine increments each gym has, so the plate calculator, warmup ramps, and suggestions only use loads that exist there.
- [x] **Programs & Scheduling**: Routine folders can become rotations (PPL, Upper/Lower) with an up-next card on the Workout tab, cycle progress, skip and choose-next, and an optional deload week every 3–6 cycles that lowers next targets to about 90%. The next workout is derived from history, and the rotation is a setting, so it travels with backups. Percentage-based templates (5/3/1) and day-of-week scheduling remain planned.
- [x] **Welcome Guide**: A first-run guide for the unit, importing or restoring existing data, and optional features. It can be reopened from Settings.
- [x] **Workout Reminders**: Local notifications on chosen days and time on iOS (`expo-notifications`) and Android (a local `AlarmManager` module, re-armed after a reboot, no Firebase). A day already trained is skipped, and the notification names the routine that is up next. Android asks for notification permission only when reminders are turned on.
- [ ] **Lock-Screen Rest Timer & Home-Screen Widget**: An ongoing notification or widget showing the rest countdown and the next set. Gives most of a watch companion's value for much less work.
- [x] **Translations (i18n)**: English and German across the whole app, with a Language setting (System, English, Deutsch), dates, counts and durations that follow the language (weights keep a decimal point: "82.5 kg"), a week-start setting, and a German F-Droid listing. Strings live in typed catalogs under `src/i18n/messages/`, and a test fails for untranslated text or a source file that is not listed. A further language needs: its code in the `Locale` union and `SUPPORTED_LOCALES` (`src/i18n/catalog.ts`) and in `catalogs` there, a default format locale in `DEFAULT_FORMAT_LOCALE` (`src/i18n/detectLocale.ts`), a `LocalePreference` value and its parser (`src/workout/preferences.ts`), an option and label in Settings, a catalog in every message file, and a plural rule if the language does not follow "one / other" (`translatePlural` picks `.one` only for a count of 1). A 320 px walk-through of the German layout on a device remains to be done.
- [ ] **Light Theme & Accessibility Pass**: Screen-reader labels across all screens and a light or high-contrast theme option.

#### Scoped media and companion milestone (2026-10-18)

- **Media increment 1 (next):** a 2-second looping animation for the 20 highest-traffic exercises, generated from the existing local two-frame SVG poses (no remote assets, no licensing changes), with a reduced-motion opt-out. This is the small increment before any full animation system.
- **Media increment 2 (later):** complete the animation set, then evaluate video/GIF loops.
- **Watch companion:** deferred behind the lock-screen rest timer and home-screen widget (Phase 5), which deliver the same wrist-visible value with far less surface area.
