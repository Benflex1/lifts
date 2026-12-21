import React, { createContext, useContext, useState, ReactNode, useCallback } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { reportError } from '../utils/errorReporting';
import { getDialogActionErrorMessage } from '../utils/dialogAction';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from '../components/sheetChrome';
import { useI18n } from '../i18n';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

export interface NotifyOptions {
  title: string;
  message: string;
  buttonLabel?: string;
  action?: {
    label: string;
    onPress: () => void | Promise<void>;
    /** Copy shown when `onPress` rejects. Defaults to the error message. */
    errorMessage?: string;
  };
}

export interface DialogContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  notify: (options: NotifyOptions) => Promise<void>;
}

const defaultDialogValue: DialogContextValue = {
  confirm: async () => false,
  notify: async () => {},
};

const DialogContext = createContext<DialogContextValue | undefined>(undefined);

export function useDialog(): DialogContextValue {
  const context = useContext(DialogContext);
  return context || defaultDialogValue;
}

interface DialogState {
  type: 'confirm' | 'notify';
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive: boolean;
  action?: NotifyOptions['action'];
  /** Failure copy for the action; non-null keeps the dialog open. */
  actionError: string | null;
  resolve: (value: any) => void;
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [currentDialog, setCurrentDialog] = useState<DialogState | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions): Promise<boolean> => {
      return new Promise<boolean>(resolve => {
        setCurrentDialog({
          type: 'confirm',
          title: options.title,
          message: options.message,
          confirmLabel: options.confirmLabel || t('dialogs.confirm'),
          cancelLabel: options.cancelLabel || t('common.cancel'),
          destructive: Boolean(options.destructive),
          actionError: null,
          resolve,
        });
      });
    },
    [t],
  );

  const notify = useCallback(
    (options: NotifyOptions): Promise<void> => {
      return new Promise<void>(resolve => {
        setCurrentDialog({
          type: 'notify',
          title: options.title,
          message: options.message,
          confirmLabel: options.buttonLabel || t('dialogs.ok'),
          cancelLabel: '',
          destructive: false,
          action: options.action,
          actionError: null,
          resolve,
        });
      });
    },
    [t],
  );

  const handleClose = (result: boolean) => {
    if (currentDialog) {
      currentDialog.resolve(result);
      setCurrentDialog(null);
    }
  };

  const handleAction = async () => {
    const dialog = currentDialog;
    if (!dialog?.action) return;
    try {
      await dialog.action.onPress();
      handleClose(true);
    } catch (error) {
      reportError(error, {
        scope: 'dialog.action',
        actionLabel: dialog.action.label,
        title: dialog.title,
      });
      const actionError = getDialogActionErrorMessage(error, dialog.action, t);
      // Keep the dialog open and replace any previous failure copy so the user can retry.
      setCurrentDialog(current => (current ? { ...current, actionError } : current));
    }
  };

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(true);
  return (
    <DialogContext.Provider value={{ confirm, notify }}>
      {children}
      {currentDialog && (
        <Modal
          visible={true}
          transparent={true}
          animationType="fade"
          onRequestClose={() => handleClose(false)}
        >
          <SafeAreaView ref={modalA11yRef} accessibilityViewIsModal style={styles.overlay}>
            <View
              style={styles.container}
              accessible={true}
              accessibilityRole="alert"
              accessibilityLabel={currentDialog.title}
            >
              <Text style={styles.title}>{currentDialog.title}</Text>
              <Text style={styles.message}>{currentDialog.message}</Text>
              {currentDialog.actionError && (
                <Text style={styles.actionError} accessibilityLiveRegion="polite">
                  {currentDialog.actionError}
                </Text>
              )}
              <View style={styles.buttonRow}>
                {currentDialog.action && (
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={handleAction}
                    accessibilityRole="button"
                    accessibilityLabel={currentDialog.action.label}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.cancelText}>{currentDialog.action.label}</Text>
                  </TouchableOpacity>
                )}
                {currentDialog.type === 'confirm' && (
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    onPress={() => handleClose(false)}
                    accessibilityRole="button"
                    accessibilityLabel={currentDialog.cancelLabel}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.cancelText}>{currentDialog.cancelLabel}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[
                    styles.confirmBtn,
                    currentDialog.destructive ? styles.destructiveBtn : styles.primaryBtn,
                  ]}
                  onPress={() => handleClose(true)}
                  accessibilityRole="button"
                  accessibilityLabel={currentDialog.confirmLabel}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.confirmText,
                      currentDialog.destructive ? styles.destructiveText : styles.primaryText,
                    ]}
                  >
                    {currentDialog.confirmLabel}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </SafeAreaView>
        </Modal>
      )}
    </DialogContext.Provider>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...sheetChrome.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  container: {
    ...sheetChrome.dialog,
    width: '100%',
    maxWidth: 400,
    padding: 24,
  },
  title: {
    ...sheetChrome.title,
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
    marginBottom: 24,
  },
  actionError: {
    fontSize: 13,
    color: colors.danger,
    lineHeight: 18,
    marginTop: -16,
    marginBottom: 20,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: colors.border,
  },
  cancelText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  confirmBtn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
  },
  confirmText: {
    fontSize: 14,
    fontWeight: '600',
  },
  primaryBtn: {
    backgroundColor: colors.primary,
  },
  primaryText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  destructiveBtn: {
    backgroundColor: colors.danger,
  },
  destructiveText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
});
