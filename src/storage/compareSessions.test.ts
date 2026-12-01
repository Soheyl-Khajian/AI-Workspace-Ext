// Compare sessions through the storage CLIENT (the real RPC path,
// see storageTransport.setup.ts), v0.14.
import { beforeEach, describe, expect, it } from "vitest";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import type { StoredCompareSession } from "../models/compare";
import { exportAllData, listCompareSessions, saveCompareSession } from ".";

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

const session = (id: string, projectId: string | null, createdAt: number): StoredCompareSession => ({
  id,
  projectId,
  createdAt,
  updatedAt: createdAt,
  rounds: [
    {
      prompt: "Plan a trip",
      sites: ["chatgpt", "claude"],
      answers: { chatgpt: { status: "done", markdown: "A", chatUrl: "https://chatgpt.com/c/1" } },
      pick: "chatgpt",
    },
  ],
});

describe("Compare sessions", () => {
  it("saves, replaces and lists them by project, newest first", async () => {
    await saveCompareSession(session("s1", "p1", 1));
    await saveCompareSession(session("s2", "p1", 2));
    await saveCompareSession(session("s3", null, 3));
    await saveCompareSession({ ...session("s1", "p1", 1), rounds: [] }); // replace
    const p1 = await listCompareSessions("p1");
    expect(p1.map((s) => s.id)).toEqual(["s2", "s1"]);
    expect(p1[1].rounds).toEqual([]);
    expect((await listCompareSessions()).map((s) => s.id)).toEqual(["s3", "s2", "s1"]);
  });

  it("refuses a malformed session", async () => {
    await expect(saveCompareSession({ ...session("", null, 1) })).rejects.toThrow("needs an id");
    const badPick = session("s1", null, 1);
    badPick.rounds[0].pick = "gemini";
    await expect(saveCompareSession(badPick)).rejects.toThrow("pick must be one of its sites");
  });

  it("leaves projects and items (and so backups) alone", async () => {
    await saveCompareSession(session("s1", null, 1));
    expect(await exportAllData()).toEqual({ projects: [], items: [] });
  });
});
