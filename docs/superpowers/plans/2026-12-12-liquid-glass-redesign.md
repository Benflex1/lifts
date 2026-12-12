# Obsidian (Liquid Glass) Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle Lifts into the "Obsidian" identity: black canvas, glass for the floating layer, chalk type, condensed numerals, spring motion — with no behaviour change.

**Architecture:** Tokens in `src/theme` drive every surface. A small glass kit in `src/components/glass` draws the material per platform (system Liquid Glass on iOS 26+, refracting backdrop glass on web, optical styles on Android and as the Node fallback) and supplies press, travel and pop motion on `Animated`. Screens adopt the kit; modals adopt shared sheet chrome.

**Tech Stack:** Expo SDK 57, React Native 0.86 (new architecture), react-native-web 0.21, `Animated`, `react-native-svg` (existing), `expo-glass-effect` ~57.0.5 (new, iOS-only native code), `expo-font` (existing), Barlow Semi Condensed (OFL, bundled).

**Spec:** `docs/superpowers/specs/2026-12-12-liquid-glass-redesign-design.md`

## Global Constraints

- No storage, migration, backup or data-shape changes. No behaviour changes.
- No new Android native code; the F-Droid from-source build must stay untouched (no Skia, no expo-blur).
- Canvas `#000000`; no decorative gradients or glows on the canvas.
- Chromatic accent is Arc `#78C2FF` for live state only; primary interactive is Chalk `#F5F5F2` with black text on it.
- Theme colours stay 6-digit hex (callers append alpha suffixes).
- Touch targets ≥ 44 px in the logger; never smaller than today.
- Raw touchables outside `ui.tsx` carry `accessibilityLabel` and `accessibilityRole` in the tag (A11Y-06 scan).
- Platform modules follow `docs/platform-dispatch.md`: `.ios/.web` variants, base file is Node-safe.
- Springs: press ω16 ζ0.6, travel ω14 ζ0.75, drag ω40 ζ1, pop ω20 ζ0.45, sheet ω15 ζ0.9 (mass 1, stiffness ω², damping 2ζω).
- Reduce Motion: springs settle instantly. Reduce Transparency / no backdrop support: glass opaque.
- Strings asserted by tests stay as they are.

## Review Focus

- Font files fail to load (offline web first visit, corrupt asset): the app must still render with system fonts after a short wait, not hang on the splash. → Task 1 test `fontGate resolves on error and on timeout`.
- Very narrow or very wide screens (320 px phone, desktop web): the dock lens must stay aligned with its tab. → Task 4 test `lensFrame` for widths 320 and 1280.
- A drag across the dock that ends outside it: the nearest valid tab is selected, never an out-of-range index. → Task 4 test `tabIndexAt` clamps.
- A tiny glass element (24 px) or a zero-sized one before layout: the refraction map builder must not divide by zero or produce NaN. → Task 2 test `buildDisplacementField` for 0×0 and 24×24.
- Reduce Transparency on: every glass material resolves to an opaque fill. → Task 2 test `resolveGlassMaterial(..., { reduceTransparency: true })`.

---

### Task 1: Tokens, motion presets and the display face

**Files:**
- Modify: `src/theme/index.ts`
- Create: `src/theme/motion.ts`, `src/theme/fonts.ts`, `src/theme/fontGate.ts`, `assets/fonts/BarlowSemiCondensed-{Medium,SemiBold,Bold}.ttf`, `licenses/Barlow-OFL.txt`
- Modify: `App.tsx` (load fonts before the main shell), `THIRD_PARTY_NOTICES.md`
- Test: `tests/unit/theme-tokens.test.ts`

**Interfaces:**
- Produces: `colors` (same keys as today plus `live`, `liveSoft`, `canvas`, `glassStroke`), `fonts.display.{medium,semibold,bold}` family names `'LiftsDisplay-Medium' | 'LiftsDisplay-SemiBold' | 'LiftsDisplay-Bold'`, `type.{display,largeTitle,title,headline,body,subhead,caption,label,number}`.
- Produces: `springConfig(omega: number, zeta: number): { stiffness: number; damping: number; mass: 1 }` and `springs.{press,travel,drag,pop,sheet}` in `src/theme/motion.ts`.
- Produces: `fontGate(load: () => Promise<unknown>, timeoutMs: number): Promise<'loaded' | 'failed' | 'timeout'>`.

