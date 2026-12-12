# Lifts visual redesign: Obsidian

Date: 2026-12-12 · Branch: `feature/liquid-glass-redesign`

## Intent

Give Lifts a premium, coherent visual identity inspired by Apple's Liquid Glass, using
[bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass) as the design and
interaction reference. The app should look like a carefully made instrument for lifting, not a
generic tracker with a glass skin. All behaviour, the local-first storage model and user data stay
exactly as they are.

The owner asked for:

- a predominantly black theme, with no decorative background gradients and no heavy glow;
- authentic Liquid Glass (lensing, rim light, fluid morphing), not blur-and-transparency
  glassmorphism;
- fluid, natural motion and satisfying micro-interactions;
- readability and usability during workouts;
- one design across Android, iOS and Web, with platform-appropriate adaptations;
- freedom to rethink layout, navigation, hierarchy, spacing, typography and interaction.

## What the reference teaches

The reference is a React-for-web kit drawn by a WebGL2 engine. Its look comes from a few ideas
that are worth carrying over, rather than its code (which is web-only and must not be ported):

1. **Glass is an object, not a filter.** Each surface is a signed-distance shape with a bevel.
   Light comes from that bevel: a bright rim line from the upper left with a fainter echo on the
   lower right, a fresnel brightening at the edge, a darker band just inside the rim, and a
   faint top reflection.
2. **Refraction lives at the rim.** The centre shows the backdrop nearly unchanged; within the
   bevel, each point reads the backdrop further inward
   (`pull = bend × (1 − √((2 − x)·x))`, x = share of the bevel in from the edge).
3. **Glass is alive under the finger.** Presses swell the glass on an under-damped spring
   (ω 16, ζ 0.6). Selection lenses travel between options on ω 14, ζ 0.75, swelling while they
   move (width +12 %, height up to +35 %) and clearing as they travel. Dragged lenses follow on a
   stiff spring (ω 40, ζ ≈ 1).
4. **Each component does one thing.** Press, travel, flow, hold, rise, arrive: motion explains what
   changed.
5. **Reduced motion freezes springs at their target; missing GPU features fall back to plain
   surfaces.**

## Goals

- A recognisable identity: black canvas, glass instruments, chalk-white type, condensed numerals.
- Liquid Glass reserved for the layer that floats above content (navigation, the live session,
  controls, sheets), as Apple's guidance does. Content stays solid, quiet and legible.
- Real glass where the platform can draw it: native Liquid Glass on iOS 26+, refracting
  backdrop glass on Chromium web; a lit optical material everywhere else.
- Fluid, consistent motion from one set of spring presets.
- No regressions: every test, type check and lint rule keeps passing; no change to storage,
  migrations, backups or the F-Droid build.

## Non-goals

- New features or data model changes.
- A light theme.
- Rewriting navigation to a router (the four-tab model in `docs/navigation.md` stays).
- Hand-rebuilding every one of the ~27 modals' internal layouts. Their chrome and colours move to
  the new system; the deepest internals keep their structure.

## Anti-goals (failure even if it "works")

- Glass on everything, including list rows and cards. Glass marks what floats and what you touch.
- Decorative gradients or glows on the canvas.
- Lower contrast or smaller touch targets in the logger than today (44–54 px stays the floor).
- Animations that delay a set being logged, or that keep running at rest.
- A native dependency that F-Droid cannot build from source.

## Constraints found in the project

