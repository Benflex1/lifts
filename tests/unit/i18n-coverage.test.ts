import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { catalogs, messageFiles } from '../../src/i18n/catalog';
import { formatViolations, needsTranslation, scanSource } from '../helpers/i18nGuard';
import {
  ENFORCE_ALL_FILES_TRANSLATED,
  REPO_ROOT,
  TRANSLATED_FILES,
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

test('the guard reports file, line and text for each kind of violation', () => {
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
  assert.equal(needsTranslation('12 · 3 × 5 kg'), false);
  assert.equal(needsTranslation('5 reps'), true);
});

test('the guard honours i18n-ignore only with a reason', () => {
  const source = [
    'export const A = () => (',
    '  <View>',
    '    <Text testID="x" label="debug"> {/* i18n-ignore: never shown */}</Text>',
    '    <Text label="shown" />',
    '    <Text label="bare" /> {/* i18n-ignore: */}',
    '  </View>',
    ');',
    "notify({ title: 'Id' }); // i18n-ignore: log label",
    "notify({ title: 'Id' }); // i18n-ignore:",
  ].join('\n');
  const found = scanSource('src/Marker.tsx', source).map(v => `${v.line} ${v.rule}`);
  assert.deepEqual(found, [
    '4 literal label',
    '5 literal label',
    '5 i18n-ignore needs a reason',
    '9 literal title in dialog call',
    '9 i18n-ignore needs a reason',
  ]);
});

test('files still to translate (visible list, not a failure until enforced)', () => {
  const remaining = untranslatedFiles();
  console.log(`${remaining.length} .tsx files under src/ are not yet in TRANSLATED_FILES:`);
  console.log(remaining.map(file => `  ${file}`).join('\n'));
  if (ENFORCE_ALL_FILES_TRANSLATED) assert.deepEqual(remaining, []);
  else assert.ok(Array.isArray(remaining));
});
