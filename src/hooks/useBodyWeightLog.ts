import { useCallback, useEffect, useRef, useState } from 'react';
import { getSetting, setSetting } from '../database/db';
import { useDialog } from '../context/DialogContext';
import { useI18n } from '../i18n';
import { failureText } from '../utils/invariant';
import {
  BODY_WEIGHT_LOG_KEY,
  BodyWeightEntry,
  parseBodyWeightLog,
  removeBodyWeight,
  serializeBodyWeightLog,
  upsertBodyWeight,
} from '../workout/body-weight';

/** The body weight log, loaded while `enabled`. Changes read the stored log first, so restores in between are kept. */
export function useBodyWeightLog(enabled: boolean) {
  const [entries, setEntries] = useState<BodyWeightEntry[]>([]);
  // Bumped by every load and save, so a slow load never replaces a newer result.
  const version = useRef(0);
  const { notify } = useDialog();
  const { t } = useI18n();

  const reload = useCallback(async () => {
    const current = ++version.current;
    if (!enabled) {
      setEntries([]);
      return;
    }
    try {
      const loaded = parseBodyWeightLog(await getSetting(BODY_WEIGHT_LOG_KEY));
      if (current === version.current) setEntries(loaded);
    } catch (error) {
      console.error('Unable to load the body weight log', error);
    }
  }, [enabled]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const update = useCallback(
    async (change: (entries: BodyWeightEntry[]) => BodyWeightEntry[]) => {
      try {
        const next = change(parseBodyWeightLog(await getSetting(BODY_WEIGHT_LOG_KEY)));
        await setSetting(BODY_WEIGHT_LOG_KEY, serializeBodyWeightLog(next));
        version.current += 1;
        setEntries(next);
      } catch (err: unknown) {
        await notify({
          title: t('progress.bodyWeight.title'),
          message: failureText(err, t('progress.bodyWeight.saveFailed')),
        });
        throw err;
      }
    },
    [notify, t],
  );

  const logWeight = useCallback(
    (date: string, weightKg: number) =>
      update(current => upsertBodyWeight(current, date, weightKg)),
    [update],
  );
  const deleteWeight = useCallback(
    (date: string) => update(current => removeBodyWeight(current, date)),
    [update],
  );

  return { entries, reload, logWeight, deleteWeight };
}
