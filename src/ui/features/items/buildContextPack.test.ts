// src/ui/features/items/buildContextPack.test.ts
// Pins the pack's group order, including the Conversations group
// added with the conversation item type in v0.10.

import { describe, expect, it } from "vitest";
import type { Item, ItemType } from "../../../models/item";
import { buildContextPack } from "./buildContextPack";

const item = (id: string, type: ItemType, createdAt = 1): Item => ({
  id,
  projectId: "p",
  type,
  title: `T-${id}`,
  content: `C-${id}`,
  createdAt,
  meta: { createdFrom: "manual" },
});

describe("buildContextPack", () => {
  it("groups in fixed order: Notes, Snippets, Tasks, Links, Conversations", () => {
    const pack = buildContextPack("P", [
      item("c", "conversation"),
      item("l", "link"),
      item("t", "task"),
      item("s", "snippet"),
      item("n", "note"),
    ]);
    const headings = pack.split("\n").filter((l) => l.startsWith("## "));
    expect(headings).toEqual([
      "## Notes",
      "## Snippets",
      "## Tasks",
      "## Links",
      "## Conversations",
    ]);
  });

  it("includes a conversation's transcript as its body", () => {
    const pack = buildContextPack("P", [item("c", "conversation")]);
    expect(pack).toContain("### T-c\nC-c");
  });
});
