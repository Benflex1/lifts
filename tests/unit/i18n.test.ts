import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = {
    id: filename,
    filename,
    loaded: true,
    exports,
  } as NodeJS.Module;
}

mockModule('react-native', {
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  Modal: 'Modal',
  StyleSheet: { create: (styles: unknown) => styles },
  Platform: {
    OS: 'web',
    select: (options: Record<string, unknown>) => options.web ?? options.default,
  },
  AccessibilityInfo: { setAccessibilityFocus: () => {} },
  findNodeHandle: () => null,
});
mockModule('lucide-react-native', new Proxy({}, { get: (_target, name) => name }));
mockModule('../../src/components/ui', { AppTouchable: 'TouchableOpacity' });

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

test('translations resolve the same keys per locale with interpolation (PROD-04)', async () => {
  const { translate } = await import('../../src/i18n');

  assert.equal(translate('en', 'nav.workout'), 'Workout');
  assert.equal(translate('de', 'nav.workout'), 'Training');
  assert.equal(
    translate('en', 'workout.routineMetaOther', { exercises: 4, sets: '12 sets' }),
    '4 exercises · 12 sets',
  );
  assert.equal(
    translate('de', 'workout.routineMetaOne', { exercises: 1, sets: '3 Sätze' }),
    '1 Übung · 3 Sätze',
  );
  assert.equal(
    translate('de', 'rest.getReady', { seconds: 5 }),
    'Bereit machen! (5)',
    'placeholders are interpolated',
  );
  assert.equal(
    translate('en', 'rest.getReady', {}),
    'Get Ready! ({seconds})',
    'missing params stay visible',
  );

  const missing = 'does.not.exist' as never;
  assert.equal(translate('de', missing), 'does.not.exist', 'unknown keys fall back to the key');
});

test('the provider switches locales and re-renders consumers (PROD-04)', async () => {
  const { I18nProvider, useI18n } = await import('../../src/i18n/I18nContext');

  const Probe: React.FC = () => {
    const { t, locale, setLocale } = useI18n();
    return React.createElement(
      'Text',
      null,
      `${locale}:${t('nav.workout')}`,
      React.createElement('TouchableOpacity', {
        accessibilityLabel: 'switch',
        onPress: () => setLocale(locale === 'en' ? 'de' : 'en'),
      }),
    );
  };

  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(I18nProvider, {
        initialLocale: 'en',
        children: React.createElement(Probe),
      }),
    );
  });

  const textOf = (): string => {
    const textNode = renderer.root.findAll(node => node.type === ('Text' as any))[0];
    const children = textNode.props.children as unknown[];
    return children.filter(child => typeof child === 'string').join('');
  };

  assert.equal(textOf(), 'en:Workout');

  const switcher = renderer.root.findAll(node => node.props?.accessibilityLabel === 'switch')[0];
  act(() => {
    switcher.props.onPress();
  });
  assert.equal(textOf(), 'de:Training');
});

test('a real surface renders in the second locale without screen changes (PROD-04)', async () => {
  const { I18nProvider } = await import('../../src/i18n');
  const { WorkoutOptionsMenu } = await import('../../src/screens/activeWorkout/WorkoutOptionsMenu');

  const noop = () => {};
  const element = React.createElement(I18nProvider, {
    initialLocale: 'de',
    children: React.createElement(WorkoutOptionsMenu, {
      visible: true,
      workoutName: 'Push Day',
      gymTrackingEnabled: false,
      activeGymName: null,
      showRpeColumn: false,
      bottomInset: 0,
      onClose: noop,
      onExpandAll: noop,
      onCollapseAll: noop,
      onReorder: noop,
      onChangeGym: noop,
      onAdjustDuration: noop,
      onToggleRpeColumn: noop,
      onDiscard: noop,
    } as never),
  });

  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(element);
  });

  const texts = renderer.root.findAllByType('Text' as never).map(node => {
    const children = node.props.children as unknown;
    return Array.isArray(children) ? children.join('') : String(children ?? '');
  });

  assert.ok(texts.includes('Alle Übungen ausklappen'));
  assert.ok(texts.includes('Training verwerfen'));
  assert.ok(texts.includes('RPE-Spalte anzeigen'));
});

