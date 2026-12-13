import { useCallback, useRef, useState } from 'react';
import { getSetting, setSetting } from '../database/db';
import { useI18n } from '../i18n';
import { failureText } from '../utils/invariant';
import { useDialog } from './DialogContext';

export interface PersistedSetting<T> {
  value: T;
  hydrate(raw: string | null): void;
  set(next: T): Promise<void>;
  /** Reads the stored value first, so entries a restore merged in since launch are kept. */
  update(change: (stored: T) => T): Promise<void>;
}

export function usePersistedSetting<T>(spec: {
  key: string;
  parse: (raw: string | null) => T;
  serialize: (value: T) => string;
  failureMessage: string;
}): PersistedSetting<T> {
  const { key, parse, serialize, failureMessage } = spec;
  const { notify } = useDialog();
  const { t } = useI18n();
  const [value, setValue] = useState<T>(() => parse(null));
  // Mirrors the latest value so the callbacks stay stable and never roll back to a stale one.
  const latest = useRef(value);
  // Each write (and the read an update does first) runs after the one before it has settled, so two
  // quick calls cannot both start from the same stored value. The tail never rejects.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const enqueue = useCallback(<R>(task: () => Promise<R>): Promise<R> => {
    const run = queue.current.then(task);
    queue.current = run.catch(() => {});
    return run;
  }, []);

  const apply = useCallback((next: T) => {
    latest.current = next;
    setValue(next);
  }, []);

  const hydrate = useCallback((raw: string | null) => apply(parse(raw)), [apply, parse]);

  // Only ever called from a queued task, so `previous` is the value current when this write starts.
  const write = useCallback(
    async (next: T) => {
      const previous = latest.current;
      apply(next);
      try {
        await setSetting(key, serialize(next));
      } catch (err: unknown) {
        apply(previous);
        throw err;
      }
    },
    [apply, key, serialize],
  );

  // Runs after the failed task has left the queue, so an open error dialog does not hold up later writes.
  const report = useCallback(
    async (err: unknown): Promise<never> => {
      await notify({
        title: t('settings.errorTitle'),
        message: failureText(err, failureMessage),
      });
      throw err;
    },
    [failureMessage, notify, t],
  );

  const set = useCallback(
    (next: T) => enqueue(() => write(next)).catch(report),
    [enqueue, write, report],
  );

  const update = useCallback(
    (change: (stored: T) => T) =>
      enqueue(async () => {
        let stored = latest.current;
        try {
          stored = parse(await getSetting(key));
        } catch {
          // Unreadable or missing stored value falls back to the in-memory copy.
        }
        await write(change(stored));
      }).catch(report),
    [enqueue, key, parse, write, report],
  );

  return { value, hydrate, set, update };
}
