import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { act } from 'react-test-renderer';
import { installReactNativeMock, mockModule } from '../helpers/rntlHarness';
import { renderAsync } from '../helpers/rendererHelpers';

// The data section on the Progress tab and the welcome guide bring data in the same way, so both
// must show it the same way: through the one refresh after an import or restore.

installReactNativeMock();
mockModule('react-native-svg', { __esModule: true, default: 'Svg' });
mockModule('../../src/components/ui', {
  AppTouchable: 'TouchableOpacity',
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
mockModule('../../src/hooks/useBodyWeightLog', {
  useBodyWeightLog: () => ({ entries: [], reload: async () => {} }),
});
mockModule('../../src/hooks/useReloadOnActivate', { useReloadOnActivate: () => {} });

type Props = Record<string, any>;
let backupOptions: Props = {};
let csvOptions: Props = {};
mockModule('../../src/hooks/useBackupTransfer', {
  useBackupTransfer: (options: Props) => {
    backupOptions = options;
    return {};
  },
});
mockModule('../../src/hooks/useCsvImportFlow', {
  useCsvImportFlow: (options: Props) => {
    csvOptions = options;
    return {};
  },
});
let refreshes = 0;
mockModule('../../src/hooks/useRefreshAfterImport', {
  useRefreshAfterImport: () => async () => {
    refreshes++;
  },
});

const { AnalyticsScreen } =
  require('../../src/screens/AnalyticsScreen') as typeof import('../../src/screens/AnalyticsScreen');

test('a restore from the data section refreshes the app like one from the guide', async () => {
  refreshes = 0;
  await renderAsync(React.createElement(AnalyticsScreen));
  await act(async () => {
    await backupOptions.onRestored();
  });
  assert.equal(refreshes, 1);
});

test('a CSV import from the data section refreshes the app like one from the guide', async () => {
  refreshes = 0;
  await renderAsync(React.createElement(AnalyticsScreen));
  await act(async () => {
    await csvOptions.onImported();
  });
  assert.equal(refreshes, 1);
});
