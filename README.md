# Lifts — Free & Open-Source Gym Workout Tracker

> **A fast, clean, and 100% free and open-source gym workout tracker for Android, iOS, and Web.**  
> *Zero paywalls. Zero subscriptions. Zero ads. Unlimited workouts, routines, and analytics — forever.*

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)
[![Expo SDK](https://img.shields.io/badge/Expo-SDK%2057-blue.svg)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React%20Native-0.86-61DAFB.svg)](https://reactnative.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.x-3178C6.svg)](https://www.typescriptlang.org)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

---

## Why Lifts?

Most modern fitness apps start out great, only to lock your workouts behind expensive recurring subscriptions, restrict free users to 3–4 routines, or require active internet connections in basement gyms with zero cellular reception.

**Lifts** is built by lifters, for lifters:
- **No Paywalls Ever**: Unlimited routines, folders, exercise history, 1RM calculators, and plate math completely free.
- **Local-First & Offline**: All workout logs, routines, and exercises are stored directly on your device via native SQLite (iOS & Android) and IndexedDB (Web). Zero accounts required, zero tracking, works with zero phone signal.
- **Gym-Floor Ergonomics**: Obsidian, a true-black theme with Liquid Glass controls (system glass on iOS 26+, refracting glass on web, optical glass on Android), generous 44–54px touch targets for shaky hands, haptic feedback, 1-tap straight-set auto-filling, and non-blocking background rest timers.

---

## Features

### Gym Floor Workout Logger
- **One-Tap Set Logging**: Automatically pre-fills the next set with weight and reps from the current session or previous workout ghosts (scoped to the most recent completed session).
- **Set Types & RPE**: Tag sets as Warmup (`W`), Normal (`1, 2, 3...`), Drop Set (`D`), or Failure (`F`), and track Rate of Perceived Exertion (RPE 5–10) with an interactive cycle badge.
- **Wall-Clock Timers**: Workout duration and rest timers compute against true device wall-clock timestamps (`startTime`, `endsAt`), eliminating timer freeze or drift when backgrounding or locking your device.
- **Draft Autosave & Crash Recovery**: Active sessions autosave to native SQLite every 3 seconds and on backgrounding. An interactive recovery modal allows selecting and resuming saved drafts if interrupted.
- **Floating Mini-Workout Bar**: Minimize the active session to browse history, build routines, or calculate plates without interrupting your workout.
- **Precision Rest Timer**: Scrollable dual-drum wheel for minutes and seconds, quick interval presets, physical haptics (`expo-haptics`), and an enlarged non-blocking floating countdown.
- **Timed-Set Stopwatch**: Start and stop a stopwatch on timed sets; completing the set stops it and fills in the time.
- **Undo for Deleted Sets**: Deleting a set shows a 5-second Undo.
- **Pinned Exercise Notes**: A pinned note shows every time you log that exercise.
- **Optional Rest-End Sound**: Beeps at 3, 2, 1 and 0 on Android, the notification sound on iOS, and two beeps on web. A separate haptic feedback switch controls vibration (rest-end alerts are unaffected).
- **Web Keyboard Flow**: Enter moves to the next field and completes the set from the last one.
- **Screen Wake Lock**: Keeps the screen active during workouts so your phone will not sleep between sets (`expo-keep-awake`).
- **Hardware Back Navigation**: Android hardware/gesture back press minimizes the workout cleanly instead of dropping your session.

### Intuitive Routine Creator
- **Unlimited Folders & Routines**: Organize splits (Push/Pull/Legs, Upper/Lower, Arnold Split, Full Body, etc.) with full folder creation, renaming, and deletion.
- **In-Place Exercise Swapping**: Swap any exercise with one tap while preserving set targets.
- **Multi-Select Batch Adding**: Pick multiple exercises in the browser and add them all at once.
- **Exercise Duplication & Reordering**: Duplicate movements or reorder via up/down controls or compact list view.
- **Custom-First Reps & Dropdown Presets**: Direct text entry for custom rep ranges (`8-12`, `5`, `AMRAP`, `10, 8, 6`) with a clean presets dropdown modal.
- **Customizable Rest Timers**: Default timer is off (`0`), or set a default rest time that applies to exercises added during a workout and new routine rows, and configure exact rest durations per exercise.

### 876-Exercise Library & Smart Search
- **Offline Exercise Guides**: 876 bundled movements with written instructions, primary/secondary muscle metadata, and a local static visual for every record. The Plank uses the one reviewed Workout Guide asset; all other records use Lifts-authored generated SVG visuals.
- **External Form References**: Each exercise exposes a deterministic external form reference. The default catalog uses an encoded YouTube search fallback; no video is downloaded or bundled.
- **Smart Slang Search**: Instantly resolves common gym abbreviations (`bench`, `ohp`, `rdl`, `db`, `bb`, `tri`, `bi`, `lat`, etc.).
- **Custom Exercises**: Create your own exercises with target muscle groups and equipment categories.
- **Recent & Favourite Exercises**: Recently used exercises are listed first in the picker and on the Exercises tab, and starred favourites sit above them.
- **Exercise Goals**: Set a target weight for an exercise, measured by top set or estimated 1RM. The exercise details show progress toward it and the chart draws a dashed goal line.
- **Per-Exercise Weight Unit**: Log one exercise in kg and another in lb. Workout totals, charts, shared text and CSV stay in the app unit.
- **Delete Unused Custom Exercises**: Remove a custom exercise nothing uses; one still in a workout, routine or paused workout is kept and Lifts says where it is used.

### Built-in Lifter Utilities
- **English & German**: The whole app is translated. Settings has a Language choice (System, English, Deutsch), dates, counts and durations follow the language (weights keep a decimal point), and a week-start setting picks Monday or Sunday. The F-Droid listing is available in German too.
- **Welcome Guide**: A short guide on first run to choose your unit, import or restore existing data and pick optional features. Reopen it from Settings.
- **Workout Reminders (Android & iOS)**: Choose training days and a time, and Lifts reminds you with a local notification unless you have already trained that day. The notification names the routine that is up next. On Android the reminders are scheduled by Lifts' own native module (no Firebase, no Google services), re-armed after a reboot (this needs the run-at-startup permission, `RECEIVE_BOOT_COMPLETED`), and Android asks for notification permission only when you turn reminders on. A reminder's time is exact when the system already allows exact alarms ("Alarms & reminders"), otherwise approximate; Lifts never asks for that permission for reminders. Nothing leaves the device.
- **Reachable kg / lb Unit Setting**: Toggle between metric and imperial weight units from the Workout screen header with persistent storage and rollback protection.
- **Olympic Barbell Plate Calculator**: Visual color-coded plates for both kg (`25, 20, 15, 10, 5, 2.5, 1.25`) and lb (`45, 35, 25, 10, 5, 2.5`) with corresponding barbell options (20kg/45lb, 15kg/35lb, 10kg/15lb) and unit toggle. Add your own bars (power bar, EZ bar, trap bar) to the bar list.
- **1-Rep Max (1RM) Calculator**: Epley and Brzycki formula calculators with an instant training percentage breakdown table (95% down to 50% 1RM).

### Progress, History & Data Ownership
- **Gym Profiles**: Create profiles, choose the active/default gym, and keep completed workouts and drafts assigned to a gym. With one gym, the experience remains zero-friction: the seeded Default Gym is used automatically.
- **Machine & Cable Isolation**: Machine and cable exercise history is gym-specific by default, so raw logged values stay separated between locations. No pulley-ratio, machine-leverage, or plate-increment conversion is performed.
- **Global, Current-Gym & Linked Records**: Global exercises show all-gym records; gym-specific exercises show current-gym records; linked scopes can intentionally share selected gyms. Foreign previous-set suggestions are visibly labeled with their source gym.
- **Exercise PRs & Stats**: Tap any exercise to view your heaviest lift, estimated 1RM, and session count derived strictly from completed workouts.
- **Estimated 1RM Formula & Strength Standards**: Choose the 1RM formula used for records, charts and stats (the default is unchanged). Strength standards scale to your logged body weight, using male reference ratios.
- **Expandable Workout Log**: Drill down into every past workout to inspect completed weights, reps, and RPE pills.
- **History Search & Calendar**: Search workouts by name, exercise or note, or switch to a month calendar and tap a day.
- **Undo for Deleted Workouts**: Deleting a workout shows a 5-second Undo.
- **Save as Routine**: Turn a past workout into a routine from History.
- **Routine Update Offer**: When a finished workout differs in structure from its routine, the summary offers to update the routine.
- **Share a Workout**: Share a workout as text from the summary or from History.
- **CSV Export**: Export every completed set as a spreadsheet-ready CSV that Lifts' own importer can read back, set types included.
- **Perform Again**: 1-tap restart of past completed workouts from History, reconstructing all exercises, target sets, reps, and historical weights as suggestions.
- **Atomic Backup & Restore (v3 export, v2 import)**: New exports include gym profiles and exercise scopes. Existing Schema v2 backups remain importable, and restore merges records safely with collision prevention.
- **Automatic Android Backups**: Opt-in backups after completed workouts to a chosen folder, with a manual backup action, last-backup status, and retention of the newest 10 files. The folder permission stays on that device and is excluded from exported backups.
- **Opt-In Health Export**: After local completion, export the session summary to Apple Health/HealthKit on iOS or Health Connect on Android. The Health Connect payload includes the workout title, strength-workout session type, and session start/end timing and duration; the HealthKit payload includes only the strength-workout type and session start/end timing and duration. Lifts does not read health data or export sets. The device-local `health_sync_enabled` setting and sync ledger are excluded from backups.

---

## Storage & Platform Architecture

Lifts employs a dual-engine local storage architecture:
- **Native (Android & iOS)**: Stored in a durable SQLite database via `expo-sqlite` with write queue serialization and transactional schema migrations (`src/database/nativeStore.ts`).
- **Web**: Stored in client-side IndexedDB with single-writer lease protection (`src/database/webStore.ts`).
  - *Note on Web Limitations*: Data stored in the browser depends on local browser storage policies. Clearing browsing history, using incognito/private mode, or browser storage eviction can remove local data. For permanent and offline training, use the native Android or iOS builds.
  - *Installable shell*: production web exports ship a manifest and a versioned service worker, completed by `scripts/postprocess-web-export.mjs`. Keep the first visit online until service-worker installation finishes; the matching shell and exported assets, including unvisited tab bundles, are then available offline. New releases install online and activate after existing app tabs close. Workout data still follows the storage caveat above.

---

## Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v22.5.0 or higher; Node 24 is what CI and `.nvmrc` use)
- [npm](https://www.npmjs.com/) (v9.0.0 or higher)
- [Expo Go](https://expo.dev/client) app installed on your iOS or Android device (for standard web and non-health native development testing; it does not provide the HealthKit or Health Connect native modules)

### Installation & Local Run

1. **Clone the repository**:
   ```bash
   git clone https://github.com/Benflex1/lifts.git
   cd lifts
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Start the Expo development server**:
   ```bash
   npm start
   ```

4. **Run on a physical phone via Tunnel**:
   ```bash
   npm run tunnel
   ```
   The default tunnel is container-safe; in headless environments, use the printed public URL instead of relying on a QR code. For the classic Ngrok tunnel, run `npm run tunnel:ngrok`. Otherwise, scan the QR code using the **Camera app** (iOS) or the **Expo Go app** (Android).

The standard Expo Go workflow is for web and non-health native work, which remains local-first. HealthKit/Health Connect export is opt-in and requires a custom development/native build with the repository's Expo config plugins; it is not available through Expo Go. On native platforms, generate the configured project and run a custom build with `npx expo prebuild --platform ios` or `npx expo prebuild --platform android`, followed by the platform's native development/build command.

### Opt-In Health Export Scope

Health export is disabled by default and hidden/no-op on Web. When enabled in a custom native build, Lifts exports after the local workout transaction succeeds. The Health Connect payload contains the workout title, strength-workout session type, and session start/end timing and duration; the HealthKit payload contains only the strength-workout type and session start/end timing and duration. It does not read HealthKit or Health Connect data and does not export exercises, sets, weights, volume, calories, biometrics, routes, or notes. Provider denial, unavailability, or write failure does not undo local completion; retry metadata stays on the device and outside backup/restore.

---

## Installing

Signed Android APKs are published on the [GitHub Releases](https://github.com/Benflex1/lifts/releases) page. Pick `arm64-v8a` for almost any phone from the last several years, `armeabi-v7a` for older 32-bit phones, `x86_64` for emulators and Chromebooks, or `universal` if unsure. Updates install over the previous release and keep your data. The per-architecture APKs are reproducible builds identical to what F-Droid builds, so F-Droid and GitHub installs can update each other. APKs from the preview workflow and local debug builds use a different signing key, so they cannot be installed over a release build (or the other way round) without uninstalling first. Export a backup before switching.

## Building an Android Debug APK

To build a standalone debug APK locally without relying on cloud services:

1. **Prerequisites**:
   - Java Development Kit (JDK 17)
   - Android SDK and platform tools installed
   - `ANDROID_HOME` environment variable configured

2. **Generate native Android project**:
   ```bash
   npx expo prebuild --platform android
   ```

3. **Build the debug APK using Gradle**:
   ```bash
   cd android
   ./gradlew assembleDebug
   ```

4. **Locate the APK**:
   The output APK will be at `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## Tech Stack

- **Framework**: [React Native](https://reactnative.dev/) with [Expo SDK 57](https://docs.expo.dev/)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Native Storage**: `expo-sqlite` (SQLite 3)
- **Web Storage**: IndexedDB (API-compliant with native store)
- **Icons**: `lucide-react-native`
- **Device Utilities**: `expo-haptics`, `expo-keep-awake`, `expo-crypto`, `expo-sharing`, `expo-document-picker`

---

## Documentation & Provenance

- [Product Roadmap](ROADMAP.md)
- [Changelog](CHANGELOG.md)
- [Release & Verification Checklist](docs/release-checklist.md) (including signing and publishing)
- [Navigation Model](docs/navigation.md)
- [Platform Dispatch](docs/platform-dispatch.md)
- [Multi-Gym Tracking & Machine Isolation Design Spec](docs/superpowers/specs/2026-09-10-multi-gym-tracking-design.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Third-Party Notices](THIRD_PARTY_NOTICES.md)
- [Data & Asset Provenance](docs/data-provenance.md)
- [Exercise Library Source Registry](docs/exercise-library-sources.md)

---

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
