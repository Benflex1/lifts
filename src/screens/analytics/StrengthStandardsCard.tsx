import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Award } from 'lucide-react-native';
import { getExerciseStats } from '../../database/db';
import { useSettings } from '../../context/SettingsContext';
import { useBodyWeightLog } from '../../hooks/useBodyWeightLog';
import { useReloadOnActivate } from '../../hooks/useReloadOnActivate';
import { useI18n } from '../../i18n';
import { colors, slate } from '../../theme';
import { reportError } from '../../utils/errorReporting';
import { formatWeight } from '../../utils/units';
import {
  REFERENCE_BODY_WEIGHT_KG,
  STANDARD_LIFTS,
  STRENGTH_LEVELS,
  classifyLift,
  loadBestE1rms,
  pickBodyWeightKg,
  thresholdsFor,
  type LiftStandard,
} from '../../workout/strength-standards';

type BestByLift = Record<LiftStandard['key'], number | null>;

/**
 * The user's best estimated 1RM per big lift against thresholds scaled to their latest logged
 * body weight (male reference ratios). Best 1RM is `getExerciseStats(id).global`, i.e. across all
 * gyms like the Records tab, and follows the chosen 1RM formula.
 */
export function StrengthStandardsCard() {
  const { t } = useI18n();
  const { unit, bodyWeightEnabled, oneRmFormula } = useSettings();
  const bodyWeightLog = useBodyWeightLog(bodyWeightEnabled);
  const [best, setBest] = useState<BestByLift | null>(null);
  const loadVersion = useRef(0);

  const load = useCallback(async () => {
    const current = ++loadVersion.current;
    try {
      const loaded = await loadBestE1rms(
        async id => (await getExerciseStats(id)).global.estimated1RM,
      );
      if (current === loadVersion.current) setBest(loaded);
    } catch (error) {
      reportError(error, { scope: 'analytics.strengthStandards' });
      if (current === loadVersion.current) {
        setBest({ bench: null, squat: null, deadlift: null, ohp: null });
      }
    }
  }, []);

  // The formula changes every estimate, so reload with it; also when the tab is re-entered.
  useEffect(() => {
    void load();
  }, [load, oneRmFormula]);
  useReloadOnActivate(() => {
    void load();
    void bodyWeightLog.reload();
  });

  const bodyWeightKg = useMemo(
    () => pickBodyWeightKg(bodyWeightLog.entries, bodyWeightEnabled),
    [bodyWeightLog.entries, bodyWeightEnabled],
  );

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Award size={18} color={colors.primary} />
        <Text style={styles.title}>{t('strength.title')}</Text>
      </View>
      <Text style={styles.subtitle}>
        {bodyWeightKg === null
          ? t('strength.captionReference', {
              weight: formatWeight(REFERENCE_BODY_WEIGHT_KG, unit),
            })
          : t('strength.captionScaled', { weight: formatWeight(bodyWeightKg, unit) })}
      </Text>

      {STANDARD_LIFTS.map(lift => {
        const liftName = t(`strength.lift.${lift.key}` as const);
        const thresholds = thresholdsFor(lift, bodyWeightKg);
        const e1rm = best?.[lift.key] ?? null;
        const result = classifyLift(e1rm ?? 0, lift, bodyWeightKg);
        const levelName = t(`strength.level.${result.level}` as const);
        const nextName =
          result.nextLevelKg === null
            ? ''
            : t(
                `strength.level.${STRENGTH_LEVELS[STRENGTH_LEVELS.indexOf(result.level) + 1]}` as const,
              );
        const a11yLabel =
          result.nextLevelKg === null
            ? t('strength.a11yTop', { lift: liftName, level: levelName })
            : e1rm === null
              ? t('strength.a11yNone', {
                  lift: liftName,
                  next: formatWeight(result.nextLevelKg, unit),
                })
              : t('strength.a11yNext', {
                  lift: liftName,
                  level: levelName,
                  distance: formatWeight(Math.max(0, result.nextLevelKg - e1rm), unit),
                  next: nextName,
                });
        return (
          <View key={lift.key} style={styles.row}>
            <View style={styles.rowHead}>
              <Text style={styles.lift}>{liftName}</Text>
              <View style={styles.chip}>
                <Text style={styles.chipText}>{levelName}</Text>
              </View>
            </View>
            <Text style={styles.best}>
              {t('strength.yourBest', {
                value: e1rm === null ? '—' : formatWeight(e1rm, unit),
              })}
            </Text>
            <View
              style={styles.track}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={a11yLabel}
              accessibilityValue={{
                min: 0,
                max: 100,
                now: Math.round(result.progressToNext * 100),
              }}
            >
              <View style={[styles.fill, { width: `${result.progressToNext * 100}%` }]} />
            </View>
            <Text style={styles.values}>
              {t('strength.thresholds', {
                beginner: formatWeight(thresholds.beginnerKg, unit),
                intermediate: formatWeight(thresholds.intermediateKg, unit),
                advanced: formatWeight(thresholds.advancedKg, unit),
              })}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...slate,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  title: { color: colors.text, fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  subtitle: { color: colors.textMuted, fontSize: 13, lineHeight: 18, marginBottom: 14 },
  row: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderStrong,
  },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lift: { color: colors.text, fontWeight: '700', fontSize: 14 },
  chip: {
    backgroundColor: colors.surfaceHigh,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  chipText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  best: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceHigh,
    marginVertical: 8,
    overflow: 'hidden',
  },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.success },
  values: { color: colors.textSecondary, fontSize: 12 },
});
