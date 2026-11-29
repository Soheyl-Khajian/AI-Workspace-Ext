// src/background/legacyMigration.test.ts
// ------------------------------------------------------------
// LEGACY MIGRATION -- DECISION SEQUENCE + NORMALIZATION
// ------------------------------------------------------------
//
// Every side effect is a fake, so each test states exactly which
// doors were (and were not) walked through. The rule that matters
// most: no safety snapshot -> no merge and no flag.
// ------------------------------------------------------------

import { describe, expect, it, vi } from "vitest";
import type { BackupDocument } from "../models/backup";
import {
  migrateLegacyWorkspace,
  normalizeLegacySnapshot,
  type LegacyMigrationDependencies,
  type LegacyMigrationFlag,
} from "./legacyMigration";

const legacy = {
  projects: [{ id: "p1", name: "Work", createdAt: 1 }],
  items: [
    {
      id: "i1",
      projectId: "p1",
      type: "note",
      title: "T",
      content: "C",
      createdAt: 2,
      meta: { createdFrom: "manual" },
    },
  ],
};

function fakeDeps(overrides: Partial<LegacyMigrationDependencies> = {}) {
  let flag: LegacyMigrationFlag | undefined;
  const defaults = {
    readFlag: vi.fn(async () => flag),
    writeFlag: vi.fn(async (next: LegacyMigrationFlag) => {
      flag = next;
    }),
    saveSafetySnapshot: vi.fn(async (_backup: BackupDocument) => {}),
    buildBackup: vi.fn(
      (snapshot): BackupDocument => ({
        schemaVersion: 1,
        exportedAt: "now",
        ...snapshot,
      }),
    ),
    merge: vi.fn(async () => ({ projectsAdded: 1, itemsAdded: 1 })),
    now: () => 1000,
  };
  // Overrides are vi.fn() too; keep the mock-typed shape for asserts.
  return { ...defaults, ...overrides } as typeof defaults;
}

describe("migrateLegacyWorkspace", () => {
  it("snapshots, then merges, then sets the flag", async () => {
    const deps = fakeDeps();
    const result = await migrateLegacyWorkspace(legacy, deps);

    expect(result).toEqual({ status: "migrated", projectsAdded: 1, itemsAdded: 1 });
    expect(deps.saveSafetySnapshot).toHaveBeenCalledOnce();
    expect(deps.merge).toHaveBeenCalledWith(legacy);
    expect(deps.writeFlag).toHaveBeenCalledWith({
      completedAt: 1000,
      projectsAdded: 1,
      itemsAdded: 1,
    });

    const order = [
      deps.saveSafetySnapshot.mock.invocationCallOrder[0],
      deps.merge.mock.invocationCallOrder[0],
      deps.writeFlag.mock.invocationCallOrder[0],
    ];
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("snapshots the legacy data itself", async () => {
    const deps = fakeDeps();
    await migrateLegacyWorkspace(legacy, deps);
    expect(deps.saveSafetySnapshot.mock.calls[0][0]).toMatchObject(legacy);
  });

  it("does nothing once the flag is set", async () => {
    const deps = fakeDeps();
    await migrateLegacyWorkspace(legacy, deps);
    deps.merge.mockClear();
    deps.saveSafetySnapshot.mockClear();

    expect(await migrateLegacyWorkspace(legacy, deps)).toEqual({
      status: "already-done",
    });
    expect(deps.merge).not.toHaveBeenCalled();
    expect(deps.saveSafetySnapshot).not.toHaveBeenCalled();
  });

  it("aborts without merging or flagging when the safety snapshot fails", async () => {
    const deps = fakeDeps({
      saveSafetySnapshot: vi.fn(async () => {
        throw new Error("quota");
      }),
    });
    const result = await migrateLegacyWorkspace(legacy, deps);

    expect(result).toEqual({
      status: "failed",
      error: "Safety snapshot failed: quota",
    });
    expect(deps.merge).not.toHaveBeenCalled();
    expect(deps.writeFlag).not.toHaveBeenCalled();
  });

  it("does not set the flag when the merge fails (retried next load)", async () => {
    const deps = fakeDeps({
      merge: vi.fn(async () => {
        throw new Error("tx aborted");
      }),
    });
    expect(await migrateLegacyWorkspace(legacy, deps)).toEqual({
      status: "failed",
      error: "tx aborted",
    });
    expect(deps.writeFlag).not.toHaveBeenCalled();
  });

  it("flags an empty legacy workspace without snapshotting or merging", async () => {
    const deps = fakeDeps();
    expect(
      await migrateLegacyWorkspace({ projects: [], items: [] }, deps),
    ).toEqual({ status: "nothing-to-migrate" });
    expect(deps.saveSafetySnapshot).not.toHaveBeenCalled();
    expect(deps.merge).not.toHaveBeenCalled();
    expect(deps.writeFlag).toHaveBeenCalledOnce();
  });
});

describe("normalizeLegacySnapshot", () => {
  it("passes valid records through unchanged", () => {
    expect(normalizeLegacySnapshot(legacy)).toEqual(legacy);
  });

  it("fills in type, meta, title, content and createdAt on pre-v0.6 items", () => {
    const result = normalizeLegacySnapshot({
      projects: [],
      items: [{ id: "old", projectId: "p" }],
    });
    expect(result.items).toEqual([
      {
        id: "old",
        projectId: "p",
        type: "note",
        meta: { createdFrom: "manual" },
        title: "",
        content: "",
        createdAt: 0,
      },
    ]);
  });

  it("drops records that cannot be identified, keeps the rest", () => {
    const result = normalizeLegacySnapshot({
      projects: [null, { name: "no id" }, { id: "p", name: "ok", createdAt: 1 }],
      items: ["junk", { id: "no project" }, legacy.items[0]],
    });
    expect(result.projects.map((p) => p.id)).toEqual(["p"]);
    expect(result.items.map((i) => i.id)).toEqual(["i1"]);
  });

  it("treats garbage input as empty", () => {
    expect(normalizeLegacySnapshot(undefined)).toEqual({ projects: [], items: [] });
    expect(normalizeLegacySnapshot({ projects: "x" })).toEqual({
      projects: [],
      items: [],
    });
  });
});