- [ ] Step 1: Write `theme-tokens.test.ts`: `springConfig(16, 0.6)` → `{ stiffness: 256, damping: 19.2, mass: 1 }`; every `colors` value matches `/^#[0-9A-F]{6}$/i` (except `overlay`); WCAG contrast of `text` on `bg` ≥ 15, `textSecondary` ≥ 7, `textMuted` ≥ 4.5, `live` ≥ 7; `onPrimary` on `primary` ≥ 15; `fontGate` resolves `'failed'` for a rejecting loader and `'timeout'` for a never-resolving loader with `timeoutMs: 10`.
- [ ] Step 2: Run `npm test` — fails (modules missing).
- [ ] Step 3: Implement tokens per the spec's colour table; `primary` = Chalk, `onPrimary` = `#000000`; `motion.ts`; `fonts.ts` (family names only, Node-safe); `fontGate.ts`.
- [ ] Step 4: Wire `useFonts` in `App.tsx` via `fontGate` with a 1500 ms ceiling, falling back to system fonts.
- [ ] Step 5: Run `npm test && npm run typecheck && npm run lint` — pass. Commit `feat(theme): Obsidian tokens, motion presets and display face`.

### Task 2: Glass material kit

**Files:**
- Create: `src/components/glass/materials.ts`, `refraction.ts`, `backgroundImage.ts`, `backgroundImage.web.ts`, `GlassSurface.tsx`, `GlassSurface.ios.tsx`, `GlassSurface.web.tsx`, `useAccessibilityPrefs.ts`, `GlassPressable.tsx`, `index.ts`
- Modify: `package.json` (`expo-glass-effect` ~57.0.5), `eslint.config.mjs` (`*.web.{ts,tsx}` may probe the DOM), `docs/platform-dispatch.md` (new family row)
- Test: `tests/unit/glass-materials.test.ts`, `tests/unit/platform-dispatch.test.ts` (parity row)

**Interfaces:**
- Produces: `type GlassMaterial = 'regular' | 'clear' | 'chalk' | 'live'`; `resolveGlassMaterial(material, { reduceTransparency: boolean }): { backgroundColor: string; borderColor: string; boxShadow: string; sheen: string | null }`.
- Produces: `buildDisplacementField(width, height, radius, bezel, bend): { data: Uint8ClampedArray; scale: number }` (RGBA, R/G encode x/y pull around 128).
- Produces: `<GlassSurface material radius style interactive>` (View-like, children), `<GlassPressable onPress accessibilityLabel accessibilityRole swell?: number material? radius?>`, `useAccessibilityPrefs(): { reduceMotion: boolean; reduceTransparency: boolean }`.

- [ ] Step 1: Tests — opaque `backgroundColor` alpha `FF` for every material under reduce transparency; `regular` translucent otherwise; displacement for 0×0 returns empty data and finite scale; at the centre of a 200×100 r=50 field pull is 0 (R=G=128); at the left edge midpoint R > 128 (pulls inward, +x) and G = 128.
- [ ] Step 2: Run — fails.
- [ ] Step 3: Implement. Pull profile `bend × (1 − √((2 − x)·x))` over the bezel; optics via inset `boxShadow` (upper-left rim, lower-right echo, fresnel ring) and a top sheen gradient; iOS variant uses `GlassView` when `isLiquidGlassAvailable() && isGlassEffectAPIAvailable()` and transparency is not reduced; web variant adds `backdrop-filter` (Chromium: SVG `feDisplacementMap` from the field, cached per size) set through the DOM node.
- [ ] Step 4: `npm test && npm run typecheck && npm run lint` pass. Commit `feat(glass): material kit with native, web and optical glass`.

### Task 3: Shared controls in `ui.tsx`

**Files:**
- Modify: `src/components/ui.tsx`
- Test: `tests/unit/glass-lens.test.ts`, existing `app-touchable`, `modal-accessibility` tests

**Interfaces:**
- Consumes: Task 2 kit, Task 1 springs.
- Produces: `lensFrame(index, count, width, inset): { x: number; width: number }`; restyled `ScreenHeader` (display title), `IconButton` (glass, same props), `SegmentedControl` (travelling lens, same props), `Chip` (same props), `SectionHeader`, `ActionSheet` (glass sheet, same props), new `GlassButton({ label, onPress, icon?, tone: 'chalk' | 'glass' | 'danger', size: 'md' | 'lg', accessibilityLabel? })`.

