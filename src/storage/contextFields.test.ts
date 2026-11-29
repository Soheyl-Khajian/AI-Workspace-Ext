// src/storage/contextFields.test.ts
// ------------------------------------------------------------
// v0.11 STORAGE: project instructions and pinned items
// ------------------------------------------------------------
// Through the real client -> JSON -> server path. Pinned: what is
// stored, and that unchanged values are no-ops that record no
// mutation (the pack view saves on blur; that mustn't churn
// auto-backups).
// ------------------------------------------------------------

import { beforeEach, describe, expect, it } from "vitest";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";

import {
  createItem,
  createProject,
  exportAllData,
  listProjects,
  replaceAllData,
  setItemPinned,
  setProjectInstructions,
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

describe("setProjectInstructions", () => {
  it("stores instructions with trailing whitespace trimmed", async () => {
    const p = await createProject("Site");
    mutations = 0;
    const updated = await setProjectInstructions(p.id, "Be brief.\n  Use British English.  \n\n");
    expect(updated.instructions).toBe("Be brief.\n  Use British English.");
    expect((await listProjects())[0].instructions).toBe("Be brief.\n  Use British English.");
    expect(mutations).toBe(1);
  });

  it("removes the field when cleared", async () => {
    const p = await createProject("Site");
    await setProjectInstructions(p.id, "Something");
    const cleared = await setProjectInstructions(p.id, "   ");
    expect("instructions" in cleared).toBe(false);
  });

  it("is a no-op with no mutation when nothing changed", async () => {
    const p = await createProject("Site");
    await setProjectInstructions(p.id, "Same");
    mutations = 0;
    await setProjectInstructions(p.id, "Same  ");
    await setProjectInstructions((await createProject("Empty")).id, "");
    expect(mutations).toBe(1); // only the createProject
  });

  it("rejects unknown projects", async () => {
    await expect(setProjectInstructions("nope", "x")).rejects.toThrow("Project not found: nope");
  });
});

describe("setItemPinned", () => {
  it("pins and unpins, recording a mutation only on change", async () => {
    const p = await createProject("Site");
    const item = await createItem(p.id, "note", "Brand", "Blue", { createdFrom: "manual" });
    mutations = 0;

    expect((await setItemPinned(item.id, true)).pinned).toBe(true);
    await setItemPinned(item.id, true);
    expect(mutations).toBe(1);

    const unpinned = await setItemPinned(item.id, false);
    expect("pinned" in unpinned).toBe(false);
    expect(mutations).toBe(2);
  });

  it("rejects unknown items", async () => {
    await expect(setItemPinned("nope", true)).rejects.toThrow("Item not found: nope");
  });
});

describe("backups", () => {
  it("carry instructions and pins through export and restore", async () => {
    const p = await createProject("Site");
    await setProjectInstructions(p.id, "Rules");
    const item = await createItem(p.id, "note", "T", "C", { createdFrom: "manual" });
    await setItemPinned(item.id, true);

    const snapshot = await exportAllData();
    await replaceAllData([], []);
    await replaceAllData(snapshot.projects, snapshot.items);

    const after = await exportAllData();
    expect(after.projects[0].instructions).toBe("Rules");
    expect(after.items[0].pinned).toBe(true);
  });
});
