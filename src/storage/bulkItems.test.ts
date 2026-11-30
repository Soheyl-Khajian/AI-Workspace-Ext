// src/storage/bulkItems.test.ts
// ------------------------------------------------------------
// v0.13 STORAGE: bulk item edits (the selection bar)
// ------------------------------------------------------------
// Through the real client -> JSON -> server path: each bulk edit is
// all-or-nothing and announces exactly one mutation (or none when
// nothing changed).
// ------------------------------------------------------------

import { beforeEach, describe, expect, it } from "vitest";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";

import {
  createItem,
  createProject,
  deleteItems,
  listItemsByProject,
  moveItems,
  setItemsPinned,
} from ".";
import { resetMutationEvents, subscribe } from "./mutationEvents";

let mutations = 0;
beforeEach(() => {
  indexedDB = new IDBFactory();
  resetMutationEvents();
  mutations = 0;
  subscribe(() => {
    mutations += 1;
  });
});

async function setup() {
  const a = await createProject("A");
  const b = await createProject("B");
  const items = [];
  for (const title of ["one", "two", "three"]) {
    items.push(await createItem(a.id, "note", title, title, { createdFrom: "manual" }));
  }
  mutations = 0;
  return { a, b, ids: items.map((i) => i.id) };
}

const titles = async (projectId: string) =>
  (await listItemsByProject(projectId)).map((i) => i.title).sort();

describe("deleteItems", () => {
  it("deletes them all with one mutation", async () => {
    const { a, ids } = await setup();
    expect(await deleteItems([ids[0], ids[2], ids[0]])).toBe(2);
    expect(await titles(a.id)).toEqual(["two"]);
    expect(mutations).toBe(1);
  });

  it("deletes nothing when one id is unknown", async () => {
    const { a, ids } = await setup();
    await expect(deleteItems([ids[0], "nope"])).rejects.toThrow("Item not found: nope");
    expect(await titles(a.id)).toEqual(["one", "three", "two"]);
    expect(mutations).toBe(0);
  });

  it("is a no-op for an empty list", async () => {
    await setup();
    expect(await deleteItems([])).toBe(0);
    expect(mutations).toBe(0);
  });
});

describe("moveItems", () => {
  it("moves them with one mutation", async () => {
    const { a, b, ids } = await setup();
    const moved = await moveItems([ids[0], ids[1]], b.id);
    expect(moved).toHaveLength(2);
    expect(await titles(a.id)).toEqual(["three"]);
    expect(await titles(b.id)).toEqual(["one", "two"]);
    expect(mutations).toBe(1);
  });

  it("leaves items already in the target alone (no mutation if none move)", async () => {
    const { a, ids } = await setup();
    expect(await moveItems(ids, a.id)).toEqual([]);
    expect(mutations).toBe(0);
  });

  it("refuses an unknown project and writes nothing", async () => {
    const { a, ids } = await setup();
    await expect(moveItems(ids, "nope")).rejects.toThrow("Project not found");
    expect(await titles(a.id)).toHaveLength(3);
  });
});

describe("setItemsPinned", () => {
  it("pins and unpins with one mutation each", async () => {
    const { a, ids } = await setup();
    await setItemsPinned([ids[0], ids[1]], true);
    expect((await listItemsByProject(a.id)).filter((i) => i.pinned).length).toBe(2);
    await setItemsPinned(ids, false);
    expect((await listItemsByProject(a.id)).some((i) => "pinned" in i)).toBe(false);
    expect(mutations).toBe(2);
  });

  it("is a no-op with no mutation when nothing changes", async () => {
    const { ids } = await setup();
    expect(await setItemsPinned(ids, false)).toEqual([]);
    expect(mutations).toBe(0);
  });
});
