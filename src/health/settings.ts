import { englishTranslate, type Translate } from '../i18n';
import { failureText, UserMessageError } from '../utils/invariant';
import type { HealthProvider } from './contract';

export interface HealthSyncNotificationAction {
  label: string;
  onPress: () => void | Promise<void>;
}

interface HealthSyncNotification {
  title: string;
  message: string;
  action?: HealthSyncNotificationAction;
}

export async function authorizeHealthSync(
  provider: HealthProvider | null,
  t: Translate = englishTranslate,
): Promise<void> {
  const unavailableError = new UserMessageError(t('settings.health.unavailable'));
  const permissionError = new UserMessageError(t('settings.health.permissionDenied'));
  if (!provider) throw unavailableError;

  let available: boolean;
  try {
    available = await provider.isAvailable();
  } catch {
    throw unavailableError;
  }

  if (!available) throw unavailableError;

  let authorization: 'granted' | 'denied' | 'unavailable';
  try {
    authorization = await provider.requestWriteAuthorization();
  } catch {
    throw permissionError;
  }

  if (authorization !== 'granted') throw permissionError;
}

export interface HealthSyncSettingDependencies {
  loadProvider: () => Promise<HealthProvider | null>;
  persist: (enabled: boolean) => Promise<void>;
  setState: (enabled: boolean) => void;
  notify: (options: HealthSyncNotification) => Promise<void> | void;
  retryPendingHealthSyncs?: () => Promise<unknown>;
  logRetryFailure?: (error: unknown) => void;
  /** Translator for the dialog text; defaults to English. */
  t?: Translate;
}

export async function updateHealthSyncSetting(
  enabled: boolean,
  current: boolean,
  dependencies: HealthSyncSettingDependencies,
): Promise<boolean> {
  if (enabled === current) return current;
  const t = dependencies.t ?? englishTranslate;

  if (enabled) {
    let provider: HealthProvider | null = null;
    let authorizationFailed = false;
    try {
      provider = await dependencies.loadProvider();
      if (!provider) return current;

      authorizationFailed = true;
      await authorizeHealthSync(provider, t);
      authorizationFailed = false;
      dependencies.setState(true);
      await dependencies.persist(true);
      if (dependencies.retryPendingHealthSyncs) {
        try {
          void dependencies.retryPendingHealthSyncs().catch(error => {
            if (dependencies.logRetryFailure) {
              dependencies.logRetryFailure(error);
            } else {
              console.error('Unable to retry pending health syncs', error);
            }
          });
        } catch (error) {
          if (dependencies.logRetryFailure) {
            dependencies.logRetryFailure(error);
          } else {
            console.error('Unable to retry pending health syncs', error);
          }
        }
      }
      return true;
    } catch (error) {
      dependencies.setState(current);
      await dependencies.notify({
        title: t('settings.errorTitle'),
        message: failureText(error, t('settings.health.saveFailed')),
        action:
          authorizationFailed && provider?.openPermissionSettings
            ? {
                label: t('settings.health.openSettings'),
                onPress: () => provider!.openPermissionSettings!(),
              }
            : undefined,
      });
      throw error;
    }
  }

  dependencies.setState(false);
  try {
    await dependencies.persist(false);
    return false;
  } catch (error) {
    dependencies.setState(current);
    await dependencies.notify({
      title: t('settings.errorTitle'),
      message: failureText(error, t('settings.health.saveFailed')),
    });
    throw error;
  }
}