- [ ] Step 1: Tests for `lensFrame` (count 4, width 320, inset 4 → index 0 `{x: 4, width: 78}`; index 3 `{x: 238, width: 78}`; width 1280 index 2 aligned).
- [ ] Step 2–4: Implement; run all tests; commit `feat(ui): glass controls and travelling lens`.

### Task 4: App shell — dock, live capsule, banners

**Files:**
- Create: `src/components/GlassDock.tsx`, `src/components/ScrollEdgeFade.tsx`
- Modify: `App.tsx`, `src/components/ActiveWorkoutMiniBar.tsx`, `DraftResumeBanner.tsx`, `ReadOnlyBanner.tsx`, `PersistenceErrorBanner.tsx`
- Test: `tests/unit/glass-dock.test.ts`

**Interfaces:**
- Produces: `tabIndexAt(x: number, width: number, count: number): number` (clamped 0…count−1); `<GlassDock tabs selected onSelect>`; `DOCK_CLEARANCE` (px of content padding needed above the dock).

- [ ] Step 1: Tests: `tabIndexAt(-20, 320, 4) === 0`, `tabIndexAt(400, 320, 4) === 3`, `tabIndexAt(170, 320, 4) === 2`.
- [ ] Step 2–4: Implement the floating dock with lens travel, drag-to-scrub with selection haptic, scroll-edge fade, live capsule (Arc dot pulse only while live and not reduce-motion), and screen padding using `DOCK_CLEARANCE`. Commit `feat(shell): glass dock and live session capsule`.

### Task 5: Workout tab

**Files:** `src/screens/WorkoutScreen.tsx`, `workoutStyles.ts`, `workout/RoutineCard.tsx`, `workout/WeekSummaryCard.tsx`, `src/components/ProgramCard.tsx`
- [ ] Restyle per spec (hero rotation card, day beads, glass empty-workout button, slate routine cards with round glass play button, glass folder chips). Keep labels `t('workout.startRoutineOf')` etc. Run tests; screenshot web; commit `feat(workout): Obsidian workout tab`.

### Task 6: Active workout logger

**Files:** `src/screens/activeWorkoutStyles.ts`, `activeWorkout/WorkoutHeader.tsx`, `ActiveWorkoutScreen.tsx`, `src/components/ActiveExerciseCard.tsx`, `ActiveSetRow.tsx`, `RestTimerOverlay.tsx`, `PRCelebrationToast.tsx`, `SwipeableSetRow.tsx`
- Produces: `<SetBead checked onPress accessibilityLabel>` in `src/components/SetBead.tsx` (pop spring on check).
- [ ] Restyle per spec; header texts `Duration`/`Volume`/`Sets`/`6 / 10` stay as single text nodes; labels `Complete set N`, `Skip rest`, `Increase rest timer by 30 seconds` unchanged. Rest capsule with SVG Arc ring. Run tests; screenshot; commit `feat(logger): glass logger, set bead and rest capsule`.

### Task 7: History, Exercises, Progress

**Files:** `src/screens/historyStyles.ts`, `history/HistoryCard.tsx`, `HistoryScreen.tsx`, `ExercisesScreen.tsx`, `src/components/ExerciseListRow.tsx`, `ExerciseFilterBar.tsx`, `AnalyticsScreen.tsx`, `analytics/*.tsx`, chart colours in `ProgressionCurveView.tsx`/`ProgressCharts.tsx`
- [ ] Restyle per spec; glass search capsule; Arc primary series. Run tests; screenshot; commit `feat(screens): Obsidian history, library and progress`.

### Task 8: Sheets and modals

**Files:** `src/components/sheetChrome.ts` (shared styles: scrim, sheet, handle, header, title, footer), every `*Modal.tsx` and the two activeWorkout menus
- [ ] Move modal containers to the shared chrome; replace hard-coded hex colours with tokens. Run tests; screenshot one sheet; commit `feat(modals): glass sheet chrome`.

### Task 9: Verification and docs

- [ ] `npm test && npm run test:integration && npm run typecheck && npm run lint && npm run format:check`.
- [ ] `npx expo export --platform web` and screenshot each tab, the logger and a sheet in headless Chromium at 390×844.
- [ ] Update `CHANGELOG.md` (Unreleased), `README.md` (theme line), `docs/platform-dispatch.md`. Commit `docs: Obsidian redesign notes`.
