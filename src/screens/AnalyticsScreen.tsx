import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppTouchable } from '../components/ui';
import { Calculator, Dumbbell } from 'lucide-react-native';
import { PlateCalculatorModal } from '../components/PlateCalculatorModal';
import { ScreenHeader, SegmentedControl } from '../components/ui';
import { useSettings } from '../context/SettingsContext';
import { useAnalyticsData } from '../hooks/useAnalyticsData';
import { useBackupTransfer } from '../hooks/useBackupTransfer';
import { useBodyWeightLog } from '../hooks/useBodyWeightLog';
import { useCsvImportFlow } from '../hooks/useCsvImportFlow';
import { useRefreshAfterImport } from '../hooks/useRefreshAfterImport';
import { useReloadOnActivate } from '../hooks/useReloadOnActivate';
import { BodyWeightModal } from '../components/BodyWeightModal';
import { colors, slate, type } from '../theme';
import { calculate1RM } from '../utils/calculator';
import { useI18n } from '../i18n';
import { ONE_RM_FORMULAS, oneRmFormulaLabel } from '../workout/preferences';
import { displayToKg, formatWeight, kgToDisplay } from '../utils/units';
import { DataTransferSection } from './analytics/DataTransferSection';
import { ProgressCharts } from './analytics/ProgressCharts';
import { RecordsSection } from './analytics/RecordsSection';
import { StrengthStandardsCard } from './analytics/StrengthStandardsCard';
import { useDockInset } from '../navigation/dockInset';

type ProgressSection = 'overview' | 'records' | 'tools';

const PROGRESS_SECTION_KEYS: ProgressSection[] = ['overview', 'records', 'tools'];

/**
 * ARCH-02: Analytics composes focused pieces — useAnalyticsData for the derived data model,
 * ProgressCharts / RecordsSection / DataTransferSection for the three tabs, and
 * useBackupTransfer / useCsvImportFlow for the data-transfer commands.
 */
