# Platform dispatch

Lifts targets Android, iOS, and web from one React Native codebase. This page is
the single reference for how platform-specific code is selected (ARCH-08).

## Rules

1. **Module selection uses Metro platform extensions.** Name the platform files
   `name.web.ts`, `name.native.ts`, `name.android.ts`, or `name.ios.ts`, and let
   Metro resolve them. Base files (`name.ts`) exist only as the Node/test-entry
   fallback and must not choose a variant at runtime.
2. **`Platform.OS` is reserved for behavior inside one module** (haptics, native
   driver, keyboard behavior, sharing APIs, alerts). It must not be used to pick
   between two module implementations.
3. **DOM capability checks are allowed only in `*.web.ts` modules** (plus the one
   documented exception in `src/utils/export.ts`, where the browser download path
   is a capability check on a module shared by every platform). ESLint enforces
   this with `no-restricted-syntax` on `typeof document`.
4. **Environment detection can stay when it is behavior, not selection.** For
   example `restNotifications.isExpoGoAndroid()` probes the runtime to decide
   whether local notifications are available; that is not module dispatch.

## Matrix

| Family | Base (`*.ts`, Node/tests) | Android | iOS | Web |
| --- | --- | --- | --- | --- |
| Database | `db.ts` re-exports `contract` + `db.native` | `db.native.ts` | `db.native.ts` | `db.web.ts` |
| Backup save | `saveBackup.ts` re-exports `saveBackup.web` + common | `saveBackup.native.ts` | `saveBackup.native.ts` | `saveBackup.web.ts` |
| Backup pick | `pickBackup.ts` re-exports `pickBackup.web` | `pickBackup.native.ts` | `pickBackup.native.ts` | `pickBackup.web.ts` |
| CSV pick | `pickCsv.ts` re-exports `pickCsv.web` | `pickCsv.native.ts` | `pickCsv.native.ts` | `pickCsv.web.ts` |
| Health export | `health/index.ts` (native provider) | `health/index.ts` | `health/index.ts` | `health/index.web.ts` |
| Rest notifications | `restNotifications.ts` (no-op + detection) | `restNotifications.android.ts` (rest-alarm module) | `restNotifications.ios.ts` (expo-notifications) | `restNotifications.web.ts` |
| Workout reminders | `workoutReminders.ts` (`workoutRemindersSupported()` false, sync resolves `'unsupported'`) | `workoutReminders.android.ts` (rest-alarm module: `AlarmManager` alarms and framework notifications, no `expo-notifications`; logic in `workoutRemindersAndroid.ts`) | `workoutReminders.ios.ts` (expo-notifications, date-triggered, ids `workout-reminder-*`) | `workoutReminders.web.ts` (unsupported) |
| Rest sound | `restSound.ts` (no-op) | `restSound.ts` (the rest-alarm module plays it) | `restSound.ts` (the rest notification plays it) | `restSound.web.ts` (Web Audio tone) |
| Exact alarms | `exactAlarms.ts` (unsupported no-op) | `exactAlarms.android.ts` | `exactAlarms.ts` | `exactAlarms.ts` |
| Glass surface | `GlassSurface.tsx` (optical material) | `GlassSurface.tsx` | `GlassSurface.ios.tsx` (system Liquid Glass on iOS 26+) | `GlassSurface.web.tsx` (backdrop blur, Chromium rim refraction) |
| Glass group | `GlassGroup.tsx` (plain view) | `GlassGroup.tsx` | `GlassGroup.ios.tsx` (`GlassContainer` merge) | `GlassGroup.tsx` |
| Share text | `shareText.ts` re-exports `shareText.web` | `shareText.native.ts` (`Share.share`) | `shareText.native.ts` | `shareText.web.ts` (`navigator.share`, then clipboard) |
| Save text file | `saveTextFile.ts` re-exports `saveTextFile.web` | `saveTextFile.native.ts` (cache file + share sheet) | `saveTextFile.native.ts` | `saveTextFile.web.ts` (anchor download) |
| Gradient background | `backgroundImage.ts` (`experimental_backgroundImage`) | `backgroundImage.ts` | `backgroundImage.ts` | `backgroundImage.web.ts` (`backgroundImage`) |

Notes:

- Metro prefers the most specific extension: `.android.ts`/`.ios.ts` beat
  `.native.ts`, which beats the base `.ts`. Web uses `.web.ts`.
- Base files run under Node tests, so they must stay import-safe (no native
  module loads at module scope and no DOM assumptions).
- `health/index.ts` is deliberately both the native implementation and the Node
  fallback: its provider/store imports are lazy loads, not platform selection.
- The glass files live in `src/components/glass/`. Their base files are both the
  Android implementation and the Node fallback (static styles only, no native
  modules). The iOS variant loads `expo-glass-effect`, which ships no Android
  code, so the F-Droid build is unaffected. Web `*.web.tsx` modules may probe the
  DOM like `*.web.ts` ones.
- Sheets, dialogs and menus take their material from `src/components/sheetChrome.ts`,
  a static style (opaque regular glass with rim light and sheen) that is the same
  on every platform; only its sheen goes through the `backgroundImage` dispatch.
  The `GlassSurface` variants are kept for the floating layer: the dock, the
  session capsule, the logger header and the rest capsule.

## Adding a platform-specific module

1. Create the `*.native.ts`/`*.android.ts`/`*.ios.ts`/`*.web.ts` variants.
2. Add a base `*.ts` that re-exports a Node-safe variant, with a header comment
   pointing here.
3. Keep the exported entry points identical across variants.
4. `tests/unit/platform-dispatch.test.ts` asserts entry-point parity and fails if
   a base file starts doing runtime selection.
