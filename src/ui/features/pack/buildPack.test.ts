// src/ui/features/pack/buildPack.test.ts

import { describe, expect, it } from "vitest";
import type { Item, ItemType } from "../../../models/item";
import {
  buildPack,
  estimateTokens,
  moveInOrder,
  packOrder,
  packSizeLevel,
} from "./buildPack";

const item = (
  id: string,
  createdAt: number,
  extra: Partial<Item> = {},
  type: ItemType = "note",
): Item => ({
  id,
  projectId: "p",
  type,
  title: `Title ${id}`,
  content: `Content ${id}`,
  createdAt,
  meta: { createdFrom: "manual" },
  ...extra,
});

describe("packOrder", () => {
  const items = [
    item("a", 1),
    item("b", 2, { pinned: true }),
    item("c", 3),
    item("d", 4, { pinned: true }),
    item("e", 5),
  ];
  const ids = (list: Item[]) => list.map((i) => i.id);

  it("puts pinned items first (oldest first), then ticked items in tick order", () => {
    expect(ids(packOrder(items, ["e", "a"]))).toEqual(["b", "d", "e", "a"]);
  });

  it("doesn't repeat a pinned item that is also ticked", () => {
    expect(ids(packOrder(items, ["b", "c"]))).toEqual(["b", "d", "c"]);
  });

  it("ignores ticked ids that aren't in the project", () => {
    expect(ids(packOrder(items, ["zzz", "c"]))).toEqual(["b", "d", "c"]);
  });

  it("applies a session order, and appends newly included items in default order", () => {
    expect(ids(packOrder(items, ["a", "c"], ["c", "b"]))).toEqual(["c", "b", "d", "a"]);
  });

  it("drops session entries for items no longer in the pack", () => {
    expect(ids(packOrder(items, [], ["e", "d"]))).toEqual(["d", "b"]);
  });
});

describe("moveInOrder", () => {
  it("moves one step and stops at the ends", () => {
    expect(moveInOrder(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(moveInOrder(["a", "b", "c"], "b", 1)).toEqual(["a", "c", "b"]);
    expect(moveInOrder(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
    expect(moveInOrder(["a", "b", "c"], "c", 1)).toEqual(["a", "b", "c"]);
    expect(moveInOrder(["a"], "zzz", 1)).toEqual(["a"]);
  });
});

describe("buildPack", () => {
  it("writes the agreed format: opening line, instructions, context in order", () => {
    expect(
      buildPack({
        projectName: "Website redesign",
        instructions: "  Be brief.\n\nUse British English.  ",
        items: [
          item("2", 1, { title: "Brand colours", content: "Blue #1070a3" }),
          item("1", 2, { title: "  ", content: "" }, "snippet"),
        ],
      }),
    ).toBe(
      [
        'Here is context for this conversation, from my project "Website redesign".',
        "## Instructions",
        "Be brief.\n\nUse British English.",
        "## Context",
        "### Brand colours (note)",
        "Blue #1070a3",
        "### Untitled (snippet)",
      ].join("\n\n"),
    );
  });

  it("leaves out empty sections", () => {
    expect(buildPack({ projectName: "P", items: [item("a", 1)] })).not.toContain("## Instructions");
    expect(buildPack({ projectName: "P", instructions: "Rules", items: [] })).not.toContain(
      "## Context",
    );
  });

  it("is empty when there is nothing to send", () => {
    expect(buildPack({ projectName: "P", instructions: "  ", items: [] })).toBe("");
  });
});

describe("estimateTokens", () => {
  it("is about one token per 4 characters for Latin text", () => {
    expect(estimateTokens("x".repeat(400))).toBe(100);
    expect(estimateTokens("abc")).toBe(1);
    expect(estimateTokens("")).toBe(0);
  });

  it("counts Chinese, Japanese and Korean at about one token per character", () => {
    expect(estimateTokens("排序算法")).toBe(4);
    expect(estimateTokens("ソート")).toBe(3);
    expect(estimateTokens("정렬 abcd")).toBe(4); // 2 dense + ceil(5/4)
  });
});

describe("packSizeLevel", () => {
  it("warns above 8k and strongly above 32k", () => {
    expect(packSizeLevel(8_000)).toBe("ok");
    expect(packSizeLevel(8_001)).toBe("large");
    expect(packSizeLevel(32_000)).toBe("large");
    expect(packSizeLevel(32_001)).toBe("very-large");
  });
});