- **F-Droid builds Android from source** (`buildFromSource: [".*"]`, `scandelete: node_modules`,
  prebuild deletes `local-maven-repo`). Prebuilt native binaries (Skia) and JitPack-only
  artifacts (expo-blur's Android BlurView) are a build risk.
- **Android minSdk 26.** `RenderEffect` blur needs 31; inset `boxShadow` needs a newer API level.
  Rim lights must degrade to a hairline on old devices.
- **Node unit tests stub `react-native`.** New UI modules imported by tested components must be
  import-safe in Node or mockable, and platform files follow `docs/platform-dispatch.md`.
- **A11Y-05/06:** interactive elements need labels and roles; raw touchables outside `ui.tsx` must
  carry `accessibilityLabel` and `accessibilityRole` in the tag.
- **Offline web shell.** Anything added to web must be bundled and cached; no CDN fonts.
- **Locales en/de**, Latin script only.

## Approaches considered

| | Approach | Trade-offs |
|---|---|---|
| **A (chosen)** | **Native-first hybrid.** iOS 26+: system Liquid Glass via `expo-glass-effect` (iOS-only native code, nothing for Android). Web: refracting backdrop glass (SVG displacement map in `backdrop-filter`, Chromium) with a blur fallback elsewhere. Android and older iOS: an optical material drawn with native styles (inset box shadows for the rim and fresnel, a gradient sheen, a dense tint). Motion on React Native `Animated` with native-driver springs. | Authentic glass where the OS can draw it, cheap static styles elsewhere, no new Android native code, no F-Droid risk. Android has no true backdrop refraction; scroll-edge fades keep it clean. |
| B | Skia runtime shader everywhere (`@shopify/react-native-skia`). | Same shader on every platform, but prebuilt Skia binaries break the F-Droid from-source build, CanvasKit adds megabytes to the offline web shell, and backdrop capture in RN means snapshotting views every frame. Rejected. |
| C | Blur glassmorphism (`expo-blur` + translucency). | The look the owner explicitly does not want; Android blur depends on a JitPack artifact and needs `BlurTargetView` wrappers. Rejected. |

Motion: `react-native-reanimated` was considered and not added. `Animated` springs on the native
driver cover press, travel and sheet motion, and avoid another native module, a Babel plugin and
F-Droid build time.

## Identity: Obsidian

Obsidian is volcanic glass: black, glossy, cut to an edge. Lifts becomes a black instrument with
glass controls, chalk-white type and condensed numerals that read like plate stampings.

### Colour

| Name | Hex | Role |
|---|---|---|
| Obsidian | `#000000` | Canvas. True black, OLED-friendly. |
| Slate | `#111113` / `#18181B` / `#202024` | Content surfaces, raised and control levels. |
| Chalk | `#F5F5F2` | Primary ink and the primary action (chalk-white glass with black text). |
| Steel | `#A1A1A6` / `#6E6E73` | Secondary and tertiary ink. |
| Arc | `#78C2FF` | The one chromatic accent: anything live (session running, rest countdown, progress). |

Semantic colours keep their meaning and are tuned for black: PR gold `#F2C14E` (plus the existing
silver/bronze ranks), success `#5BD99B` for positive deltas, amber `#F5B544` for warm-ups, deload
and the last seconds of rest, danger `#FF5F57`, superset violet `#A994FF`. Superset group colours
keep their palette.

The interactive primary moves from blue to chalk. Colour now means something: Arc is live, gold is
a record, red is destructive. Everything else is monochrome.

### Type

- **Display: Barlow Semi Condensed** (OFL, bundled as Medium, SemiBold, Bold). Screen titles, hero
  names, and every number that matters: weights, reps, timers, stats. Condensed figures fit the
  logger's columns and echo stamped plate numerals; `tnum` keeps timers steady.
- **Text: the platform system face** (SF Pro, Roboto, system-ui) for body, labels and controls,
  so long text stays native and fully legible.
- Scale: display 44, large title 34, title 24, headline 17, body 15, subhead 13, caption 12.
  Column headers and labels use sentence-case caption weight, not tracked all-caps.

### Materials

| Material | Use | Drawing |
|---|---|---|
| Regular glass | Dock, live capsule, rest capsule, top bars, sheets, menus | Dense smoke tint; rim light, fresnel edge and top sheen; backdrop blur + refraction where supported. |
| Clear glass | Selection lenses, icon buttons over content | Low tint; strong rim; shows what is behind. |
| Chalk glass | Primary actions ("Start", "Finish", set complete) | Chalk tint with black text; the rim light still reads. |
| Slate | Cards and list content | Solid surface, hairline edge with a 1 px top highlight. Never glass. |

### Motion

Spring presets from the reference, converted to `Animated.spring` (mass 1, stiffness ω², damping
2ζω):

| Preset | ω / ζ | Used for |
|---|---|---|
| press | 16 / 0.6 | Glass swelling under a finger and settling back. |
| travel | 14 / 0.75 | Selection lens moving between tabs or segments. |
| drag | 40 / 1 | Lens following a finger across the dock. |
| pop | 20 / 0.45 | Set-complete bead, toasts arriving. |
| sheet | 15 / 0.9 | Sheets rising and settling. |

Reduce Motion: springs jump to their targets and only opacity fades remain. Reduce Transparency
(iOS) or no backdrop support: glass draws opaque.

## Surfaces

### App shell: the dock

The bottom bar becomes a floating glass dock, inset from the screen edges. A clear-glass lens sits
under the selected tab and travels to a new one with the swell-and-settle motion; a finger can drag
the lens across the dock to scrub tabs, with a selection haptic on each change. Content scrolls
under the dock and fades out through a short scroll-edge gradient.

When a workout is minimised, the live session capsule (today's mini bar) sits directly above the
dock as a second glass body: a pulsing Arc dot, the workout name, the running clock and the rest
countdown. On iOS 26 both bodies sit in one `GlassContainer` so the system melts them together.
The paused-draft banner uses the same capsule.

```
│ content scrolls under …          │
│░░░░░░░░░ scroll-edge fade ░░░░░░░│
│ ╭──────────────────────────────╮ │
│ │ ● Push A     24:10  Rest 1:12 ⌃│ │  live capsule
│ ╰──────────────────────────────╯ │
│ ╭──────────────────────────────╮ │
│ │ (Workout) History Library Progress │  dock + travelling lens
│ ╰──────────────────────────────╯ │
```

### Screen headers

Large condensed titles on black, a quiet subtitle line, glass icon buttons on the right.

### Workout

The "up next" rotation card leads, with the routine name in display type, the rotation track and a
chalk "Start" button. The week strip becomes a row of day beads (chalk when trained, ringed for
today) with condensed stats below. The empty-workout action becomes a glass button. Routine
cards are slate with a round glass play button on the right instead of a full-width bar, so the
list scans faster. Folder chips are glass with a travelling selection lens.

### Active workout logger

- A glass top bar: minimise, workout name and gym, menu, and a chalk "Finish" button.
- A live strip under it: clock (Arc), volume and sets in condensed numerals, then a thin Arc
  progress line.
- Exercise cards stay slate. Set rows get recessed number wells with condensed figures and a
  44 px **set bead**: ringed glass when open, solid chalk with a black check when done, popping on
  the `pop` spring with a success haptic.
- The rest timer becomes a glass capsule with an Arc ring that drains, a large condensed
  countdown, −30/+30 and skip; it turns amber for the last three seconds.
- PR toasts arrive as glass capsules with a gold rim.

### History, Exercises, Progress

History cards are slate with condensed stat figures. The Exercises search field becomes a glass
capsule. The Progress section switcher uses the travelling lens. Charts take Arc for the primary
series.

### Sheets and menus

The shared `ActionSheet` and modal chrome become glass sheets: rim-lit top edge, grab handle,
grouped rows at 52 px, a `sheet` spring to rise. Modals pick up the new colours through tokens and
the shared sheet styles.

## Platform matrix

| | iOS 26+ | iOS < 26 | Android | Web (Chromium) | Web (Firefox/Safari) |
|---|---|---|---|---|---|
| Glass body | System Liquid Glass | Optical material | Optical material | Optical + backdrop blur + rim refraction | Optical + backdrop blur |
| Merge of capsule and dock | System merge (`GlassContainer`) | Separate bodies | Separate bodies | Separate bodies | Separate bodies |
| Rim light | System | Inset shadows | Inset shadows (hairline on old API levels) | Inset shadows | Inset shadows |
| Motion | Native-driver springs | Same | Same | JS springs | JS springs |

## Accessibility and performance

- Contrast: body text ≥ 7:1 on black; secondary ≥ 4.5:1; Arc and chalk on black far above that.
- Touch targets stay 44–54 px; glass never makes a target smaller.
- Reduce Motion and Reduce Transparency are honoured, as described above.
- Labels and roles stay on every control (A11Y-05/06).
- No animation loop runs at rest; the live dot pulse runs only while a session is live and stops
  under Reduce Motion.
- Glass is not used in long lists. Optical glass is static styles; web refraction maps are built
  once per size and cached.

## Verification

- Unit and integration tests, typecheck and lint stay green; test mocks are updated where
  components gain new imports.
- The web export is screenshotted in headless Chromium for each tab, the logger and a sheet.
- Native builds cannot be run in this environment, so iOS 26 glass and Android optics are written
  to the documented APIs and flagged for on-device checks.

## Builder's calls

- Exact tint alphas, shadow radii and the refraction strength, tuned against screenshots.
- Which modals get bespoke layout work beyond the shared chrome, after the main surfaces land.
- Copy is kept unless a change clearly helps; strings the tests assert stay as they are.