test('resolveLocale picks the first supported device language unless the user chose one', async () => {
  const { resolveLocale } = await import('../../src/i18n/detectLocale');

  assert.equal(resolveLocale('system', ['de-AT', 'en-US']), 'de');
  assert.equal(resolveLocale('system', ['fr-FR', 'de-DE']), 'de');
  assert.equal(resolveLocale('system', ['fr-FR']), 'en');
  assert.equal(resolveLocale('system', []), 'en');
  assert.equal(resolveLocale('en', ['de-DE']), 'en');
  assert.equal(resolveLocale('de', ['en-US']), 'de');
  assert.equal(resolveLocale('system', ['DE_de']), 'de');
  assert.equal(resolveLocale('system', ['EN']), 'en');
  assert.equal(resolveLocale('system', ['deu-DE']), 'en', 'only the exact language subtag counts');
});

test('resolveFormatLocale follows the device region and never passes a malformed tag on', async () => {
  const { resolveFormatLocale } = await import('../../src/i18n/detectLocale');

  assert.equal(resolveFormatLocale('de', ['de-AT']), 'de-AT');
  assert.equal(resolveFormatLocale('de', ['en-GB']), 'de-DE');
  assert.equal(resolveFormatLocale('en', ['de-DE', 'en-GB']), 'en-GB');
  assert.equal(resolveFormatLocale('en', []), 'en-US');
  assert.equal(resolveFormatLocale('de', ['DE_at']), 'de-AT', 'case and separator are repaired');
  assert.equal(resolveFormatLocale('de', ['de-']), 'de-DE', 'a malformed tag falls back');
  assert.equal(resolveFormatLocale('en', ['en-@@']), 'en-US');
  assert.equal(resolveFormatLocale('de', ['de--AT', 'de-CH']), 'de-DE', 'the first match decides');
});

test('deviceLocaleTags reads Intl and navigator, and returns [] when Intl throws', async () => {
  const { deviceLocaleTags } = await import('../../src/i18n/detectLocale');
  const original = Intl.DateTimeFormat;
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    Object.defineProperty(globalThis, 'navigator', {
      value: { languages: ['fr-FR', 'de-AT'] },
      configurable: true,
    });
    const tags = deviceLocaleTags();
    assert.ok(tags.length >= 2);
    assert.deepEqual(tags.slice(-2), ['fr-FR', 'de-AT']);

    (Intl as { DateTimeFormat: unknown }).DateTimeFormat = function () {
      throw new Error('no Intl');
    };
    assert.deepEqual(deviceLocaleTags(), []);
  } finally {
    (Intl as { DateTimeFormat: unknown }).DateTimeFormat = original;
    if (nav) Object.defineProperty(globalThis, 'navigator', nav);
    else delete (globalThis as { navigator?: unknown }).navigator;
  }
});

test('the provider starts from the device language, and an explicit locale wins', async () => {
  const { I18nProvider, useI18n } = await import('../../src/i18n/I18nContext');
  const Probe: React.FC = () => {
    const { t, locale, formatLocale } = useI18n();
    return React.createElement('Text', null, `${locale}:${formatLocale}:${t('nav.workout')}`);
  };
  const render = (props: Record<string, unknown>): string => {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(
        React.createElement(I18nProvider, { ...props, children: React.createElement(Probe) }),
      );
    });
    return renderer.root.findByType('Text' as never).props.children as string;
  };

  assert.equal(render({ deviceTags: ['de-DE'] }), 'de:de-DE:Training');
  assert.equal(render({ deviceTags: ['fr-FR', 'de-AT'] }), 'de:de-AT:Training');
  assert.equal(render({ deviceTags: ['fr-FR'] }), 'en:en-US:Workout');
  assert.equal(render({ deviceTags: ['de-DE'], initialLocale: 'en' }), 'en:en-US:Workout');
});

test('setLocale updates the format locale along with the language', async () => {
  const { I18nProvider, useI18n } = await import('../../src/i18n/I18nContext');
  let api!: ReturnType<typeof useI18n>;
  const Probe: React.FC = () => {
    api = useI18n();
    return null;
  };
  act(() => {
    TestRenderer.create(
      React.createElement(I18nProvider, {
        deviceTags: ['en-GB', 'de-CH'],
        children: React.createElement(Probe),
      }),
    );
  });
  assert.equal(api.formatLocale, 'en-GB');
  act(() => api.setLocale('de'));
  assert.equal(api.formatLocale, 'de-CH');
});

