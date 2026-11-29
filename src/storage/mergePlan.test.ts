// src/storage/mergePlan.test.ts
// Contract tests for planWorkspaceMerge (pure): existing records win,
// Inbox folding, verbatim pass-through, idempotence.

import { describe, expect, it } from "vitest";
import type { Item } from "../models/item";
import type { Project } from "../models/project";
import { planWorkspaceMerge } from "./mergePlan";

const project = (id: string, name: string, createdAt = 1): Project => ({
  id,
  name,
  createdAt,
});
const item = (id: string, projectId: string): Item => ({
  id,
  projectId,
  type: "note",
  title: id,
  content: "",
  createdAt: 1,
  meta: { createdFrom: "manual" },
});

describe("planWorkspaceMerge", () => {
  it("adds everything into an empty dataset", () => {
    const incoming = {
      projects: [project("p1", "Work")],
      items: [item("i1", "p1")],
    };
    const plan = planWorkspaceMerge({ projects: [], items: [] }, incoming);
    expect(plan.projects).toEqual(incoming.projects);
    expect(plan.items).toEqual(incoming.items);
  });

  it("skips records whose id already exists (existing wins)", () => {
    const existing = {
      projects: [project("p1", "Renamed since")],
      items: [item("i1", "p1")],
    };
    const incoming = {
      projects: [project("p1", "Old name"), project("p2", "New")],
      items: [item("i1", "p1"), item("i2", "p2")],
    };
    const plan = planWorkspaceMerge(existing, incoming);
    expect(plan.projects.map((p) => p.id)).toEqual(["p2"]);
    expect(plan.items.map((i) => i.id)).toEqual(["i2"]);
  });

  it("folds an incoming Inbox into the existing one", () => {
    const existing = { projects: [project("inbox-new", "Inbox")], items: [] };
    const incoming = {
      projects: [project("inbox-old", "Inbox"), project("p2", "Work")],
      items: [item("i1", "inbox-old"), item("i2", "p2")],
    };
    const plan = planWorkspaceMerge(existing, incoming);
    expect(plan.projects.map((p) => p.id)).toEqual(["p2"]);
    expect(plan.items).toEqual([
      { ...item("i1", "inbox-old"), projectId: "inbox-new" },
      item("i2", "p2"),
    ]);
  });

  it("folds into the canonical (oldest) existing Inbox", () => {
    const existing = {
      projects: [project("b", "Inbox", 5), project("a", "Inbox", 2)],
      items: [],
    };
    const incoming = { projects: [project("old", "Inbox")], items: [item("i", "old")] };
    expect(planWorkspaceMerge(existing, incoming).items[0].projectId).toBe("a");
  });

  it("keeps an incoming Inbox when none exists yet", () => {
    const incoming = { projects: [project("inbox", "Inbox")], items: [item("i", "inbox")] };
    const plan = planWorkspaceMerge({ projects: [], items: [] }, incoming);
    expect(plan.projects).toHaveLength(1);
    expect(plan.items[0].projectId).toBe("inbox");
  });

  it("passes items with a missing project through verbatim", () => {
    const incoming = { projects: [], items: [item("orphan", "gone")] };
    expect(planWorkspaceMerge({ projects: [], items: [] }, incoming).items).toEqual(
      incoming.items,
    );
  });

  it("is idempotent: merging the result again adds nothing", () => {
    const existing = { projects: [project("inbox-new", "Inbox")], items: [] };
    const incoming = {
      projects: [project("inbox-old", "Inbox"), project("p2", "Work")],
      items: [item("i1", "inbox-old"), item("i2", "p2")],
    };
    const first = planWorkspaceMerge(existing, incoming);
    const after = {
      projects: [...existing.projects, ...first.projects],
      items: [...existing.items, ...first.items],
    };
    const second = planWorkspaceMerge(after, incoming);
    expect(second.projects).toEqual([]);
    expect(second.items).toEqual([]);
  });
});
