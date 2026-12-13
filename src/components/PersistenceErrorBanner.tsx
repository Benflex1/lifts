import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Share,
  Platform,
} from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { usePersistenceError, useWorkoutActions } from '../context/WorkoutContext';
import { useDialog } from '../context/DialogContext';
import { Workout } from '../types';
import { colors, radii } from '../theme';
import { errorMessage } from '../utils/invariant';
import { saveBackupJson } from '../utils/saveBackup';
import { useI18n } from '../i18n';

interface PersistenceErrorBannerProps {
  workout: Workout | null;
}

/**
 * Non-dismissible warning shown when the session controller could not write the
 * active workout draft. Offers a retry and a share-a-copy fallback so an app kill
 * cannot silently lose the session.
 */
export function PersistenceErrorBanner({ workout }: PersistenceErrorBannerProps) {
  const persistenceError = usePersistenceError();
  const { retryPersistence } = useWorkoutActions();
  const { notify } = useDialog();
  const { t } = useI18n();
  const [retrying, setRetrying] = useState(false);

  if (!persistenceError) {
    return null;
  }

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await retryPersistence();
    } catch (error: unknown) {
      await notify({
        title: t('dialogs.persistence.stillNotSaving'),
        message: errorMessage(error) || t('dialogs.persistence.retryFailed'),
      });
    } finally {
      setRetrying(false);
    }
  };

  const handleShare = async () => {
    if (!workout) return;
    try {
      if (Platform.OS === 'web') {
        await saveBackupJson(
          JSON.stringify(workout, null, 2),
          `lifts-unsaved-workout-${workout.id}.json`,
        );
        return;
      }
      await Share.share({
        title: t('dialogs.persistence.unsavedTitle', { name: workout.name }),
        message: JSON.stringify(workout, null, 2),
      });
    } catch (error: unknown) {
      await notify({
        title: t('dialogs.persistence.shareFailedTitle'),
        message: errorMessage(error) || t('dialogs.persistence.shareUnavailable'),
      });
    }
  };

  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <View style={styles.messageRow}>
        <AlertTriangle size={18} color={colors.danger} style={styles.icon} />
        <View style={styles.textContainer}>
          <Text style={styles.title}>{t('dialogs.persistence.title')}</Text>
          <Text style={styles.description}>
            {persistenceError.message || t('dialogs.persistence.fallbackMessage')}
          </Text>
        </View>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={handleShare}
          disabled={!workout}
          accessibilityRole="button"
          accessibilityLabel={
            Platform.OS === 'web'
              ? t('dialogs.persistence.saveCopyA11y')
              : t('dialogs.persistence.shareCopyA11y')
          }
        >
          <Text style={styles.secondaryButtonText}>
            {Platform.OS === 'web'
              ? t('dialogs.persistence.saveCopy')
              : t('dialogs.persistence.shareCopy')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={handleRetry}
          disabled={retrying}
          accessibilityRole="button"
          accessibilityLabel={t('dialogs.persistence.retryA11y')}
        >
          {retrying ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <Text style={styles.retryButtonText}>{t('dialogs.persistence.retry')}</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 12,
    marginTop: 8,
    padding: 16,
    borderRadius: radii.xl,
    backgroundColor: colors.dangerSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.danger,
    gap: 12,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  icon: {
    marginTop: 1,
    marginRight: 10,
  },
  textContainer: {
    flex: 1,
  },
  title: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  description: {
    color: colors.dangerLight,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  secondaryButton: {
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.danger,
  },
  secondaryButtonText: {
    color: colors.dangerLight,
    fontSize: 14,
    fontWeight: '600',
  },
  retryButton: {
    minWidth: 92,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: 20,
    backgroundColor: colors.danger,
  },
  retryButtonText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
});
