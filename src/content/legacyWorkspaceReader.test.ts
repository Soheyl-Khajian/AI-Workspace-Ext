// src/content/legacyWorkspaceReader.test.ts
// ------------------------------------------------------------
// LEGACY WORKSPACE READER -- READ-ONLY CONTRACT
// ------------------------------------------------------------
//
// The reader must never create, upgrade or change the legacy
// database: it is the v0.8 rollback path. Each test uses its own
// IDBFactory as "the chatgpt.com origin".
// ------------------------------------------------------------

import { describe, expect, it } from "vitest";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";

import { readLegacyWorkspace } from "./legacyWorkspaceReader";
import { DB_NAME, DB_VERSION, STORE_ITEMS, STORE_PROJECTS } from "../storage/idb/schema";

function seedLegacyDb(
  factory: IDBFactory,
  projects: object[],
  items: object[],
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore(STORE_PROJECTS, { keyPath: "id" });
      db.createObjectStore(STORE_ITEMS, { keyPath: "id" });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction([STORE_PROJECTS, STORE_ITEMS], "readwrite");
      for (const p of projects) tx.objectStore(STORE_PROJECTS).put(p);
      for (const i of items) tx.objectStore(STORE_ITEMS).put(i);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}

describe("readLegacyWorkspace", () => {
  it("returns null and creates nothing when there is no legacy database", async () => {
    const factory = new IDBFactory();
    expect(await readLegacyWorkspace(factory)).toBeNull();
    expect(await factory.databases()).toEqual([]);
  });

  it("reads every project and item", async () => {
    const factory = new IDBFactory();
    await seedLegacyDb(
      factory,
      [{ id: "p1", name: "Work", createdAt: 1 }],
      [{ id: "i1", projectId: "p1" }],
    );
    expect(await readLegacyWorkspace(factory)).toEqual({
      projects: [{ id: "p1", name: "Work", createdAt: 1 }],
      items: [{ id: "i1", projectId: "p1" }],
    });
  });

  it("leaves the legacy database exactly as it was", async () => {
    const factory = new IDBFactory();
    await seedLegacyDb(factory, [{ id: "p1", name: "Work", createdAt: 1 }], []);

    await readLegacyWorkspace(factory);
    await readLegacyWorkspace(factory);

    expect(await factory.databases()).toEqual([
      { name: DB_NAME, version: DB_VERSION },
    ]);
    expect(await readLegacyWorkspace(factory)).toEqual({
      projects: [{ id: "p1", name: "Work", createdAt: 1 }],
      items: [],
    });
  });
});
