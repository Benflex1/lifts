import { translate } from '../../src/i18n';
import { mockModule } from './rntlHarness';

/** English text for a catalog key, for assertions on what a screen shows or a dialog says. */
export const en = (
  key: Parameters<typeof translate>[1],
  params?: Record<string, string | number>,
) => translate('en', key, params);

export interface RecordedNotice {
  title: string;
  message: string;
  action?: { label: string; onPress: () => void | Promise<void> };
}

export interface DialogRecorder {
  confirms: Array<Record<string, unknown>>;
  /** Answers handed out to `confirm` in order; `defaultAnswer` applies once they run out. */
  answers: boolean[];
  defaultAnswer: boolean;
  notices: RecordedNotice[];
  reset(): void;
}

/** A configurable stand-in for DialogContext: records every dialog and answers confirmations. */
export function createDialogRecorder(): DialogRecorder & {
  useDialog: () => {
    confirm: (options: Record<string, unknown>) => Promise<boolean>;
    notify: (options: RecordedNotice) => Promise<void>;
  };
} {
  const recorder = {
    confirms: [] as Array<Record<string, unknown>>,
    answers: [] as boolean[],
    defaultAnswer: false,
    notices: [] as RecordedNotice[],
    reset() {
      recorder.confirms.length = 0;
      recorder.answers.length = 0;
      recorder.notices.length = 0;
      recorder.defaultAnswer = false;
    },
    useDialog: () => ({
      confirm: async (options: Record<string, unknown>) => {
        recorder.confirms.push(options);
        return recorder.answers.shift() ?? recorder.defaultAnswer;
      },
      notify: async (options: RecordedNotice) => {
        recorder.notices.push(options);
      },
    }),
  };
  return recorder;
}

export function installDialogMock(recorder: { useDialog: () => unknown }): void {
  mockModule('../../src/context/DialogContext', { useDialog: recorder.useDialog });
}

export function installModalAccessibilityMock(): void {
  mockModule('../../src/hooks/useModalAccessibility', { useModalAccessibility: () => null });
}

/** expo-haptics with every call a no-op; `log` receives the notification kinds that were fired. */
export function installHapticsMock(log: string[] = []): void {
  mockModule('expo-haptics', {
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
    NotificationFeedbackType: { Success: 'success' },
    impactAsync: async () => {},
    selectionAsync: async () => {},
    notificationAsync: async (kind: string) => {
      log.push(kind);
    },
  });
}
