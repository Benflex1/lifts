import { useCallback, useRef, useState } from 'react';
import { getSetting, setSetting } from '../database/db';
import { errorMessage } from '../utils/invariant';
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
  const [value, setValue] = useState<T>(() => parse(null));
  // Mirrors the latest value so the callbacks stay stable and never roll back to a stale one.
  const latest = useRef(value);

  const apply = useCallback((next: T) => {
    latest.current = next;
    setValue(next);
  }, []);

  const hydrate = useCallback((raw: string | null) => apply(parse(raw)), [apply, parse]);

  const persist = useCallback(
    async (next: T) => {
      const previous = latest.current;
      apply(next);
      try {
        await setSetting(key, serialize(next));
      } catch (err: unknown) {
        apply(previous);
        await notify({
          title: 'Settings Error',
          message: errorMessage(err) || failureMessage,
        });
        throw err;
      }
    },
    [apply, key, serialize, failureMessage, notify],
  );

  const update = useCallback(
    async (change: (stored: T) => T) => {
      let stored = latest.current;
      try {
        stored = parse(await getSetting(key));
      } catch {
        // Unreadable or missing stored value falls back to the in-memory copy.
      }
      await persist(change(stored));
    },
    [key, parse, persist],
  );

  return { value, hydrate, set: persist, update };
}
