/**
 * ARCH-11: small contract helpers for storage boundaries.
 */

/** Narrows a possibly-missing query result, failing loudly with context. */
export function requireDefined<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) {
    throw new Error(`Expected ${what} to be defined`);
  }
  return value;
}

/** Normalizes a caught unknown into a message for logs and dialog text. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

/** Normalizes a caught unknown into an Error (used by state that stores errors). */
export function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(errorMessage(error));
}

/**
 * An error whose message is already a sentence for the person, built with the translator where it
 * was raised (a validation failure, a file that is too large). Screens show it as it is.
 */
export class UserMessageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/**
 * The text to show for a caught error: a `UserMessageError` reads as itself; any other failure
 * (a storage or file error) as the translated `headline` with the raw message beneath it as detail.
 */
export function failureText(error: unknown, headline: string): string {
  if (error instanceof UserMessageError) return error.message;
  return error instanceof Error && error.message ? `${headline}\n${error.message}` : headline;
}
