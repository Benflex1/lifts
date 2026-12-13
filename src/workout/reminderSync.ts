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
  /** The person just changed the reminder settings, so the system may ask for notification permission. */
  mayPrompt?: boolean;
  /** Today's date key when a workout was just finished, so today's reminder is dropped. */
  trainedTodayKey?: string;
  programs?: RoutinePrograms;
}

export interface ReminderSyncer {
  /**
   * Resolves with the outcome of the sync that served this request; never rejects. Syncs never
   * overlap, and while one runs at most one more waits, carrying the latest request: requests that
   * arrive meanwhile share that one sync.
   */
  run(request?: ReminderSyncRequest): Promise<ReminderSyncOutcome>;
  /** The outcome of the latest sync that ran on a supporting platform, or null before any. */
  lastOutcome(): ReminderSyncOutcome | null;
  subscribe(listener: (outcome: ReminderSyncOutcome) => void): () => void;
}

export function createReminderSyncer(deps: ReminderSyncDeps): ReminderSyncer {
  let running = false;
  let waiting: {
    request: ReminderSyncRequest;
    resolvers: Array<(outcome: ReminderSyncOutcome) => void>;
  } | null = null;
  let last: ReminderSyncOutcome | null = null;
  const listeners = new Set<(outcome: ReminderSyncOutcome) => void>();

  // Read through a function: TypeScript cannot see that `waiting` changes while a sync is awaited.
  const waitingJob = () => waiting;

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
        mayPrompt: request.mayPrompt,
      });
    } catch (error) {
      deps.report(error, 'reminders.sync');
      return 'failed';
    }
  }

  // A listener that throws is reported; the other listeners and the queue carry on.
  function notifyListeners(outcome: ReminderSyncOutcome): void {
    listeners.forEach(listener => {
      try {
        listener(outcome);
      } catch (error) {
        deps.report(error, 'reminders.listener');
      }
    });
  }

  async function pump(): Promise<void> {
    running = true;
    try {
      while (waiting) {
        const job = waiting;
        waiting = null;
        const outcome = await runNow(job.request);
        const queued = waitingJob();
        if (outcome === 'denied' && job.request.mayPrompt && queued) {
          // The refusal answers the change that waited behind it too: that one may not ask again and
          // runs as switched off, as the person's answer switches the setting off.
          const request: ReminderSyncRequest = { ...queued.request, mayPrompt: false };
          if (request.settings) request.settings = { ...request.settings, enabled: false };
          queued.request = request;
        }
        if (outcome !== 'unsupported') {
          last = outcome;
          notifyListeners(outcome);
        }
        job.resolvers.forEach(resolve => resolve(outcome));
      }
    } finally {
      running = false;
    }
  }

  return {
    run(request = {}) {
      return new Promise(resolve => {
        if (waiting) {
          // The newest request wins, except that it cannot take away a waiting settings change: that
          // one carries the person's choice and the right to ask for permission.
          waiting.request = waiting.request.mayPrompt
            ? {
                ...request,
                settings: request.settings ?? waiting.request.settings,
                mayPrompt: true,
              }
            : request;
          waiting.resolvers.push(resolve);
          return;
        }
        waiting = { request, resolvers: [resolve] };
        if (!running) void pump();
      });
    },
    lastOutcome: () => last,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
