import { useCallback, useRef, useState } from 'react';
import { getSetting, setSetting } from '../database/db';
import { useI18n } from '../i18n';
import { failureText } from '../utils/invariant';
import { useDialog } from './DialogContext';

export interface PersistedSetting<T> {
  value: T;
  /**
   * Applies the value read at launch, unless the person has written this setting since launch: a
   * slow load must not put an older value back over theirs. `force` applies it anyway: used when
   * the settings are read again after a restore, which never overwrites a stored value.
   */
  hydrate(raw: string | null, options?: { force?: boolean }): void;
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

  // Set once a write has started; a launch hydrate arriving later is skipped (kept in `skipped`, in
  // case that write fails and the stored value is the right one after all).
  const written = useRef(false);
  const skipped = useRef<{ raw: string | null } | null>(null);

  const hydrate = useCallback(
    (raw: string | null, options?: { force?: boolean }) => {
      if (options?.force) {
        skipped.current = null;
        apply(parse(raw));
        return;
      }
      if (written.current) {
        skipped.current = { raw };
        return;
      }
      apply(parse(raw));
    },
    [apply, parse],
  );

  // Only ever called from a queued task, so `previous` is the value current when this write starts.
  const write = useCallback(
    async (next: T) => {
      const previous = latest.current;
      const wasWritten = written.current;
      written.current = true;
      apply(next);
      try {
        await setSetting(key, serialize(next));
      } catch (err: unknown) {
        written.current = wasWritten;
        const stored = !wasWritten ? skipped.current : null;
        if (stored) {
          skipped.current = null;
          apply(parse(stored.raw));
        } else {
          apply(previous);
        }
        throw err;
      }
    },
    [apply, key, parse, serialize],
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
