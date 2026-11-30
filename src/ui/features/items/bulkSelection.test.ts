// src/ui/features/items/bulkSelection.test.ts
/** @vitest-environment jsdom */
// ------------------------------------------------------------
// v0.13: the selection bar's workflows, through real storage
// ------------------------------------------------------------

import { beforeEach, describe, expect, it, vi } from "vitest";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";

import { createItem, createProject, listItemsByProject } from "../../../storage";
import { createItemsController } from "./itemsController";
import { clearItemSelection, getSelectedItemIds, setItemSelection } from "./itemSelectionState";
import { resetItemsState } from "./itemsState";
import { resetSessionState, setSelectedProjectId, setSelectedItemId, getSelectedItemId } from "../../core/sessionState";

beforeEach(() => {
  indexedDB = new IDBFactory();
  resetItemsState();
  resetSessionState();
  clearItemSelection();
});

async function setup(beforeBulkDelete?: () => Promise<boolean>) {
  const a = await createProject("A");
  const b = await createProject("B");
  const ids: string[] = [];
  for (const t of ["one", "two", "three"]) {
    ids.push((await createItem(a.id, "note", t, t, { createdFrom: "manual" })).id);
  }
  const notify = vi.fn();
  const controller = createItemsController({ onStateChange: () => {}, notify, beforeBulkDelete });
  setSelectedProjectId(a.id);
  await controller.load(a.id);
  return { a, b, ids, notify, controller };
}

describe("bulk delete", () => {
  it("takes a safety copy first, then deletes and clears the selection", async () => {
    const safety = vi.fn().mockResolvedValue(true);
    const { a, ids, notify, controller } = await setup(safety);
    setItemSelection([ids[0], ids[1]]);
    setSelectedItemId(ids[0]);
    await controller.deleteSelected();
    expect(safety).toHaveBeenCalledOnce();
    expect((await listItemsByProject(a.id)).map((i) => i.title)).toEqual(["three"]);
    expect(getSelectedItemIds()).toEqual([]);
    expect(getSelectedItemId()).toBeNull();
    expect(notify).toHaveBeenCalledWith("Deleted 2 items");
  });

  it("deletes nothing when the safety copy fails", async () => {
    const { a, ids, notify, controller } = await setup(() => Promise.resolve(false));
    setItemSelection([ids[0], ids[1]]);
    await controller.deleteSelected();
    expect(await listItemsByProject(a.id)).toHaveLength(3);
    expect(notify).toHaveBeenCalledWith("Couldn't make a safety copy, so nothing was deleted.");
  });

  it("needs no safety copy for a single item", async () => {
    const safety = vi.fn().mockResolvedValue(true);
    const { a, ids, controller } = await setup(safety);
    setItemSelection([ids[2]]);
    await controller.deleteSelected();
    expect(safety).not.toHaveBeenCalled();
    expect(await listItemsByProject(a.id)).toHaveLength(2);
  });
});

describe("bulk move and pin", () => {
  it("moves the selection and empties it", async () => {
    const { a, b, ids, notify, controller } = await setup();
    setItemSelection([ids[0], ids[2]]);
    await controller.moveSelected(b.id, "B");
    expect((await listItemsByProject(b.id)).map((i) => i.title).sort()).toEqual(["one", "three"]);
    expect(await listItemsByProject(a.id)).toHaveLength(1);
    expect(getSelectedItemIds()).toEqual([]);
    expect(notify).toHaveBeenCalledWith("Moved 2 items to B");
  });

  it("pins the selection and keeps it selected", async () => {
    const { a, ids, controller } = await setup();
    setItemSelection([ids[1]]);
    await controller.pinSelected(true);
    expect((await listItemsByProject(a.id)).find((i) => i.id === ids[1])?.pinned).toBe(true);
    expect(getSelectedItemIds()).toEqual([ids[1]]);
  });
});
