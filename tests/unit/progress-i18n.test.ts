import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { translate, type Translate } from '../../src/i18n';
import type { PRAchievement } from '../../src/workout/pr';
import type { ProgressionDataPoint } from '../../src/workout/analytics';
import type { TrophyRoomSummary } from '../../src/workout/trophy-room';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = { id: filename, filename, loaded: true, exports } as NodeJS.Module;
}

const iconProxy = new Proxy({}, { get: (_target, name) => name }) as Record<string, unknown>;

mockModule('react-native', {
  View: 'View',
  Text: 'Text',
  TextInput: 'TextInput',
  ScrollView: 'ScrollView',
  FlatList: ({ ListHeaderComponent, ListEmptyComponent, data }: any) =>
    React.createElement('View', null, ListHeaderComponent, data.length ? null : ListEmptyComponent),
  TouchableOpacity: 'TouchableOpacity',
  Modal: 'Modal',
  StyleSheet: { create: (styles: unknown) => styles, flatten: (style: unknown) => style },
  Platform: { OS: 'android', select: (spec: Record<string, unknown>) => spec.android },
  LayoutChangeEvent: {},
});
mockModule('lucide-react-native', iconProxy);
mockModule('react-native-svg', {
  __esModule: true,
  default: 'Svg',
  Path: 'Path',
  Defs: 'Defs',
  LinearGradient: 'LinearGradient',
  Stop: 'Stop',
  Circle: 'Circle',
  Line: 'Line',
  Text: 'SvgText',
  G: 'G',
});
mockModule('../../src/components/ui', {
  AppTouchable: 'TouchableOpacity',
  Chip: 'Chip',
  PRMark: 'PRMark',
  ScreenHeader: 'ScreenHeader',
  SegmentedControl: 'SegmentedControl',
});
mockModule('../../src/components/PlateCalculatorModal', { PlateCalculatorModal: 'PlateCalc' });
mockModule('../../src/components/BodyWeightModal', { BodyWeightModal: 'BodyWeightModal' });
mockModule('../../src/screens/analytics/DataTransferSection', { DataTransferSection: 'Data' });
mockModule('../../src/screens/analytics/ProgressCharts', { ProgressCharts: 'ProgressCharts' });
mockModule('../../src/screens/analytics/RecordsSection', { RecordsSection: 'RecordsSection' });
mockModule('../../src/screens/analytics/StrengthStandardsCard', {
  StrengthStandardsCard: 'StrengthStandardsCard',
});
mockModule('../../src/navigation/dockInset', { useDockInset: () => 0 });
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({ bodyWeightEnabled: false, oneRmFormula: 'epley', unit: 'kg' }),
});
mockModule('../../src/hooks/useAnalyticsData', {
  useAnalyticsData: () => ({ unit: 'kg', gyms: [], reload: async () => {} }),
});
mockModule('../../src/hooks/useBackupTransfer', { useBackupTransfer: () => ({}) });
mockModule('../../src/hooks/useCsvImportFlow', { useCsvImportFlow: () => ({}) });
mockModule('../../src/hooks/useBodyWeightLog', {
  useBodyWeightLog: () => ({ entries: [], reload: async () => {} }),
});
mockModule('../../src/hooks/useReloadOnActivate', { useReloadOnActivate: () => {} });
mockModule('../../src/hooks/useRefreshAfterImport', {
  useRefreshAfterImport: () => async () => {},
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Renderer = TestRenderer.ReactTestRenderer;

function render(element: React.ReactElement): Renderer {
  let renderer!: Renderer;
  act(() => {
    renderer = TestRenderer.create(element);
  });
  return renderer;
}

function textOf(node: unknown): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (node && typeof node === 'object' && 'children' in node) {
    return textOf((node as { children: unknown }).children);
  }
  return '';
}

function texts(renderer: Renderer): string[] {
  return renderer.root.findAllByType('Text' as never).map(inst => textOf(inst));
}

async function inGerman(element: React.ReactElement): Promise<Renderer> {
  const { I18nProvider } = await import('../../src/i18n');
  return render(React.createElement(I18nProvider, { initialLocale: 'de', children: element }));
}

const de: Translate = (key, params) => translate('de', key, params);

test('the Progress header and its section switch read in German', async () => {
  const { AnalyticsScreen } = await import('../../src/screens/AnalyticsScreen');
  const renderer = await inGerman(React.createElement(AnalyticsScreen));
  assert.equal(renderer.root.findByType('ScreenHeader' as never).props.title, 'Fortschritt');
  const options = renderer.root.findByType('SegmentedControl' as never).props.options as {
    label: string;
  }[];
  assert.deepEqual(
    options.map(option => option.label),
    ['Übersicht', 'Rekorde', 'Werkzeuge'],
  );
});

test('the Progress header stays English without a provider', async () => {
  const { AnalyticsScreen } = await import('../../src/screens/AnalyticsScreen');
  const renderer = render(React.createElement(AnalyticsScreen));
  assert.equal(renderer.root.findByType('ScreenHeader' as never).props.title, 'Progress');
});

test('PR badge labels and descriptions follow the translator and default to English', async () => {
  const { formatPRBadgeLabel, formatPRDescription } = await import('../../src/workout/pr');
  const gold: PRAchievement = { rank: 1, metric: 'weight', scope: 'global', value: 100 };
  const silverGym: PRAchievement = {
    rank: 2,
    metric: 'reps',
    scope: 'gym',
    value: 12,
    previousRecord: 14,
    gymName: 'FitX',
  };
  assert.equal(formatPRBadgeLabel(gold), 'PR');
  assert.equal(formatPRBadgeLabel(silverGym, true), 'FitX 2nd');
  assert.equal(formatPRBadgeLabel({ ...gold, isTie: true }, false, de), 'PR gleich');
  assert.equal(formatPRBadgeLabel(silverGym, false, de), 'Studio 2.');
  assert.equal(formatPRBadgeLabel(silverGym, true, de), 'FitX 2.');

  assert.equal(formatPRDescription(gold), 'Heaviest weight ever (first time logged)');
  assert.equal(formatPRDescription(silverGym), '2nd most reps at FitX (beats 14 reps)');
  assert.equal(
    formatPRDescription({ ...gold, previousRecord: 90 }, 'kg', de),
    'Schwerstes Gewicht aller Zeiten (übertrifft 90 kg)',
  );
  assert.equal(
    formatPRDescription({ ...silverGym, previousRecord: undefined, rank: 3 }, 'kg', de),
    'Drittmeiste Wdh. bei FitX',
  );
  assert.equal(
    formatPRDescription({ ...gold, metric: 'reps', previousRepsAtWeight: 1 }, 'kg', de),
    'Meiste Wdh. bei 100 kg aller Zeiten (übertrifft 1 Wdh.)',
  );
  assert.equal(
    formatPRDescription({ ...gold, metric: 'reps', previousRepsAtWeight: 1 }),
    'Most reps at 100 kg ever (beats 1 rep)',
  );
});

test('progression metric text, set text and top sets follow the translator', async () => {
  const { PROGRESSION_METRICS, formatTopSet } =
    await import('../../src/workout/progression-metrics');
  assert.deepEqual(PROGRESSION_METRICS.e1rm.text(), {
    chip: '1RM',
    label: 'Estimated 1RM',
    callout: 'Est. 1RM',
    prLabel: 'NEW 1RM PR',
  });
  assert.equal(PROGRESSION_METRICS.max_reps.text(de).label, 'Max. Wdh.');
  assert.equal(PROGRESSION_METRICS.best_pace.text(de).prLabel, 'NEUES PACE-PR');
  assert.equal(PROGRESSION_METRICS.max_reps.format(5, 'kg', de), '5 Wdh.');
  const point = {
    topSet: { weightKg: 0, reps: 12, distanceM: 5000, durationSeconds: 1500 },
  } as ProgressionDataPoint;
  assert.equal(formatTopSet(point, 'weight_reps', 'kg'), 'BW × 12');
  assert.equal(formatTopSet(point, 'weight_reps', 'kg', de), 'EG × 12');
  assert.equal(formatTopSet(point, 'distance_duration', 'kg', de), '5 km in 25:00');
});

test('tracked set text, validation messages and tracking type labels follow the translator', async () => {
  const tracking = await import('../../src/workout/tracking');
  const base = { id: 's', setNumber: 1, weightKg: 0, reps: 0, isCompleted: true } as never;
  assert.equal(
    tracking.formatTrackedSet({ weightKg: 0, reps: 12 }, 'bodyweight_reps', 'kg'),
    '12 reps',
  );
  assert.equal(
    tracking.formatTrackedSet({ weightKg: 0, reps: 12 }, 'bodyweight_reps', 'kg', de),
    '12 Wdh.',
  );
  assert.equal(tracking.validateTrackedSet(base, 'duration'), 'Time must be greater than 0');
  assert.equal(
    tracking.validateTrackedSet(base, 'duration', de),
    'Die Zeit muss größer als 0 sein',
  );
  assert.equal(
    tracking.validateTrackedSet(base, 'weight_reps', de),
    'Die Wiederholungen müssen größer als 0 sein',
  );
  assert.equal(tracking.trackingTypeLabel('distance_duration'), 'Distance & Time');
  assert.equal(tracking.trackingTypeLabel('distance_duration', de), 'Distanz & Zeit');
  assert.equal(
    tracking.formatBestTrackedSet([{ weightKg: 0, reps: 25 }], 'bodyweight_reps', 'kg', de),
    '25 Wdh.',
  );
  assert.deepEqual(
    tracking.trackingTypeOptions(de).map(option => option.label),
    [
      'Gewicht & Wdh.',
      'Eigengewicht-Wdh.',
      'Eigengewicht mit Zusatzgewicht',
      'Eigengewicht mit Unterstützung',
      'Zeit',
      'Distanz & Zeit',
    ],
  );
});

test('weigh-in dates read Heute and Gestern in German', async () => {
  const { formatWeighInDate } = await import('../../src/workout/body-weight');
  const now = new Date(2026, 9, 11, 12);
  assert.equal(formatWeighInDate('2026-10-11', now, undefined, de), 'Heute');
  assert.equal(formatWeighInDate('2026-10-10', now, undefined, de), 'Gestern');
  assert.equal(formatWeighInDate('2026-10-11', now), 'Today');
});

test('the Records tab empty state and the body weight card read in German', async () => {
  const { RecordsView } = await import('../../src/components/RecordsView');
  const noop = () => {};
  const records = await inGerman(
    React.createElement(RecordsView, {
      overview: null as TrophyRoomSummary | null,
      filtered: null,
      unit: 'kg',
      gyms: [],
      gymTrackingEnabled: false,
      selectedGymId: null,
      onSelectGym: noop,
      category: 'all',
      onSelectCategory: noop,
      search: '',
      onChangeSearch: noop,
      onOpenRecord: noop,
    }),
  );
  assert.ok(texts(records).includes('Hier findest du deine Rekorde'));

  const { BodyWeightCard } = await import('../../src/components/BodyWeightCard');
  const card = await inGerman(
    React.createElement(BodyWeightCard, { entries: [], unit: 'kg', onLog: noop }),
  );
  const cardTexts = texts(card);
  assert.ok(cardTexts.includes('Körpergewicht'));
  assert.ok(cardTexts.includes('Noch keine Einträge'));
});