test('localeGate holds until the first application, then never hides content again', async () => {
  const { localeGate } = await import('../../src/i18n/detectLocale');
  assert.deepEqual(localeGate(true, 'de', null, false), { show: false, apply: false });
  assert.deepEqual(localeGate(true, 'system', 'system', false), { show: false, apply: false });
  assert.deepEqual(localeGate(false, 'de', null, false), { show: false, apply: true });
  assert.deepEqual(localeGate(false, 'en', 'system', false), { show: false, apply: true });
  assert.deepEqual(localeGate(false, 'en', 'en', false), { show: true, apply: false });
  assert.deepEqual(localeGate(false, 'de', 'en', true), { show: true, apply: true });
  assert.deepEqual(localeGate(true, 'de', 'en', true), { show: true, apply: true });
  assert.deepEqual(localeGate(false, 'en', 'en', true), { show: true, apply: false });
  // Past the start-up ceiling a load that is still running no longer holds content back.
  assert.deepEqual(localeGate(true, 'system', null, false, true), { show: true, apply: true });
  assert.deepEqual(localeGate(true, 'system', null, false, false), { show: false, apply: false });
});

test('setLocalePreference resolves language and format locale from the provider tags only', async () => {
  const { I18nProvider, useI18n } = await import('../../src/i18n/I18nContext');
  let api!: ReturnType<typeof useI18n>;
  const Probe: React.FC = () => {
    api = useI18n();
    return null;
  };
  act(() => {
    TestRenderer.create(
      React.createElement(I18nProvider, {
        deviceTags: ['de-AT'],
        initialLocale: 'en',
        children: React.createElement(Probe),
      }),
    );
  });
  assert.equal(api.appliedPreference, null);
  act(() => api.setLocalePreference('system'));
  assert.equal(api.locale, 'de');
  assert.equal(api.formatLocale, 'de-AT');
  assert.equal(api.appliedPreference, 'system');
  act(() => api.setLocalePreference('en'));
  assert.equal(api.locale, 'en');
  assert.equal(api.formatLocale, 'en-US');
});

test('the provider keeps the date locale in step with the format locale (Task 25)', async () => {
  const { I18nProvider, useI18n } = await import('../../src/i18n/I18nContext');
  const { dateLocale, formatDate, setDateLocale } = await import('../../src/utils/dates');
  let seenDuringRender = '';
  let switchTo!: (locale: 'en' | 'de') => void;
  const Probe: React.FC = () => {
    const { setLocale } = useI18n();
    switchTo = setLocale;
    // Children format in the same pass the provider changed the locale in.
    seenDuringRender = formatDate(new Date(2026, 11, 12), 'shortDate');
    return null;
  };
  let renderer!: TestRenderer.ReactTestRenderer;
  try {
    act(() => {
      renderer = TestRenderer.create(
        React.createElement(I18nProvider, {
          initialLocale: 'de',
          deviceTags: ['de-DE'],
          children: React.createElement(Probe),
        }),
      );
    });
    assert.equal(dateLocale(), 'de-DE');
    assert.match(seenDuringRender, /^12\. Dez/);
    act(() => switchTo('en'));
    assert.equal(seenDuringRender, 'Dec 12');
  } finally {
    act(() => renderer.unmount());
    setDateLocale('en-US');
  }
});

test('translatePlural picks .one for exactly 1 and .other otherwise, filling {count}', async () => {
  const { translatePlural } = await import('../../src/i18n');

  assert.equal(translatePlural('en', 'history.workouts', 1), '1 workout');
  assert.equal(translatePlural('en', 'history.workouts', 2), '2 workouts');
  assert.equal(translatePlural('en', 'history.workouts', 0), '0 workouts');
  assert.equal(translatePlural('de', 'history.workouts', 1), '1 Training');
  assert.equal(translatePlural('de', 'history.workouts', 5), '5 Trainings');
  assert.equal(
    translatePlural('en', 'history.workouts', 3, { count: 'three' }),
    'three workouts',
    'params override the automatic count',
  );
  const missing = 'no.such.key' as never;
  assert.equal(
    translatePlural('de', missing, 1),
    'no.such.key.one',
    'missing keys fall back to the key',
  );
});

test('the provider and the default context both expose tn (Task 26)', async () => {
  const { I18nProvider, useI18n } = await import('../../src/i18n/I18nContext');

  let outside = '';
  let inside = '';
  const Outside: React.FC = () => {
    outside = useI18n().tn('history.workouts', 2);
    return null;
  };
  const Inside: React.FC = () => {
    inside = useI18n().tn('history.workouts', 2);
    return null;
  };
  act(() => {
    TestRenderer.create(React.createElement(Outside));
    TestRenderer.create(
      React.createElement(I18nProvider, {
        initialLocale: 'de',
        children: React.createElement(Inside),
      }),
    );
  });
  assert.equal(outside, '2 workouts', 'outside a provider tn falls back to English');
  assert.equal(inside, '2 Trainings');
});
