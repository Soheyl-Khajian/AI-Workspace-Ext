// src/storage/commitLog.ts
// ------------------------------------------------------------
// COMMIT LOG (SERVICE-WORKER SIDE)
// ------------------------------------------------------------
//
// Responsibility:
// - the facade's "a mutation just committed" signal, on the side
//   that owns the database
// - a bare counter: storageServer reads it before and after each
//   operation to learn whether that operation mutated, and reports
//   that fact back to the calling tab in its response
//
// Why a counter and not a listener bus:
// - storageServer runs operations one at a time (runExclusive), so
//   "did the count move during this call" is exact
// - the UI-facing bus (mutationEvents.ts) lives in the CONTENT
//   script and is announced by the storage client when a response
//   says `mutated: true`. Keeping the two separate means a test that
//   runs client and server in one process never double-announces.
// ------------------------------------------------------------

let commitCount = 0;

/** Called by the facade as the LAST act of every successful mutation. */
export function recordCommit(): void {
  commitCount += 1;
}

/** Monotonic count of committed mutations in this context. */
export function getCommitCount(): number {
  return commitCount;
}
