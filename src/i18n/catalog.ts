/**
 * PROD-04: message catalog. `en` is the source of truth for keys; every other
 * locale must implement the same keys (the type below enforces completeness).
 *
 * Messages live in one file per area under `./messages`, each exporting an `en`
 * and a `de` object. A key must appear in exactly one file; the coverage test
 * reads the unmerged objects and fails on duplicates, because the spread below
 * would silently let the later file win.
 */
import * as common from './messages/common';
import * as data from './messages/data';
import * as dialogs from './messages/dialogs';
import * as exercises from './messages/exercises';
import * as history from './messages/history';
import * as logger from './messages/logger';
import * as nav from './messages/nav';
import * as onboarding from './messages/onboarding';
import * as progress from './messages/progress';
import * as reminders from './messages/reminders';
import * as routines from './messages/routines';
import * as settings from './messages/settings';
import * as workout from './messages/workout';

export type Locale = 'en' | 'de';

/** The message files in merge order; exported for the coverage test. */
export const messageFiles = {
  common,
  nav,
  workout,
  logger,
  history,
  exercises,
  progress,
  settings,
  routines,
  data,
  dialogs,
  onboarding,
  reminders,
};

const en = {
  ...common.en,
  ...nav.en,
  ...workout.en,
  ...logger.en,
  ...history.en,
  ...exercises.en,
  ...progress.en,
  ...settings.en,
  ...routines.en,
  ...data.en,
  ...dialogs.en,
  ...onboarding.en,
  ...reminders.en,
} as const;

export type MessageKey = keyof typeof en;

/** Bases that have both a `.one` and an `.other` message, for `translatePlural`. */
export type PluralKey = {
  [K in MessageKey]: K extends `${infer Base}.one`
    ? `${Base}.other` extends MessageKey
      ? Base
      : never
    : never;
}[MessageKey];

const de: Record<MessageKey, string> = {
  ...common.de,
  ...nav.de,
  ...workout.de,
  ...logger.de,
  ...history.de,
  ...exercises.de,
  ...progress.de,
  ...settings.de,
  ...routines.de,
  ...data.de,
  ...dialogs.de,
  ...onboarding.de,
  ...reminders.de,
};

export const catalogs: Record<Locale, Record<MessageKey, string>> = { en, de };

export const DEFAULT_LOCALE: Locale = 'en';

export const SUPPORTED_LOCALES: Locale[] = ['en', 'de'];
