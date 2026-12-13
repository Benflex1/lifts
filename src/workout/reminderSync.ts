/**
 * Keeps the scheduled workout reminders in step with the settings, the language, what was trained
 * today and the routine that is up next. Dependencies are injected so the ordering and failure
 * rules are testable without a device; `utils/workoutReminderSyncer.ts` wires the real ones.
 */
import type { Translate } from '../i18n';
import type {
  WorkoutReminderSyncInput,
  WorkoutReminderSyncResult,
} from '../utils/workoutReminders';
import type { RoutinePrograms } from './programs';
import type { ReminderSettings } from './reminders';

export type ReminderSyncOutcome = WorkoutReminderSyncResult | 'failed';

/** What a sync needs to know beyond the settings. */
export interface ReminderSyncContext {
  trainedTodayKey: string | null;
  nextRoutineName?: string;
}

export interface ReminderSyncDeps {
  supported(): boolean;
  sync(input: WorkoutReminderSyncInput): Promise<WorkoutReminderSyncResult>;
  loadSettings(): Promise<ReminderSettings>;
  /** Reads the history and programs; `programs` is the caller's copy, newer than the stored one. */
  loadContext(now: Date, programs?: RoutinePrograms): Promise<ReminderSyncContext>;
  now(): Date;
  report(error: unknown, scope: string): void;
}

export interface ReminderSyncRequest {
  t?: Translate;
  /** Settings just chosen; read from storage when absent. */
  settings?: ReminderSettings;
  /** Today's date key when a workout was just finished, so today's reminder is dropped. */
  trainedTodayKey?: string;
  programs?: RoutinePrograms;
}

export interface ReminderSyncer {
  /** Runs after every earlier request has settled; never rejects. */
  run(request?: ReminderSyncRequest): Promise<ReminderSyncOutcome>;
}

export function createReminderSyncer(deps: ReminderSyncDeps): ReminderSyncer {
  let tail: Promise<unknown> = Promise.resolve();

  async function runNow(request: ReminderSyncRequest): Promise<ReminderSyncOutcome> {
    if (!deps.supported()) return 'unsupported';
    try {
      const settings = request.settings ?? (await deps.loadSettings());
      const now = deps.now();
      // History is only worth reading when reminders can fire.
      const context: ReminderSyncContext =
        settings.enabled && settings.days.length > 0
          ? await deps.loadContext(now, request.programs)
          : { trainedTodayKey: null };
      const trainedTodayKey = request.trainedTodayKey ?? context.trainedTodayKey;
      return await deps.sync({
        settings,
        now,
        trainedTodayKey,
        nextRoutineName: context.nextRoutineName,
        t: request.t,
      });
    } catch (error) {
      deps.report(error, 'reminders.sync');
      return 'failed';
    }
  }

  return {
    run(request = {}) {
      const result = tail.then(() => runNow(request));
      tail = result;
      return result;
    },
  };
}
