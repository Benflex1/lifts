import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Switch,
  Platform,
} from 'react-native';
import { X, Check } from 'lucide-react-native';
import { useSettings } from '../context/SettingsContext';
import { WeightUnit } from '../utils/units';
import { GymProfilesModal } from './GymProfilesModal';
import { useWorkout } from '../context/WorkoutContext';
import { colors } from '../theme';
import {
  ExactAlarmStatus,
  getExactAlarmStatus,
  openExactAlarmSettings,
} from '../utils/exactAlarms';
import {
  AutomaticBackupState,
  automaticBackupErrorText,
  chooseAutomaticBackupFolder,
  getAutomaticBackupState,
  runAutomaticBackup,
  setAutomaticBackupEnabled,
} from '../utils/automaticBackup';
import { useDialog } from '../context/DialogContext';
import { failureText } from '../utils/invariant';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';
import { SegmentedControl } from './ui';
import { RestTimeWheelModal } from './RestTimeWheelModal';
import { OnboardingModal } from './OnboardingModal';
import { ReminderSettings } from './ReminderSettings';
import { workoutRemindersSupported } from '../utils/workoutReminders';
import { formatRestSetting } from '../workout/sets';
import { restSoundSubtitleKey } from '../utils/restTimer';
import { formatDate } from '../utils/dates';
import { useI18n, type MessageKey } from '../i18n';
import {
  LocalePreference,
  ONE_RM_FORMULAS,
  oneRmFormulaLabel,
  WeekStart,
} from '../workout/preferences';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
}

const WEEK_START_LABELS: Record<WeekStart, MessageKey> = {
  monday: 'settings.weekStartMonday',
  sunday: 'settings.weekStartSunday',
};
const WEEK_START_OPTIONS: WeekStart[] = ['monday', 'sunday'];
const LOCALE_PREFERENCES: LocalePreference[] = ['system', 'en', 'de'];
const LOCALE_PREFERENCE_LABELS: Record<LocalePreference, MessageKey> = {
  system: 'settings.languageSystem',
  en: 'settings.languageEnglish',
  de: 'settings.languageGerman',
};

