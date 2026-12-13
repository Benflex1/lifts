import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { catalogs, messageFiles } from '../../src/i18n/catalog';
import { formatViolations, jsxTextNeedsTranslation, scanSource } from '../helpers/i18nGuard';
import {
  ENFORCE_ALL_FILES_TRANSLATED,
  isExcluded,
  UNTRANSLATED_EXCLUSION_LIST,
  REPO_ROOT,
  TRANSLATED_FILES,
  listAllSources,
  unlistedFiles,
  untranslatedFiles,
} from '../helpers/translatedFiles';

const en = catalogs.en as Record<string, string>;
const de = catalogs.de as Record<string, string>;

const placeholders = (text: string): string[] =>
  [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();

test('every message file has the same keys in en and de', () => {
  for (const [name, file] of Object.entries(messageFiles)) {
    assert.deepEqual(
      Object.keys(file.de).sort(),
      Object.keys(file.en).sort(),
      `messages/${name}.ts: en and de keys differ`,
    );
  }
});

test('a key is defined in exactly one message file (the merge would hide a duplicate)', () => {
  for (const locale of ['en', 'de'] as const) {
    const owners = new Map<string, string[]>();
    for (const [name, file] of Object.entries(messageFiles)) {
      for (const key of Object.keys(file[locale])) {
        owners.set(key, [...(owners.get(key) ?? []), name]);
      }
    }
    const duplicates = [...owners].filter(([, files]) => files.length > 1);
    assert.deepEqual(
      duplicates.map(([key, files]) => `${locale}: ${key} in ${files.join(', ')}`),
      [],
    );
  }
});

test('en and de have the same keys', () => {
  assert.deepEqual(Object.keys(de).sort(), Object.keys(en).sort());
});

test('every key has the same {placeholder} names in en and de', () => {
  const mismatches = Object.keys(en)
    .filter(key => placeholders(en[key]).join() !== placeholders(de[key]).join())
    .map(key => `${key}: en ${placeholders(en[key])} vs de ${placeholders(de[key])}`);
  assert.deepEqual(mismatches, []);
});

test('every .one key has an .other key, and the reverse', () => {
  const keys = new Set(Object.keys(en));
  const orphans = [...keys].flatMap(key => {
    if (key.endsWith('.one') && !keys.has(`${key.slice(0, -4)}.other`)) return [key];
    if (key.endsWith('.other') && !keys.has(`${key.slice(0, -6)}.one`)) return [key];
    return [];
  });
  assert.deepEqual(orphans, []);
});

test('every translated file exists', () => {
  const missing = TRANSLATED_FILES.filter(file => !fs.existsSync(path.join(REPO_ROOT, file)));
  assert.deepEqual(missing, []);
});

test('translated files contain no untranslated user-visible text', () => {
  const violations = TRANSLATED_FILES.flatMap(file =>
    scanSource(file, fs.readFileSync(path.join(REPO_ROOT, file), 'utf8')),
  );
  assert.equal(violations.length, 0, `\n${formatViolations(violations)}`);
});

test('the guard reports file, line and text for JSX text and literals', () => {
  const source = [
    "import React from 'react';",
    'export function Screen({ n, confirm, notify }: any) {',
    '  confirm({ title: `Delete ${n} sets`, confirmLabel: "Delete", destructive: true });',
    "  notify({ title: 'Error', message: 'Failed ' + 'to save' });",
    '  return (',
    '    <View accessibilityLabel="Close" placeholder={n ? "Search" : t(\'x\')}>',
    '      <Text>',
    '        Hello',
    '        world',
    '      </Text>',
    "      {'Literal child'}",
    '    </View>',
    '  );',
    '}',
  ].join('\n');
  const found = scanSource('src/Seed.tsx', source).map(v => `${v.file}:${v.line} ${v.text}`);
  assert.deepEqual(found, [
    'src/Seed.tsx:3 Delete',
    'src/Seed.tsx:3 sets',
    'src/Seed.tsx:3 Delete',
    'src/Seed.tsx:4 Error',
    'src/Seed.tsx:4 Failed',
    'src/Seed.tsx:4 to save',
    'src/Seed.tsx:6 Close',
    'src/Seed.tsx:6 Search',
    'src/Seed.tsx:8 Hello world',
    'src/Seed.tsx:11 Literal child',
  ]);
});

test('the guard allows units, symbols, numbers and catalog calls', () => {
  const source = [
    'export const A = ({ w, t }: any) => (',
    '  <View accessibilityLabel={t("nav.workout")} title={`${w} kg`} label="×">',
    '    <Text>{w} kg · 3 × 5</Text>',
    '    <Text>{t("nav.history")}</Text>',
    '    <Text>&nbsp;</Text>',
    '  </View>',
    ');',
  ].join('\n');
  assert.deepEqual(scanSource('src/Ok.tsx', source), []);
  assert.equal(jsxTextNeedsTranslation('12 · 3 × 5 kg'), false);
  assert.equal(jsxTextNeedsTranslation('5 reps'), true);
});

test('the guard honours i18n-ignore only with a reason', () => {
  const source = [
    'export const A = () => (',
    '  <View>',
    '    <Text testID="x" label="Debug text"> {/* i18n-ignore: never shown */}</Text>',
    '    <Text label="Shown text" />',
    '    <Text label="Bare text" /> {/* i18n-ignore: */}',
    '  </View>',
    ');',
    "notify({ title: 'Some Id' }); // i18n-ignore: log label",
    "notify({ title: 'Some Id' }); // i18n-ignore:",
    'export const multi = `Line one',
    'line two`; // i18n-ignore: marker on the first line is not enough here',
  ].join('\n');
  const found = scanSource('src/Marker.tsx', source).map(v => `${v.line} ${v.rule}`);
  assert.deepEqual(found, [
    '4 letters in a guarded prop value',
    '5 letters in a guarded prop value',
    '5 i18n-ignore marker without a reason',
    '9 letters in a guarded prop value',
    '9 i18n-ignore marker without a reason',
    '10 human text in a string',
    '11 i18n-ignore marker without a violation',
  ]);
});

test('every file under src/ is translated or excluded with a reason', () => {
  assert.equal(ENFORCE_ALL_FILES_TRANSLATED, true, 'the guard must stay enforced');
  assert.deepEqual(
    unlistedFiles(),
    [],
    'add the new file to TRANSLATED_FILES (after reading it for text the guard cannot see) or to UNTRANSLATED_EXCLUSION_LIST with a reason',
  );
  assert.deepEqual(untranslatedFiles(), []);
});

test('a file in neither list is reported, and a listed or excluded one is not', () => {
  const sources = [
    'src/components/BrandNewScreen.tsx',
    'src/components/SettingsModal.tsx',
    'src/database/nativeStore.ts',
    'src/utils/brandNewHelper.ts',
  ];
  assert.deepEqual(unlistedFiles(sources), [
    'src/components/BrandNewScreen.tsx',
    'src/utils/brandNewHelper.ts',
  ]);
});

test('no file is both translated and excluded, and every listed path is unique', () => {
  assert.equal(new Set(TRANSLATED_FILES).size, TRANSLATED_FILES.length);
  assert.deepEqual(
    TRANSLATED_FILES.filter(file => isExcluded(file)),
    [],
  );
});

test('every excluded file still has something the guard would flag (else it need not be excluded)', () => {
  const needless = listAllSources()
    .filter(file => isExcluded(file))
    .filter(
      file => scanSource(file, fs.readFileSync(path.join(REPO_ROOT, file), 'utf8')).length === 0,
    )
    // The storage layer is excluded as a whole so a new SQL or seed file does not need a listing.
    .filter(file => !file.startsWith('src/database/'));
  assert.deepEqual(needless, []);
});

const flagged = (file: string, source: string): string[] =>
  scanSource(file, source).map(v => `${v.line}:${v.text}`);

test('the guard flags human text in every shape it can hide in (fix round 1)', () => {
  const cases: Record<string, [string, string, string[]]> = {
    'option array label/description': [
      'src/A.tsx',
      "export const OPTIONS = [\n  { label: 'Global', description: 'Applies everywhere' },\n  { label: 'Warmup (W)' },\n];",
      ['2:Global', '2:Applies everywhere', '3:Warmup (W)'],
    ],
    'custom prop': [
      'src/B.tsx',
      'export const B = () => <Card caption="Last week" emptyText=\'Nothing here\' />;',
      ['1:Last week', '1:Nothing here'],
    ],
    'positional notify': [
      'src/C.ts',
      "export function f(notify: any, Alert: any) {\n  notify('Saved');\n  Alert.alert('Title', 'Body text');\n}",
      ['2:Saved', '3:Title', '3:Body text'],
    ],
    'string behind a ternary const': [
      'src/D.tsx',
      "export const D = ({ done }: any) => {\n  const label = done ? 'Done' : 'Pending';\n  return <Text>{label}</Text>;\n};",
      ['2:Done', '2:Pending'],
    ],
    'helper returning a capitalised word': [
      'src/E.ts',
      "export function statusText() {\n  return 'Rest';\n}",
      ['2:Rest'],
    ],
    'default parameter value': [
      'src/F.tsx',
      "export function F({ title = 'Settings' }: any) {\n  return title;\n}",
      ['1:Settings'],
    ],
    'a .ts source': [
      'src/useThing.ts',
      "export const x = { label: 'Perform Again', message: `Saved ${1} sets` };",
      ['1:Perform Again', '1:Saved', '1:sets'],
    ],
  };
  for (const [name, [file, source, expected]] of Object.entries(cases)) {
    assert.deepEqual(flagged(file, source), expected, name);
  }
});

test('the guard lets non-UI string contexts through (fix round 1)', () => {
  const source = [
    "import React from 'react';",
    "import { Thing } from '../components/Some Thing';",
    "export { x } from './other';",
    "const lazy = require('../a/B c');",
    'type Mode = "Calendar mode" | "list";',
    "const cast = value as 'Some Literal';",
    'export function A({ t, mode, state }: any) {',
    "  const a = t('a.b');",
    "  const b = mode === 'calendar';",
    "  const c = state !== 'Not Ready';",
    "  switch (mode) { case 'Big Case': break; }",
    "  const style = { alignItems: 'center', fontFamily: 'Inter_700Bold', 'quoted-key': 1 };",
    "  const err = new Error('Human text here');",
    "  console.warn('Something Happened');",
    "  if (!a) throw new Error('Nope Nope');",
    '  return <View testID="Row Item" key="A b" accessibilityRole="button" style={style} />;',
    '}',
  ].join('\n');
  assert.deepEqual(scanSource('src/Ok.tsx', source), []);
});

test('unit tokens only pass when the whole string is units, digits and symbols', () => {
  assert.deepEqual(
    flagged('src/U.ts', "export const a = ['kg', 'lb', '5 kg', '3 × 5', 'min', 'x'];"),
    [],
  );
  assert.deepEqual(flagged('src/U.ts', "export const a = ['Min', 'kg done'];"), [
    '1:Min',
    '1:kg done',
  ]);
});

test('a stale i18n-ignore marker is a violation', () => {
  const source = 'export const a = 1; // i18n-ignore: nothing to ignore here';
  assert.deepEqual(
    scanSource('src/S.ts', source).map(v => v.rule),
    ['i18n-ignore marker without a violation'],
  );
});

test('the guard flags named props, JSX string children and template phrases (fix round 2)', () => {
  const cases: Record<string, [string, string[]]> = {
    'lower-case JSX prop value': ["export const a = <Foo title='reps' />;", ['1:reps']],
    'lower-case label in a plain array': ["export const a = [{ label: 'reps' }];", ['1:reps']],
    'placeholder attribute': ['export const a = <Input placeholder="search" />;', ['1:search']],
    'accessibilityLabel attribute': [
      'export const a = <Pressable accessibilityLabel="close" />;',
      ['1:close'],
    ],
    'new named props': ["export const a = { hint: 'tap', caption: 'last' };", ['1:tap', '1:last']],
    'string child in braces': ["export const a = <Text>{'sets'}</Text>;", ['1:sets']],
    'conditional string child': [
      "export const a = (c: boolean) => <Text>{c && 'done'}</Text>;",
      ['1:done'],
    ],
    'template with a trailing word': ['export const a = (n: number) => `${n} sets`;', ['1:sets']],
    'template with a leading word': ['export const a = (i: number) => `Set ${i}`;', ['1:Set']],
    'template with a middle word': [
      'export const a = (x: number, y: number) => `${x} of ${y}`;',
      ['1:of'],
    ],
  };
  for (const [name, [source, expected]] of Object.entries(cases)) {
    assert.deepEqual(flagged('src/N.tsx', source), expected, name);
  }
});

test('the guard lets glued template text, symbols and units through (fix round 2)', () => {
  const source = [
    'export const a = (id: string, i: number) => [`${id}-set`, `row-${i}`, `exercise:${id}`];',
    "export const b = [{ label: '×' }, { title: '12 kg' }];",
    'export const c = <Foo title="12 kg" label="·" />;',
    'export const d = (n: number) => `${n} kg`;',
  ].join('\n');
  assert.deepEqual(scanSource('src/P.tsx', source), []);
});

test('excluded paths exist, carry a reason and cover their directory (fix round 2)', () => {
  for (const { path: entry, reason } of UNTRANSLATED_EXCLUSION_LIST) {
    assert.ok(reason.trim().length > 0, `${entry} needs a reason`);
    assert.ok(
      fs.existsSync(path.join(REPO_ROOT, entry.replace(/\/\*\*$|\/$/, ''))),
      `${entry} does not exist`,
    );
  }
  assert.equal(isExcluded('src/database/nativeStore.ts'), true);
  assert.equal(isExcluded('src/components/SettingsModal.tsx'), false);
});
