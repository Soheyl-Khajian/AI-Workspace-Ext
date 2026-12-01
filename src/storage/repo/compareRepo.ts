// src/storage/repo/compareRepo.ts
// ------------------------------------------------------------
// COMPARE SESSIONS REPO (v0.14) — thin IndexedDB adapter
// ------------------------------------------------------------
// No business logic: put one record, read them back. Validation is
// the facade's job.
// ------------------------------------------------------------

import { openDb } from "../idb/openDb";
import { requestToPromise, txToPromise } from "../idb/promisify";
import { IDX_COMPARE_BY_PROJECT, STORE_COMPARE } from "../idb/schema";
import type { StoredCompareSession } from "../../models/compare";

/** Insert or replace a session (keyed by id). */
export async function putCompareSession(session: StoredCompareSession): Promise<void> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE_COMPARE, "readwrite");
    tx.objectStore(STORE_COMPARE).put(session);
    await txToPromise(tx);
  } finally {
    db.close();
  }
}

/** Sessions of one project (or all, without a project), newest first. */
export async function getCompareSessions(projectId?: string): Promise<StoredCompareSession[]> {
  const db = await openDb();
  try {
    const tx = db.transaction(STORE_COMPARE, "readonly");
    const store = tx.objectStore(STORE_COMPARE);
    const req =
      projectId === undefined ? store.getAll() : store.index(IDX_COMPARE_BY_PROJECT).getAll(projectId);
    const sessions = (await requestToPromise(req)) as StoredCompareSession[];
    await txToPromise(tx);
    return sessions.sort((a, b) => b.createdAt - a.createdAt);
  } finally {
    db.close();
  }
}
