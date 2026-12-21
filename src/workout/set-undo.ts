import type { RemovedSet } from './sets';

export interface PendingSetUndo {
  removed: RemovedSet;
  /** The number the set had when it was deleted, shown in the toast. */
  setNumber: number;
  /** Changes on every delete so the toast restarts even when the message repeats. */
  key: number;
}

/** The undo offered after a delete: a new delete replaces the pending one, a no-op keeps it. */
export function pendingSetUndoAfterDelete(
  pending: PendingSetUndo | null,
  removed: RemovedSet | null,
): PendingSetUndo | null {
  if (!removed) return pending;
  return { removed, setNumber: removed.set.setNumber, key: (pending?.key ?? 0) + 1 };
}
