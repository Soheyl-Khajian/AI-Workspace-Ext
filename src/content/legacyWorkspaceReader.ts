// src/content/legacyWorkspaceReader.ts
// ------------------------------------------------------------
// LEGACY WORKSPACE READER (CONTENT SCRIPT, chatgpt.com ONLY)
// ------------------------------------------------------------
//
// Responsibility:
// - read the pre-v0.9 workspace from the page-origin IndexedDB
//   (`aiw_db` on chatgpt.com) and return it as raw records
//
// IMPORTANT -- strictly READ-ONLY:
// - opens the database WITHOUT a version, so it never triggers an
//   upgrade of an existing database
// - if the database does not exist, opening it would create an empty
//   one: the upgrade transaction is aborted instead, so nothing is
//   left behind, and the reader returns null
// - only reads; never writes, clears or deletes. The legacy database
//   is the v0.8 rollback path and must stay exactly as it was.
// - records are returned unvalidated; normalization happens in the
//   service worker (legacyMigration.normalizeLegacySnapshot)
// ------------------------------------------------------------

import { DB_NAME, STORE_ITEMS, STORE_PROJECTS } from "../storage/idb/schema";

export type RawLegacySnapshot = { projects: unknown[]; items: unknown[] };

function readAll(store: IDBObjectStore): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result as unknown[]);
    request.onerror = () => reject(request.error);
  });
}

export function readLegacyWorkspace(
  factory: IDBFactory = indexedDB,
): Promise<RawLegacySnapshot | null> {
  return new Promise((resolve, reject) => {
    let didNotExist = false;
    const request = factory.open(DB_NAME);

    request.onupgradeneeded = () => {
      // Only fires here when the database did not exist (no version
      // was requested). Abort so no empty database is created.
      didNotExist = true;
      request.transaction?.abort();
    };

    request.onerror = () => {
      if (didNotExist) {
        resolve(null);
      } else {
        reject(request.error ?? new Error("Couldn't open the old workspace"));
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      const storeNames = [STORE_PROJECTS, STORE_ITEMS].filter((name) =>
        db.objectStoreNames.contains(name),
      );

      if (storeNames.length === 0) {
        db.close();
        resolve(null);
        return;
      }

      const tx = db.transaction(storeNames, "readonly");
      Promise.all([
        storeNames.includes(STORE_PROJECTS)
          ? readAll(tx.objectStore(STORE_PROJECTS))
          : Promise.resolve([]),
        storeNames.includes(STORE_ITEMS)
          ? readAll(tx.objectStore(STORE_ITEMS))
          : Promise.resolve([]),
      ])
        .then(([projects, items]) => resolve({ projects, items }))
        .catch(reject)
        .finally(() => db.close());
    };
  });
}
