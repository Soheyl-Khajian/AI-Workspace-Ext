// src/ui/features/items/itemSelectionState.test.ts

import { beforeEach, describe, expect, it } from "vitest";
import {
  clearItemSelection,
  getSelectedItemIds,
  pruneItemSelection,
  selectItemRange,
  setItemSelection,
  toggleItemSelection,
} from "./itemSelectionState";

const order = ["a", "b", "c", "d", "e"];
const sorted = () => getSelectedItemIds().sort();

beforeEach(() => clearItemSelection());

describe("item selection (v0.13)", () => {
  it("shift-click selects from the last toggled item, both ways", () => {
    toggleItemSelection("b");
    selectItemRange("d", order);
    expect(sorted()).toEqual(["b", "c", "d"]);
    selectItemRange("a", order); // anchor is now d
    expect(sorted()).toEqual(["a", "b", "c", "d"]);
  });

  it("without an anchor, shift-click is a plain toggle", () => {
    selectItemRange("c", order);
    expect(sorted()).toEqual(["c"]);
  });

  it("select all / none replaces the selection and drops the anchor", () => {
    toggleItemSelection("a");
    setItemSelection(["c", "d"]);
    expect(sorted()).toEqual(["c", "d"]);
    selectItemRange("e", order); // no anchor: toggles e only
    expect(sorted()).toEqual(["c", "d", "e"]);
    setItemSelection([]);
    expect(sorted()).toEqual([]);
  });

  it("forgets items that are gone", () => {
    setItemSelection(["a", "b", "c"]);
    pruneItemSelection(["b", "x"]);
    expect(sorted()).toEqual(["b"]);
  });
});