const AnalyticsScreenInner: React.FC = () => {
  const dockInset = useDockInset();
  const analytics = useAnalyticsData();
  const { bodyWeightEnabled, oneRmFormula } = useSettings();
  const { t } = useI18n();
  const bodyWeight = useBodyWeightLog(bodyWeightEnabled);
  const [showBodyWeightLog, setShowBodyWeightLog] = useState(false);
  // Settings, lists on every tab (this one included) and reminders follow what was brought in.
  const refreshAfterImport = useRefreshAfterImport();
  const backup = useBackupTransfer({ unit: analytics.unit, onRestored: refreshAfterImport });
  const csv = useCsvImportFlow({ defaultUnit: analytics.unit, onImported: refreshAfterImport });

  // Weigh-ins imported by a restore or written on another tab show up when Progress regains focus.
  useReloadOnActivate(() => void bodyWeight.reload());

  // Navigation section: Analytics charts vs Trophy Room
  const progressSections = PROGRESS_SECTION_KEYS.map(key => ({
    key,
    label: t(`progress.section.${key}` as const),
  }));
  const [activeSection, setActiveSection] = useState<ProgressSection>('overview');

  // 1RM calculator state
  const [weight, setWeight] = useState('100');
  const [reps, setReps] = useState('5');
  const [showPlateCalc, setShowPlateCalc] = useState(false);

  const { unit } = analytics;
  const numWeight = displayToKg(parseFloat(weight) || 0, unit);
  const numReps = parseInt(reps, 10) || 1;
  const oneRM = calculate1RM(numWeight, numReps);
  // The headline and the loads follow the chosen formula; the line under it lists all three.
  const chosenOneRM = oneRM[oneRmFormula];

  const percentages = [
    { pct: 95, reps: 2, load: Math.round(chosenOneRM * 0.95) },
    { pct: 90, reps: 4, load: Math.round(chosenOneRM * 0.9) },
    { pct: 85, reps: 6, load: Math.round(chosenOneRM * 0.85) },
    { pct: 80, reps: 8, load: Math.round(chosenOneRM * 0.8) },
    { pct: 75, reps: 10, load: Math.round(chosenOneRM * 0.75) },
    { pct: 70, reps: 12, load: Math.round(chosenOneRM * 0.7) },
  ];

  return (
    <View style={styles.container}>
      <ScreenHeader title={t('progress.title')}>
        <SegmentedControl
          options={progressSections}
          value={activeSection}
          onChange={setActiveSection}
          style={styles.sectionSwitcher}
        />
      </ScreenHeader>

      {activeSection === 'records' ? (
        <RecordsSection analytics={analytics} />
      ) : activeSection === 'overview' ? (
        <ProgressCharts
          analytics={analytics}
          bodyWeight={
            bodyWeightEnabled
              ? { entries: bodyWeight.entries, onLog: () => setShowBodyWeightLog(true) }
              : undefined
          }
        />
      ) : (
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: dockInset }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.toolCard}>
            <View style={styles.toolHeader}>
              <Calculator size={18} color={colors.primary} />
              <Text style={styles.toolTitle}>{t('progress.calc.title')}</Text>
            </View>
            <Text style={styles.toolSubtitle}>{t('progress.calc.subtitle')}</Text>

            <View style={styles.inputsRow}>
              <View style={styles.inputCol}>
                <Text style={styles.inputLabel}>{t('progress.calc.weightLabel', { unit })}</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="decimal-pad"
                  value={weight}
                  onChangeText={setWeight}
                  selectTextOnFocus={true}
                />
              </View>

              <View style={styles.inputCol}>
                <Text style={styles.inputLabel}>{t('progress.calc.repsLabel')}</Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="number-pad"
                  value={reps}
                  onChangeText={setReps}
                  selectTextOnFocus={true}
                />
              </View>
            </View>

            {/* 1RM Output Big Display */}
            <View style={styles.resultBox}>
              <Text style={styles.resultLabel}>{t('progress.calc.result')}</Text>
              <Text style={styles.resultValue}>{formatWeight(chosenOneRM, unit)}</Text>
              <Text style={styles.resultFormula}>
                {ONE_RM_FORMULAS.map((formula, index) => (
                  <Text
                    key={formula}
                    style={formula === oneRmFormula ? styles.resultFormulaChosen : undefined}
                  >
                    {index > 0 ? ' • ' : ''}
                    {oneRmFormulaLabel(formula, t)}: {kgToDisplay(oneRM[formula], unit)} {unit}
                  </Text>
                ))}
              </Text>
            </View>

            {/* Training Percentage Table */}
            <Text style={styles.tableHeading}>{t('progress.calc.loads')}</Text>
            <View style={styles.percentagesGrid}>
              {percentages.map((p, idx) => (
                <View key={idx} style={styles.pctRow}>
                  <Text style={styles.pctLabel}>{p.pct}%</Text>
                  <Text style={styles.pctReps}>({t('common.repsCount', { count: p.reps })})</Text>
                  <Text style={styles.pctValue}>
                    {kgToDisplay(p.load, unit)} {unit}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* Standalone Barbell Plate Calculator Button */}
          <View style={styles.toolCard}>
            <View style={styles.toolHeader}>
              <Dumbbell size={18} color={colors.primary} />
              <Text style={styles.toolTitle}>{t('progress.plate.title')}</Text>
            </View>
            <Text style={styles.toolSubtitle}>{t('progress.plate.subtitle')}</Text>

            <AppTouchable
              style={styles.actionBtn}
              onPress={() => setShowPlateCalc(true)}
              accessibilityRole="button"
              accessibilityLabel={t('progress.plate.openA11y')}
            >
              <Calculator size={18} color={colors.black} />
              <Text style={styles.actionBtnText}>{t('progress.plate.open')}</Text>
            </AppTouchable>
          </View>

          <StrengthStandardsCard />

          <DataTransferSection
            backup={backup}
            csv={csv}
            gyms={analytics.gyms}
            onRoutinesImported={refreshAfterImport}
          />
        </ScrollView>
      )}

      <PlateCalculatorModal
        visible={showPlateCalc}
        initialWeight={numWeight || 100}
        unit={unit}
        onClose={() => setShowPlateCalc(false)}
      />

      <BodyWeightModal
        visible={showBodyWeightLog}
        entries={bodyWeight.entries}
        unit={unit}
        onSave={bodyWeight.logWeight}
        onDelete={bodyWeight.deleteWeight}
        onClose={() => setShowBodyWeightLog(false)}
      />
    </View>
  );
};

export const AnalyticsScreen = React.memo(AnalyticsScreenInner);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 120,
  },
  sectionSwitcher: {
    marginTop: 14,
  },
  toolCard: {
    ...slate,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
  },
  toolHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  toolTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  toolSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 14,
  },
  inputsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  inputCol: {
    flex: 1,
  },
  inputLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: colors.surfaceHigh,
    borderRadius: 12,
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    paddingHorizontal: 14,
    paddingVertical: 10,
    textAlign: 'center',
  },
  resultBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    marginBottom: 18,
  },
  resultLabel: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
    marginBottom: 4,
  },
  resultValue: {
    color: colors.text,
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  resultFormula: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 4,
  },
  resultFormulaChosen: {
    color: colors.text,
    fontWeight: '700',
  },
  tableHeading: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  percentagesGrid: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  pctRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderStrong,
  },
  pctLabel: {
    color: colors.text,
    fontWeight: '700',
    width: 45,
  },
  pctReps: {
    color: colors.textSecondary,
    flex: 1,
  },
  pctValue: {
    ...type.number,
    color: colors.text,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
    paddingVertical: 13,
    borderRadius: 14,
    gap: 8,
  },
  actionBtnText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
});
