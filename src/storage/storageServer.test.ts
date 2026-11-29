// src/storage/storageServer.test.ts
// ------------------------------------------------------------
// STORAGE SERVER + CLIENT ROUND-TRIP TESTS
// ------------------------------------------------------------
//
// The facade's own rules are pinned in index.test.ts (which now runs
// through the client and this server, over the JSON round-trip
// transport from src/test/storageTransport.setup.ts). This file pins
// what the RPC layer itself adds:
// - only whitelisted operations are reachable
// - facade errors arrive at the caller word for word
// - `mutated` is exact (reads, getOrCreate and same-target moves are
//   not mutations)
// - calls run one at a time
// - mergeWorkspace (migration door, not exposed to content scripts)
// ------------------------------------------------------------

import { beforeEach, describe, expect, it } from "vitest";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";

import { handleStorageCall, runExclusive } from "./storageServer";
import { createProject, listProjects } from ".";
import { exportAllData, mergeWorkspace } from "./facade";

beforeEach(() => {
  indexedDB = new IDBFactory();
});

describe("handleStorageCall", () => {
  it("rejects operations outside the whitelist", async () => {
    expect(await handleStorageCall("openDb", [])).toEqual({
      ok: false,
      error: "Unknown storage operation: openDb",
    });
    expect(await handleStorageCall("toString", [])).toMatchObject({ ok: false });
    expect(await handleStorageCall("mergeWorkspace", [{}])).toMatchObject({
      ok: false,
    });
  });

  it("rejects non-array args", async () => {
    expect(await handleStorageCall("listProjects", "nope")).toMatchObject({
      ok: false,
    });
  });

  it("returns facade errors as messages, and the client rethrows them verbatim", async () => {
    expect(await handleStorageCall("createProject", ["   "])).toEqual({
      ok: false,
      error: "Project name cannot be empty",
    });
    await expect(createProject("   ")).rejects.toThrow(
      "Project name cannot be empty",
    );
  });

  it("reports mutated exactly", async () => {
    const created = await handleStorageCall("createProject", ["A"]);
    expect(created).toMatchObject({ ok: true, mutated: true });

    expect(await handleStorageCall("listProjects", [])).toMatchObject({
      ok: true,
      mutated: false,
    });
    expect(
      await handleStorageCall("getOrCreateProjectByName", ["Inbox"]),
    ).toMatchObject({ ok: true, mutated: false });

    const project = (created as { value: { id: string } }).value;
    const item = (await handleStorageCall("createItem", [
      project.id,
      "note",
      "t",
      "c",
      { createdFrom: "manual" },
    ])) as { value: { id: string } };
    expect(
      await handleStorageCall("moveItemToProject", [item.value.id, project.id]),
    ).toMatchObject({ ok: true, mutated: false });
  });

  it("runs calls one at a time, in order", async () => {
    const order: string[] = [];
    const slow = runExclusive(async () => {
      await new Promise((r) => setTimeout(r, 20));
      order.push("slow");
    });
    const fast = runExclusive(async () => {
      order.push("fast");
    });
    await Promise.all([slow, fast]);
    expect(order).toEqual(["slow", "fast"]);
  });

  it("keeps running after a task fails", async () => {
    await expect(
      runExclusive(async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    await expect(runExclusive(async () => "ok")).resolves.toBe("ok");
  });

  it("serves the client end to end", async () => {
    await createProject("Through the wire");
    expect((await listProjects()).map((p) => p.name)).toEqual([
      "Through the wire",
    ]);
  });
});

describe("facade.mergeWorkspace", () => {
  it("adds incoming records without touching existing ones", async () => {
    const kept = await createProject("Kept");
    const result = await mergeWorkspace({
      projects: [{ id: "legacy-p", name: "Legacy", createdAt: 1 }],
      items: [
        {
          id: "legacy-i",
          projectId: "legacy-p",
          type: "note",
          title: "Old",
          content: "",
          createdAt: 1,
          meta: { createdFrom: "manual" },
        },
      ],
    });
    expect(result).toEqual({ projectsAdded: 1, itemsAdded: 1 });

    const after = await exportAllData();
    expect(after.projects.map((p) => p.id).sort()).toEqual(
      [kept.id, "legacy-p"].sort(),
    );
    expect(after.items.map((i) => i.id)).toEqual(["legacy-i"]);
  });

  it("is a no-op when everything is already there", async () => {
    const snapshot = {
      projects: [{ id: "p", name: "P", createdAt: 1 }],
      items: [],
    };
    await mergeWorkspace(snapshot);
    expect(await mergeWorkspace(snapshot)).toEqual({
      projectsAdded: 0,
      itemsAdded: 0,
    });
  });
});
