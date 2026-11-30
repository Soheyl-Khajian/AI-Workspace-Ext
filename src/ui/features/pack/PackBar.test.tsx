// src/ui/features/pack/PackBar.test.tsx
/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Item } from "../../../models/item";
import type { Project } from "../../../models/project";
import type { PackController } from "./packController";
import { PackBar, formatTokenCount } from "./PackBar";
import { resetPackState } from "./packState";

const project: Project = { id: "p1", name: "Trip", createdAt: 1 };

function item(id: string, extra: Partial<Item> = {}): Item {
  return {
    id,
    projectId: "p1",
    type: "note",
    title: `Title ${id}`,
    content: `Content ${id}`,
    createdAt: Number(id.replace(/\D/g, "")) || 1,
    updatedAt: 1,
    meta: { createdFrom: "manual" },
    ...extra,
  } as Item;
}

function controller(): PackController {
  return {
    saveInstructions: vi.fn(),
    copy: vi.fn().mockResolvedValue(undefined),
    insertHere: vi.fn().mockResolvedValue(undefined),
    newChat: vi.fn().mockResolvedValue(undefined),
    remember: vi.fn(),
    insertLastPack: vi.fn(),
  };
}

function setup(props: Partial<Parameters<typeof PackBar>[0]> = {}) {
  const packController = controller();
  const onUseAll = vi.fn();
  const onOpen = vi.fn();
  render(
    <PackBar
      project={project}
      items={[item("i1"), item("i2")]}
      tickedIds={[]}
      packController={packController}
      canInsertHere
      onUseAll={onUseAll}
      onOpen={onOpen}
      {...props}
    />,
  );
  return { packController, onUseAll, onOpen };
}

afterEach(() => {
  cleanup();
  resetPackState();
});

describe("PackBar", () => {
  it("offers every item in one click when the pack is empty", () => {
    const { onUseAll } = setup();
    expect(screen.getByText(/Tick items or pin them/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Use all 2 items/ }));
    expect(onUseAll).toHaveBeenCalledWith(["i1", "i2"]);
  });

  it("asks for items when the project has none", () => {
    setup({ items: [] });
    expect(screen.getByText(/Add items to this project/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Use all/ })).toBeNull();
  });

  it("shows pinned + ticked items and inserts the same text the pack view builds", () => {
    const { packController } = setup({
      items: [item("i1", { pinned: true }), item("i2"), item("i3")],
      tickedIds: ["i3"],
    });
    expect(screen.getByText(/2 items/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Insert into chat" }));
    const text = vi.mocked(packController.insertHere).mock.calls[0][0];
    expect(text).toContain("Title i1");
    expect(text).toContain("Title i3");
    expect(text).not.toContain("Title i2");
    expect(packController.remember).toHaveBeenCalledWith("p1");
  });

  it("counts instructions alone as a pack, and still offers every item", () => {
    const { onUseAll } = setup({ project: { ...project, instructions: "Be brief." } });
    expect(screen.getByText(/0 items \+ instructions/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Use all 2 items/ }));
    expect(onUseAll).toHaveBeenCalledWith(["i1", "i2"]);
  });

  it("doesn't offer Use all once an item is in the pack", () => {
    setup({ tickedIds: ["i1"] });
    expect(screen.queryByRole("button", { name: /Use all/ })).toBeNull();
  });

  it("puts Copy and New chat in the menu", () => {
    const { packController } = setup({ tickedIds: ["i1"] });
    fireEvent.click(screen.getByRole("button", { name: "More ways to use the pack" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "New chat in Claude" }));
    expect(packController.newChat).toHaveBeenCalledWith("claude", expect.stringContaining("Title i1"));
    fireEvent.click(screen.getByRole("button", { name: "More ways to use the pack" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy" }));
    expect(packController.copy).toHaveBeenCalled();
  });

  it("copies when there's no chat on the page", () => {
    const { packController } = setup({ tickedIds: ["i1"], canInsertHere: false });
    fireEvent.click(screen.getByRole("button", { name: "Copy pack" }));
    expect(packController.copy).toHaveBeenCalled();
  });

  it("opens the full pack view", () => {
    const { onOpen } = setup({ tickedIds: ["i1"] });
    fireEvent.click(screen.getByTitle(/Open the pack/));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("formats token counts compactly", () => {
    expect([formatTokenCount(850), formatTokenCount(1234), formatTokenCount(32100)]).toEqual([
      "850",
      "1.2k",
      "32k",
    ]);
  });
});
