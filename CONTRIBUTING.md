# Contributing to Lifts

Thank you for contributing to Lifts! Lifts is a free, local-first, open-source gym workout tracker built with React Native and Expo.

---

## 1. Prerequisites & Toolchain

- **Node.js**: v22.5.0 or higher (Node 24 recommended; see `.nvmrc`)
- **npm**: v9.0.0 or higher
- **Expo CLI**: bundled via local dependencies
- **Git**: modern git client

---

## 2. Getting Started

1. Fork the repository and clone your fork locally:
   ```bash
   git clone https://github.com/<your-username>/lifts.git
   cd lifts
   ```

2. Perform a clean dependency installation:
   ```bash
   npm ci
   ```

3. Start the Expo development server:
   ```bash
   npm start
   ```

4. For physical device testing over LAN or tunnel:
   ```bash
   npm run tunnel
   ```
   The default tunnel is container-safe; in headless environments, use the printed public URL instead of relying on a QR code. Use `npm run tunnel:ngrok` for the classic Ngrok alternative.

---

## 3. Testing & Verification Requirements

Every change must pass our verification suite before submitting a pull request:

```bash
# 1. Lint (errors block CI; warnings are tracked in the audit backlog)
npm run lint

# 2. Formatting check
npm run format:check

# 3. Type check
npm run typecheck

# 4. Type check the test suite
npm run typecheck:tests

# 5. Fast unit tests
npm test

# 6. Cross-platform integration tests (Native SQLite + Web IndexedDB)
npm run test:integration

# 7. Web production export smoke test (with the manifest and service worker)
npx expo export --platform web --output-dir dist-audit-web
node scripts/postprocess-web-export.mjs dist-audit-web
```

Run `npm run format` before committing to apply the shared Prettier configuration.

### Repeated runs

- Lint, the formatting check and both type checks keep a cache in `node_modules/.cache`, so a second run only looks at what changed. `npm ci` clears it, and CI always starts without one. Delete that folder if a result looks stale, for example after updating an ESLint plugin with `npm install`, or if Prettier reports an invalid cache file.
- `npm run test:coverage` runs the unit and the integration tests. Run it instead of `npm test` and `npm run test:integration`, not after them.
- To run one test file: `node --experimental-test-module-mocks --import tsx --test tests/unit/<name>.test.ts`.

### Coverage scope

`npm run test:coverage` enforces thresholds over modules executed by the Node test suite. It does not measure all application source files: an unimported screen or app shell is absent from the denominator. The generated LCOV report is ignored by Git and uploaded as a CI artifact. Use component regressions and the emulator journey to verify wiring; these percentages do not establish complete UI, accessibility, or device-performance coverage.

### End-to-end smoke journey

The device-level journey (start a routine, log a set, minimize, resume, finish) lives in `.maestro/smoke-journey.yml` and runs on an Android emulator in CI (`.github/workflows/e2e.yml`). It runs for relevant pull requests into `main` or `develop`, and relevant pushes to those branches. Branch protection must require `emulator-journey` to make it a merge gate.

With a device or emulator connected and the app installed, run it locally:

```bash
maestro test .maestro/smoke-journey.yml
```

---

## 4. Architecture & Design Rules

When contributing code, adhere strictly to these core principles:

1. **Strict Zero Emojis Policy**:
   - Do not use emojis in source code, commit messages, comments, PR descriptions, or documentation.

2. **Durable, Local-First Persistence**:
   - All changes must be durable before UI feedback confirms an action.
   - Native storage uses SQLite (`src/database/nativeStore.ts`); web storage uses IndexedDB (`src/database/webStore.ts`).
   - Both stores must adhere to the contract defined in `src/database/contract.ts`.

3. **Storage Migrations & Backward Compatibility**:
   - Never write non-versioned schema changes.
   - All SQLite migrations must use numbered sequential steps with transactional rollback safety (`src/database/migrations.ts`).
   - User database snapshots must never lose existing workouts, routines, or settings on upgrade.

4. **Data Integrity**:
   - Canonical weights are stored in kilograms (`kg`).
   - `0 kg` is a valid, distinct weight (e.g. bodyweight exercises). Never coerce 0 to null or default weights.
   - PRs and previous-set suggestions must only be derived from completed workout sets (`is_completed = 1`). Drafts must never affect statistics.

5. **Cross-Platform Accessibility**:
   - Ensure all touch targets are at least 44x44 pt.
   - Provide appropriate `accessibilityRole` and `accessibilityLabel` attributes on all touchable elements.

6. **Platform Dispatch**:
   - Select platform-specific modules with Metro file extensions (`*.native.ts`, `*.android.ts`, `*.ios.ts`, `*.web.ts`); base `.ts` files are Node/test fallbacks only.
   - Reserve `Platform.OS` for in-module behavior differences. See [docs/platform-dispatch.md](docs/platform-dispatch.md).

7. **Translations (English and German)**:
   - Every user-visible string lives in a catalog under `src/i18n/messages/` (`common`, `nav`, `workout`, `logger`, `history`, `exercises`, `progress`, `settings`, `routines`, `data`, `dialogs`). Each file exports `en` and `de` with the same keys and the same `{placeholder}` names. Keys are `area.name`, in lower camel case, and a key lives in one file only.
   - In a component, read `const { t, tn } = useI18n()`. `t('key', { name })` fills placeholders. `tn('key', count)` picks `key.one` or `key.other` and fills `{count}`. Write one key per sentence; never build a sentence from translated pieces.
   - In a pure module (a formatter, validator or label table), take a trailing optional `t: Translate = englishTranslate` parameter from `src/i18n` and let the React caller pass its `t`. Do not call `t` at module load time, and make anything memoised that holds translated text depend on `t`.
   - Stored and compared values (ids, set types, setting values, CSV column names) stay English; only their display labels are translated. Dates and numbers go through `formatDate` and `formatNumber` in `src/utils/dates.ts`.
   - German uses "du", the catalog's terms (Training, Satz, Wdh., Übung, Routine, Studio) and short forms where space is tight (tab labels, chips, column headers).
   - Adding a language takes more than a catalog: its code in the `Locale` union, `SUPPORTED_LOCALES` and `catalogs` (`src/i18n/catalog.ts`), a default format locale in `DEFAULT_FORMAT_LOCALE` (`src/i18n/detectLocale.ts`), a `LocalePreference` value and its parser (`src/workout/preferences.ts`), an option and label in Settings, an entry in every message file, and a plural rule if the language does not follow "one / other" (`translatePlural` picks `.one` only for a count of 1).
   - `tests/unit/i18n-coverage.test.ts` fails when `en` and `de` differ, when a file in `TRANSLATED_FILES` (`tests/helpers/translatedFiles.ts`) contains a literal English string, and when a file under `src/` is in neither `TRANSLATED_FILES` nor the exclusion list. Add a new file to `TRANSLATED_FILES`, or to the exclusion list with the reason it needs no translation.

---

## 5. Submitting Pull Requests

1. Create a focused feature branch:
   ```bash
   git checkout -b feature/my-improvement
   ```
2. Commit your changes using conventional, atomic commit messages:
   ```bash
   git commit -m "feat: descriptive message in lowercase without emojis"
   ```
3. Run the full verification suite (`npm run lint && npm run format:check && npm run typecheck && npm run typecheck:tests && npm test && npm run test:integration`).
4. Push your branch to GitHub and open a Pull Request against `main`.
5. Clearly describe the motivation, test evidence, and verified platforms in your PR description.
6. Use the repository templates for issues and pull requests (the PR checklist mirrors the verification suite). Report vulnerabilities privately through `SECURITY.md`, never in a public issue.
