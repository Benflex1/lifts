import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { deviceTranslate, I18nProvider, translate, type Locale } from '../../src/i18n';
import { getDialogActionErrorMessage } from '../../src/utils/dialogAction';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = { id: filename, filename, loaded: true, exports } as NodeJS.Module;
}

const iconProxy = new Proxy({}, { get: (_target, name) => name }) as Record<string, unknown>;
const platform = { OS: 'web' };
mockModule('react-native', {
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  Modal: 'Modal',
  ActivityIndicator: 'ActivityIndicator',
  Share: { share: async () => {} },
  StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
  Platform: platform,
});
mockModule('react-native-safe-area-context', { SafeAreaView: 'View' });
mockModule('lucide-react-native', iconProxy);
mockModule('../../src/components/ui', { AppTouchable: 'TouchableOpacity' });
mockModule('../../src/hooks/useModalAccessibility', { useModalAccessibility: () => null });
const readOnly = true;
mockModule('../../src/context/StorageContext', {
  useStorage: () => ({ isReadOnly: readOnly, takeOverLease: async () => true }),
});
mockModule('../../src/context/WorkoutContext', {
  usePersistenceError: () => new Error(''),
  useWorkoutActions: () => ({ retryPersistence: async () => {} }),
});
const notices: Array<{ title: string; message: string }> = [];
mockModule('../../src/utils/saveBackup', { saveBackupJson: async () => {} });

const GLOBALS = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };

function render(element: React.ReactElement): TestRenderer.ReactTestRenderer {
  GLOBALS.IS_REACT_ACT_ENVIRONMENT = true;
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(element);
  });
  return renderer;
}

const withLocale = (locale: Locale, element: React.ReactElement) =>
  React.createElement(I18nProvider, { initialLocale: locale, deviceTags: [], children: element });

function texts(renderer: TestRenderer.ReactTestRenderer): string[] {
  return renderer.root.findAllByType('Text' as never).map(node => String(node.props.children));
}

function labels(renderer: TestRenderer.ReactTestRenderer): string[] {
  return renderer.root
    .findAll(node => typeof node.props.accessibilityLabel === 'string')
    .map(node => node.props.accessibilityLabel as string);
}

function explode(): never {
  throw new Error('');
}

async function boundary(wrap: (element: React.ReactElement) => React.ReactElement) {
  const { AppErrorBoundary } = await import('../../src/components/AppErrorBoundary');
  const originalConsoleError = console.error;
  console.error = () => {}; // React logs the caught render error
  try {
    const renderer = render(
      wrap(
        React.createElement(
          AppErrorBoundary,
          { scope: 'App', children: null },
          React.createElement(explode as never),
        ),
      ),
    );
    return renderer;
  } finally {
    console.error = originalConsoleError;
  }
}

test('the error boundary shows its fallback text with no I18nProvider above it', async () => {
  const renderer = await boundary(element => element);
  const t = deviceTranslate();
  const found = texts(renderer);
  assert.ok(found.includes(t('dialogs.errorBoundary.title')));
  assert.ok(found.includes(t('dialogs.errorBoundary.fallbackMessage')));
  assert.ok(found.includes(t('dialogs.errorBoundary.retry')));
  assert.ok(found.includes(t('dialogs.errorBoundary.reload')));
  assert.ok(!found.some(text => text.startsWith('dialogs.')), 'no raw key reaches the screen');
});

test('the device translator follows the device language and falls back to English', () => {
  assert.equal(
    deviceTranslate(['de-AT'])('dialogs.errorBoundary.title'),
    'Etwas ist schiefgelaufen',
  );
  assert.equal(
    deviceTranslate(['fr-FR', 'de-DE'])('dialogs.errorBoundary.title'),
    'Etwas ist schiefgelaufen',
  );
  assert.equal(deviceTranslate(['fr-FR'])('dialogs.errorBoundary.title'), 'Something went wrong');
  assert.equal(deviceTranslate([])('dialogs.errorBoundary.title'), 'Something went wrong');
});

test('the error boundary uses the provider language when one exists', async () => {
  const german = texts(await boundary(element => withLocale('de', element)));
  assert.ok(german.includes('Etwas ist schiefgelaufen'));
  assert.ok(german.includes('Ein unerwarteter Fehler hat diesen Bildschirm unterbrochen.'));
  assert.ok(german.includes('Erneut versuchen'));
  assert.ok(german.includes('App neu laden'));
  const english = texts(await boundary(element => withLocale('en', element)));
  assert.ok(english.includes('Something went wrong'));
  assert.ok(english.includes('Try Again'));
});