export function SettingsModal({ visible, onClose }: SettingsModalProps) {
  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.
  const modalA11yRef = useModalAccessibility(visible);
  const {
    unit,
    setUnit,
    gymTrackingEnabled,
    setGymTrackingEnabled,
    healthSyncEnabled,
    setHealthSyncEnabled,
    remoteImagesEnabled,
    setRemoteImagesEnabled,
    trackingTypesEnabled,
    setTrackingTypesEnabled,
    overloadEnabled,
    setOverloadEnabled,
    bodyWeightEnabled,
    setBodyWeightEnabled,
    defaultRestSeconds,
    setDefaultRestSeconds,
    hapticsEnabled,
    setHapticsEnabled,
    oneRmFormula,
    setOneRmFormula,
    localePreference,
    setLocalePreference,
    weekStart,
    setWeekStart,
    restSoundEnabled,
    setRestSoundEnabled,
    reminderSettings,
    setReminderSettings,
    reminderSyncOutcome,
  } = useSettings();
  const { t, formatLocale } = useI18n();
  const [showRestWheel, setShowRestWheel] = useState(false);
  const { activeWorkout, refreshGyms } = useWorkout();
  const [isSaving, setIsSaving] = useState(false);
  const [isBackupBusy, setIsBackupBusy] = useState(false);
  const [automaticBackup, setAutomaticBackup] = useState<AutomaticBackupState>({
    directoryUri: null,
    enabled: false,
    lastSuccessAt: null,
    lastError: null,
  });
  const [showGymProfiles, setShowGymProfiles] = useState(false);
  const [showWelcomeGuide, setShowWelcomeGuide] = useState(false);
  const [exactAlarmStatus, setExactAlarmStatus] = useState<ExactAlarmStatus>('unsupported');
  const { notify } = useDialog();

  const refreshAutomaticBackupState = useCallback(async () => {
    try {
      setAutomaticBackup(await getAutomaticBackupState());
    } catch (error) {
      console.error('Unable to load automatic backup settings', error);
    }
  }, []);

  // Re-check when the modal opens and when the user returns from system settings.
  useEffect(() => {
    if (!visible) return;
    setExactAlarmStatus(getExactAlarmStatus());
    void refreshAutomaticBackupState();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        setExactAlarmStatus(getExactAlarmStatus());
        void refreshAutomaticBackupState();
      }
    });
    return () => subscription.remove();
  }, [visible, refreshAutomaticBackupState]);

  // Lives outside the settings sheet's own visibility: the sheet closes as the guide opens.
  const welcomeGuide = (
    <OnboardingModal visible={showWelcomeGuide} onFinish={() => setShowWelcomeGuide(false)} />
  );

  if (!visible) return welcomeGuide;

  const handleUnitChange = async (newUnit: WeightUnit) => {
    if (newUnit === unit || isSaving) return;
    setIsSaving(true);
    try {
      await setUnit(newUnit);
    } catch {
      // Error handled by SettingsContext notification.
    } finally {
      setIsSaving(false);
    }
  };

  const handleGymTrackingChange = async (enabled: boolean) => {
    if (isSaving || enabled === gymTrackingEnabled) return;
    setIsSaving(true);
    try {
      await setGymTrackingEnabled(enabled);
    } catch {
      // Error handled by SettingsContext notification.
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoteImagesChange = async (enabled: boolean) => {
    if (isSaving || enabled === remoteImagesEnabled) return;
    setIsSaving(true);
    try {
      await setRemoteImagesEnabled(enabled);
    } catch {
      // Error handled by SettingsContext notification.
    } finally {
      setIsSaving(false);
    }
  };

  const handleTrackingTypesChange = async (enabled: boolean) => {
    if (isSaving || enabled === trackingTypesEnabled) return;
    setIsSaving(true);
    try {
      await setTrackingTypesEnabled(enabled);
    } catch {
      // Error handled by SettingsContext notification.
    } finally {
      setIsSaving(false);
    }
  };

  const handleBodyWeightChange = async (enabled: boolean) => {
    if (isSaving || enabled === bodyWeightEnabled) return;
    setIsSaving(true);
    try {
      await setBodyWeightEnabled(enabled);
    } catch {
      // Error handled by SettingsContext notification.
    } finally {
      setIsSaving(false);
    }
  };

  const handleDefaultRestSave = async (seconds: number) => {
    setShowRestWheel(false);
    try {
      await setDefaultRestSeconds(seconds);
    } catch {
      // Error handled by SettingsContext notification.
    }
  };

  const handleOverloadChange = async (enabled: boolean) => {
    if (isSaving || enabled === overloadEnabled) return;
    setIsSaving(true);
    try {
      await setOverloadEnabled(enabled);
    } catch {
      // Error handled by SettingsContext notification.
    } finally {
      setIsSaving(false);
    }
  };

  const handleHealthSyncChange = async (enabled: boolean) => {
    if (isSaving || enabled === healthSyncEnabled) return;
    setIsSaving(true);
    try {
      await setHealthSyncEnabled(enabled);
    } catch {
      // Error handled by SettingsContext notification.
    } finally {
      setIsSaving(false);
    }
  };

  const handleChooseBackupFolder = async () => {
    if (isBackupBusy) return;
    setIsBackupBusy(true);
    try {
      const directoryUri = await chooseAutomaticBackupFolder(automaticBackup.directoryUri, {}, t);
      if (directoryUri) await refreshAutomaticBackupState();
    } catch (error: any) {
      await notify({
        title: t('settings.backupFolderErrorTitle'),
        message: failureText(error, t('settings.backupFolderErrorMessage')),
      });
    } finally {
      setIsBackupBusy(false);
    }
  };

  const handleAutomaticBackupChange = async (enabled: boolean) => {
    if (isBackupBusy || enabled === automaticBackup.enabled) return;
    setIsBackupBusy(true);
    try {
      await setAutomaticBackupEnabled(enabled, t);
      await refreshAutomaticBackupState();
    } catch (error: any) {
      await notify({
        title: t('settings.autoBackupErrorTitle'),
        message: failureText(error, t('settings.autoBackupErrorMessage')),
      });
    } finally {
      setIsBackupBusy(false);
    }
  };

  const handleBackupNow = async () => {
    if (isBackupBusy || !automaticBackup.directoryUri) return;
    setIsBackupBusy(true);
    try {
      await runAutomaticBackup({ force: true, t });
      await refreshAutomaticBackupState();
      await notify({
        title: t('data.saveDoneTitle'),
        message: t('settings.backupSavedMessage'),
      });
    } catch (error: any) {
      await refreshAutomaticBackupState();
      await notify({
        title: t('settings.backupFailedTitle'),
        message: failureText(error, t('settings.backupFailedMessage')),
      });
    } finally {
      setIsBackupBusy(false);
    }
  };

  const handleClose = () => {
    setShowGymProfiles(false);
    onClose();
  };

  return (
    <>
      <Modal
        visible={visible}
        animationType="fade"
        transparent={true}
        onRequestClose={handleClose}
        accessibilityViewIsModal={true}
      >
        <View ref={modalA11yRef} accessibilityViewIsModal style={styles.overlay}>
          <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.title}>{t('settings.title')}</Text>
              <TouchableOpacity
                onPress={handleClose}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel={t('settings.closeA11y')}
              >
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.settingsContent} keyboardShouldPersistTaps="handled">
              <View style={styles.section}>
                <View style={styles.settingHeaderRow}>
                  <View style={styles.settingTextContainer}>
                    <Text style={styles.sectionTitle}>{t('settings.gymTrackingTitle')}</Text>
                    <Text style={styles.sectionSubtitle}>{t('settings.gymTrackingSubtitle')}</Text>
                  </View>
                  <Switch
                    value={gymTrackingEnabled}
                    onValueChange={handleGymTrackingChange}
                    disabled={isSaving}
                    trackColor={{ false: colors.control, true: colors.primary }}
                    thumbColor={gymTrackingEnabled ? colors.text : colors.textSecondary}
                    accessibilityLabel={t('settings.gymTrackingTitle')}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: gymTrackingEnabled, disabled: isSaving }}
                  />
                </View>
                <TouchableOpacity
                  style={styles.manageButton}
                  onPress={() => setShowGymProfiles(true)}
                  disabled={isSaving}
                  accessibilityRole="button"
                  accessibilityLabel={t('settings.manageGymsA11y')}
                >
                  <Text style={styles.manageButtonText}>{t('settings.manageGyms')}</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.section}>
                <View style={styles.settingHeaderRow}>
                  <View style={styles.settingTextContainer}>
                    <Text style={styles.sectionTitle}>{t('settings.nextTargetsTitle')}</Text>
                    <Text style={styles.sectionSubtitle}>{t('settings.nextTargetsSubtitle')}</Text>
                  </View>
                  <Switch
                    value={overloadEnabled}
                    onValueChange={handleOverloadChange}
                    disabled={isSaving}
                    trackColor={{ false: colors.control, true: colors.primary }}
                    thumbColor={overloadEnabled ? colors.text : colors.textSecondary}
                    accessibilityLabel={t('settings.nextTargetsTitle')}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: overloadEnabled, disabled: isSaving }}
                  />
                </View>
              </View>

              <View style={styles.section}>
                <View style={styles.settingHeaderRow}>
                  <View style={styles.settingTextContainer}>
                    <Text style={styles.sectionTitle}>{t('settings.trackingTypesTitle')}</Text>
                    <Text style={styles.sectionSubtitle}>
                      {t('settings.trackingTypesSubtitle')}
                    </Text>
                  </View>
                  <Switch
                    value={trackingTypesEnabled}
                    onValueChange={handleTrackingTypesChange}
                    disabled={isSaving}
                    trackColor={{ false: colors.control, true: colors.primary }}
                    thumbColor={trackingTypesEnabled ? colors.text : colors.textSecondary}
                    accessibilityLabel={t('settings.trackingTypesA11y')}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: trackingTypesEnabled, disabled: isSaving }}
                  />
                </View>
              </View>

              <View style={styles.section}>
                <View style={styles.settingHeaderRow}>
                  <View style={styles.settingTextContainer}>
                    <Text style={styles.sectionTitle}>{t('settings.bodyWeightTitle')}</Text>
                    <Text style={styles.sectionSubtitle}>{t('settings.bodyWeightSubtitle')}</Text>
                  </View>
                  <Switch
                    value={bodyWeightEnabled}
                    onValueChange={handleBodyWeightChange}
                    disabled={isSaving}
                    trackColor={{ false: colors.control, true: colors.primary }}
                    thumbColor={bodyWeightEnabled ? colors.text : colors.textSecondary}
                    accessibilityLabel={t('settings.bodyWeightTitle')}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: bodyWeightEnabled, disabled: isSaving }}
                  />
                </View>
              </View>

              <View style={styles.section}>
                <View style={styles.settingHeaderRow}>
                  <View style={styles.settingTextContainer}>
                    <Text style={styles.sectionTitle}>{t('settings.photosTitle')}</Text>
                    <Text style={styles.sectionSubtitle}>{t('settings.photosSubtitle')}</Text>
                  </View>
                  <Switch
                    value={remoteImagesEnabled}
                    onValueChange={handleRemoteImagesChange}
                    disabled={isSaving}
                    trackColor={{ false: colors.control, true: colors.primary }}
                    thumbColor={remoteImagesEnabled ? colors.text : colors.textSecondary}
                    accessibilityLabel={t('settings.photosTitle')}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: remoteImagesEnabled, disabled: isSaving }}
                  />
                </View>
              </View>

              {Platform.OS === 'android' && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>{t('settings.autoBackupTitle')}</Text>
                  <Text style={styles.sectionSubtitle}>{t('settings.autoBackupSubtitle')}</Text>
                  <Text style={styles.backupStatus}>
                    {automaticBackup.directoryUri
                      ? t('settings.backupFolderSelected')
                      : t('settings.backupFolderChoose')}
                  </Text>
                  <TouchableOpacity
                    style={styles.manageButton}
                    onPress={handleChooseBackupFolder}
                    disabled={isBackupBusy}
                    accessibilityRole="button"
                    accessibilityLabel={
                      automaticBackup.directoryUri
                        ? t('settings.changeFolderA11y')
                        : t('settings.chooseFolderA11y')
                    }
                  >
                    <Text style={styles.manageButtonText}>
                      {automaticBackup.directoryUri
                        ? t('settings.changeFolder')
                        : t('settings.chooseFolder')}
                    </Text>
                  </TouchableOpacity>
                  <View style={[styles.settingHeaderRow, styles.backupSwitchRow]}>
                    <View style={styles.settingTextContainer}>
                      <Text style={styles.backupSwitchTitle}>{t('settings.afterWorkout')}</Text>
                    </View>
                    <Switch
                      value={automaticBackup.enabled}
                      onValueChange={handleAutomaticBackupChange}
                      disabled={isBackupBusy || !automaticBackup.directoryUri}
                      trackColor={{ false: colors.control, true: colors.primary }}
                      thumbColor={automaticBackup.enabled ? colors.text : colors.textSecondary}
                      accessibilityLabel={t('settings.autoBackupA11y')}
                      accessibilityRole="switch"
                      accessibilityState={{
                        checked: automaticBackup.enabled,
                        disabled: isBackupBusy || !automaticBackup.directoryUri,
                      }}
                    />
                  </View>
                  <TouchableOpacity
                    style={[styles.manageButton, styles.backupNowButton]}
                    onPress={handleBackupNow}
                    disabled={isBackupBusy || !automaticBackup.directoryUri}
                    accessibilityRole="button"
                    accessibilityLabel={t('settings.backUpNowA11y')}
                  >
                    {isBackupBusy ? (
                      <ActivityIndicator size="small" color={colors.textSoft} />
                    ) : (
                      <Text style={styles.manageButtonText}>{t('settings.backUpNow')}</Text>
                    )}
                  </TouchableOpacity>
                  <Text style={styles.backupStatus}>
                    {automaticBackup.lastSuccessAt
                      ? t('settings.lastBackup', {
                          date: formatDate(
                            automaticBackup.lastSuccessAt,
                            'dateTimeNumeric',
                            formatLocale,
                          ),
                        })
                      : t('settings.noBackupYet')}
                  </Text>
                  {!!automaticBackup.lastError && (
                    <Text style={styles.backupError}>
                      {t('settings.latestAttemptFailed', {
                        error: automaticBackupErrorText(automaticBackup.lastError, t),
                      })}
                    </Text>
                  )}
                </View>
              )}

              {Platform.OS !== 'web' && (
                <View style={styles.section}>
                  <View style={styles.settingHeaderRow}>
                    <View style={styles.settingTextContainer}>
                      <Text style={styles.sectionTitle}>{t('settings.healthSyncTitle')}</Text>
                      <Text style={styles.sectionSubtitle}>{t('settings.healthSyncSubtitle')}</Text>
                    </View>
                    <Switch
                      value={healthSyncEnabled}
                      onValueChange={handleHealthSyncChange}
                      disabled={isSaving}
                      trackColor={{ false: colors.control, true: colors.primary }}
                      thumbColor={healthSyncEnabled ? colors.text : colors.textSecondary}
                      accessibilityLabel={t('settings.healthSyncTitle')}
                      accessibilityRole="switch"
                      accessibilityState={{ checked: healthSyncEnabled, disabled: isSaving }}
                    />
                  </View>
                </View>
              )}

              {exactAlarmStatus === 'denied' && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>{t('settings.alarmsTitle')}</Text>
                  <Text style={styles.sectionSubtitle}>{t('settings.alarmsSubtitle')}</Text>
                  <TouchableOpacity
                    style={styles.manageButton}
                    onPress={() => openExactAlarmSettings()}
                    accessibilityRole="button"
                    accessibilityLabel={t('settings.allowAlarmsA11y')}
                  >
                    <Text style={styles.manageButtonText}>{t('settings.allowAlarms')}</Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.section}>
                <TouchableOpacity
                  style={styles.settingHeaderRow}
                  onPress={() => setShowRestWheel(true)}
                  accessibilityRole="button"
                  accessibilityLabel={t('settings.defaultRestA11y', {
                    value: formatRestSetting(defaultRestSeconds, t('settings.off')),
                  })}
                >
                  <View style={styles.settingTextContainer}>
                    <Text style={styles.sectionTitle}>{t('settings.defaultRestTitle')}</Text>
                    <Text style={styles.sectionSubtitle}>{t('settings.defaultRestSubtitle')}</Text>
                  </View>
                  <Text style={styles.sectionTitle}>
                    {formatRestSetting(defaultRestSeconds, t('settings.off'))}
                  </Text>
                </TouchableOpacity>
              </View>

              {Platform.OS !== 'web' && (
                <View style={styles.section}>
                  <View style={styles.settingHeaderRow}>
                    <View style={styles.settingTextContainer}>
                      <Text style={styles.sectionTitle}>{t('settings.hapticsTitle')}</Text>
                      <Text style={styles.sectionSubtitle}>{t('settings.hapticsSubtitle')}</Text>
                    </View>
                    <Switch
                      value={hapticsEnabled}
                      onValueChange={value => void setHapticsEnabled(value).catch(() => {})}
                      trackColor={{ false: colors.control, true: colors.primary }}
                      thumbColor={hapticsEnabled ? colors.text : colors.textSecondary}
                      accessibilityLabel={t('settings.hapticsTitle')}
                      accessibilityRole="switch"
                      accessibilityState={{ checked: hapticsEnabled }}
                    />
                  </View>
                </View>
              )}

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t('settings.languageTitle')}</Text>
                <SegmentedControl
                  options={LOCALE_PREFERENCES.map(preference => ({
                    key: preference,
                    label: t(LOCALE_PREFERENCE_LABELS[preference]),
                  }))}
                  value={localePreference}
                  onChange={preference => void setLocalePreference(preference).catch(() => {})}
                  accessibilityLabel={t('settings.languageTitle')}
                />
                <Text style={styles.sectionSubtitle}>{t('settings.languageSubtitle')}</Text>
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t('settings.weekStartTitle')}</Text>
                <SegmentedControl
                  options={WEEK_START_OPTIONS.map(option => ({
                    key: option,
                    label: t(WEEK_START_LABELS[option]),
                  }))}
                  value={weekStart}
                  onChange={option => void setWeekStart(option).catch(() => {})}
                  accessibilityLabel={t('settings.weekStartTitle')}
                />
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t('settings.oneRmTitle')}</Text>
                <SegmentedControl
                  options={ONE_RM_FORMULAS.map(formula => ({
                    key: formula,
                    label: oneRmFormulaLabel(formula, t),
                  }))}
                  value={oneRmFormula}
                  onChange={formula => void setOneRmFormula(formula).catch(() => {})}
                  accessibilityLabel={t('settings.oneRmTitle')}
                />
                <Text style={styles.sectionSubtitle}>{t('settings.oneRmSubtitle')}</Text>
              </View>

              <View style={styles.section}>
                <View style={styles.settingHeaderRow}>
                  <View style={styles.settingTextContainer}>
                    <Text style={styles.sectionTitle}>{t('settings.restSoundTitle')}</Text>
                    <Text style={styles.sectionSubtitle}>
                      {t(restSoundSubtitleKey(Platform.OS))}
                    </Text>
                  </View>
                  <Switch
                    value={restSoundEnabled}
                    onValueChange={value => void setRestSoundEnabled(value).catch(() => {})}
                    trackColor={{ false: colors.control, true: colors.primary }}
                    thumbColor={restSoundEnabled ? colors.text : colors.textSecondary}
                    accessibilityLabel={t('settings.restSoundTitle')}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: restSoundEnabled }}
                  />
                </View>
              </View>

              {workoutRemindersSupported() && (
                <View style={styles.section}>
                  <ReminderSettings
                    settings={reminderSettings}
                    weekStart={weekStart}
                    notificationsDenied={reminderSyncOutcome === 'denied'}
                    onChange={next => void setReminderSettings(next).catch(() => {})}
                  />
                </View>
              )}

              {/* Unit Setting Section */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t('settings.weightUnitTitle')}</Text>
                <Text style={styles.sectionSubtitle}>{t('settings.weightUnitSubtitle')}</Text>

                <View style={styles.unitOptions}>
                  <TouchableOpacity
                    style={[styles.unitOption, unit === 'kg' && styles.unitOptionActive]}
                    onPress={() => handleUnitChange('kg')}
                    accessibilityRole="button"
                    accessibilityLabel={t('settings.setUnitKgA11y')}
                    accessibilityState={{ selected: unit === 'kg' }}
                    disabled={isSaving}
                  >
                    <View style={styles.unitTextContainer}>
                      <Text
                        style={[
                          styles.unitOptionTitle,
                          unit === 'kg' && styles.unitOptionTitleActive,
                        ]}
                      >
                        {t('settings.unitKg')}
                      </Text>
                      <Text style={styles.unitOptionDescription}>{t('settings.unitMetric')}</Text>
                    </View>
                    {unit === 'kg' && <Check size={20} color={colors.primary} />}
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.unitOption, unit === 'lb' && styles.unitOptionActive]}
                    onPress={() => handleUnitChange('lb')}
                    accessibilityRole="button"
                    accessibilityLabel={t('settings.setUnitLbA11y')}
                    accessibilityState={{ selected: unit === 'lb' }}
                    disabled={isSaving}
                  >
                    <View style={styles.unitTextContainer}>
                      <Text
                        style={[
                          styles.unitOptionTitle,
                          unit === 'lb' && styles.unitOptionTitleActive,
                        ]}
                      >
                        {t('settings.unitLb')}
                      </Text>
                      <Text style={styles.unitOptionDescription}>{t('settings.unitImperial')}</Text>
                    </View>
                    {unit === 'lb' && <Check size={20} color={colors.primary} />}
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.section}>
                <TouchableOpacity
                  style={styles.manageButton}
                  onPress={() => {
                    setShowWelcomeGuide(true);
                    onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('onboarding.showGuide')}
                >
                  <Text style={styles.manageButtonText}>{t('onboarding.showGuide')}</Text>
                </TouchableOpacity>
              </View>

              {isSaving && (
                <View style={styles.savingRow}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={styles.savingText}>{t('logger.saving')}</Text>
                </View>
              )}
            </ScrollView>

            {/* Footer button */}
            <TouchableOpacity
              style={styles.doneButton}
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel={t('common.done')}
            >
              <Text style={styles.doneButtonText}>{t('common.done')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <RestTimeWheelModal
        visible={showRestWheel}
        initialSeconds={defaultRestSeconds}
        onClose={() => setShowRestWheel(false)}
        onSave={handleDefaultRestSave}
      />
      <GymProfilesModal
        visible={showGymProfiles}
        onClose={() => setShowGymProfiles(false)}
        activeWorkoutGymId={activeWorkout?.gymId}
        onGymsChanged={refreshGyms}
      />
      {welcomeGuide}
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...sheetChrome.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  container: {
    ...sheetChrome.dialog,
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    ...sheetChrome.title,
  },
  closeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.border,
  },
  section: {
    marginBottom: 20,
  },
  settingsContent: {
    flexShrink: 1,
  },
  settingHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingTextContainer: {
    flex: 1,
    paddingRight: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 4,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 14,
    lineHeight: 18,
  },
  unitOptions: {
    gap: 10,
  },
  manageButton: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.control,
    backgroundColor: colors.border,
  },
  manageButtonText: {
    color: colors.textSoft,
    fontSize: 14,
    fontWeight: '600',
  },
  backupSwitchRow: {
    marginTop: 8,
    marginBottom: 8,
  },
  backupSwitchTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSoft,
  },
  backupNowButton: {
    marginTop: 0,
    marginBottom: 8,
  },
  backupStatus: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 6,
    lineHeight: 17,
  },
  backupError: {
    fontSize: 12,
    color: colors.dangerLight,
    marginTop: 6,
    lineHeight: 17,
  },
  unitOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.border,
    borderWidth: 1,
    borderColor: colors.control,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  unitOptionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  unitTextContainer: {
    flex: 1,
  },
  unitOptionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textSoft,
  },
  unitOptionTitleActive: {
    color: colors.primary,
  },
  unitOptionDescription: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  savingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
  },
  savingText: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  doneButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  doneButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.onPrimary,
  },
});