test('the dialogs use translated default buttons', async () => {
  const { DialogProvider, useDialog } = await import('../../src/context/DialogContext');
  let dialog!: ReturnType<typeof useDialog>;
  function Probe() {
    dialog = useDialog();
    return null;
  }
  const renderer = render(
    withLocale('de', React.createElement(DialogProvider, null, React.createElement(Probe))),
  );
  act(() => {
    void dialog.confirm({ title: 'T', message: 'M' });
  });
  assert.deepEqual(texts(renderer).slice(-3), ['M', 'Abbrechen', 'Bestätigen']);
  act(() => {
    void dialog.notify({ title: 'T', message: 'M' });
  });
  assert.ok(texts(renderer).includes('OK'));
  act(() => renderer.unmount());

  const english = render(
    withLocale('en', React.createElement(DialogProvider, null, React.createElement(Probe))),
  );
  act(() => {
    void dialog.confirm({ title: 'T', message: 'M' });
  });
  assert.deepEqual(texts(english).slice(-2), ['Cancel', 'Confirm']);
});

test('the dialog action failure text follows the translator', () => {
  const de = (key: Parameters<typeof translate>[1]) => translate('de', key);
  assert.equal(
    getDialogActionErrorMessage(undefined, { label: 'x' }, de),
    'Die Aktion konnte nicht abgeschlossen werden. Bitte versuche es erneut.',
  );
  assert.equal(
    getDialogActionErrorMessage(undefined, { label: 'x' }),
    'The action could not be completed. Please try again.',
  );
  assert.equal(
    getDialogActionErrorMessage(new Error('boom'), { label: 'x' }, de),
    'Die Aktion konnte nicht abgeschlossen werden. Bitte versuche es erneut.\nboom',
  );
});

test('the read-only banner reads German', async () => {
  const { ReadOnlyBanner } = await import('../../src/components/ReadOnlyBanner');
  const renderer = render(withLocale('de', React.createElement(ReadOnlyBanner)));
  const found = texts(renderer);
  assert.ok(found.includes('In diesem Tab nur lesbar'));
  assert.ok(found.includes('Übernehmen'));
  assert.ok(labels(renderer).includes('Bearbeitungssitzung übernehmen'));
});

test('the persistence banner reads German and shares with a German title', async () => {
  const shared: Array<{ title: string }> = [];
  const rn = require('react-native');
  rn.Share = {
    share: async (content: { title: string }) => {
      shared.push(content);
      throw new Error('');
    },
  };
  mockModule('../../src/context/DialogContext', {
    useDialog: () => ({
      notify: async (options: { title: string; message: string }) => {
        notices.push(options);
      },
    }),
  });
  platform.OS = 'android';
  const { PersistenceErrorBanner } = await import('../../src/components/PersistenceErrorBanner');
  const workout = { id: 'w1', name: 'Push', exercises: [] };
  const renderer = render(
    withLocale('de', React.createElement(PersistenceErrorBanner, { workout: workout as never })),
  );
  const found = texts(renderer);
  assert.ok(found.includes('Änderungen werden nicht gespeichert'));
  assert.ok(
    found.includes(
      'Der Speicher ist nicht verfügbar. Lass die App geöffnet und versuche es erneut.',
    ),
  );
  assert.ok(found.includes('Kopie teilen'));
  assert.ok(labels(renderer).includes('Kopie des Trainings teilen'));
  const share = renderer.root.find(
    node => node.props.accessibilityLabel === 'Kopie des Trainings teilen',
  );
  await act(async () => {
    await share.props.onPress();
  });
  assert.equal(shared[0].title, 'Push (nicht gespeichertes Training)');
  assert.deepEqual(notices.at(-1), {
    title: 'Teilen nicht möglich',
    message: 'Teilen ist auf diesem Gerät nicht verfügbar.',
  });
});

test('the labels reviewed for clipping read clearly in German', () => {
  const de = (key: Parameters<typeof translate>[1]) => translate('de', key);
  assert.equal(de('warmup.colUse'), 'Aktiv');
  assert.equal(de('routines.editor.addShort'), 'Übung');
  assert.equal(de('routines.editor.addExerciseA11y'), 'Übung hinzufügen');
  assert.equal(
    translate('de', 'routines.program.deloadChip', { ordinal: '3.' }),
    'Jeder 3. Durchlauf',
  );
  assert.equal(de('settings.languageSystem'), 'System');
});
