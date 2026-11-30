// src/ui/features/pack/ContextPackPanel.test.tsx
/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Item } from "../../../models/item";
import type { Project } from "../../../models/project";
import type { PackController } from "./packController";
import { ContextPackPanel } from "./ContextPackPanel";
import { getInstructionsDraft, resetPackState } from "./packState";
import { getActivePanel, resetState } from "../../core/floatingUiState";

const project: Project = { id: "p1", name: "Website", createdAt: 1, instructions: "Be brief." };
const item = (id: string, createdAt: number, extra: Partial<Item> = {}): Item => ({
  id,
  projectId: "p1",
  type: "note",
  title: `Item ${id}`,
  content: `Body ${id}`,
  createdAt,
  meta: { createdFrom: "manual" },
  ...extra,
});

function controllerMock() {
  return {
    saveInstructions: vi.fn().mockResolvedValue(undefined),
    copy: vi.fn().mockResolvedValue(undefined),
    insertHere: vi.fn().mockResolvedValue(undefined),
    newChat: vi.fn().mockResolvedValue(undefined),
    remember: vi.fn(),
    insertLastPack: vi.fn().mockResolvedValue(undefined),
  } satisfies PackController;
}

function setup(opts: { items?: Item[]; ticked?: string[]; canInsertHere?: boolean; project?: Project | null } = {}) {
  const controller = controllerMock();
  const onUntick = vi.fn();
  const props = {
    project: opts.project === undefined ? project : opts.project,
    items: opts.items ?? [item("a", 1, { pinned: true }), item("b", 2), item("c", 3)],
    tickedIds: opts.ticked ?? ["c", "b"],
    onUntick,
    packController: controller,
    canInsertHere: opts.canInsertHere ?? true,
    requestRender: () => {},
  };
  let view: ReturnType<typeof render> | null = null;
  const requestRender = () => view?.rerender(<ContextPackPanel {...props} requestRender={requestRender} />);
  view = render(<ContextPackPanel {...props} requestRender={requestRender} />);
  return { controller, onUntick, view };
}

const rowTitles = (container: HTMLElement) =>
  Array.from(container.querySelectorAll(".aiw-pack-row-title")).map((el) => el.firstChild?.textContent);

describe("ContextPackPanel", () => {
  afterEach(() => {
    cleanup();
    resetPackState();
    resetState();
  });

  it("lists pinned items first, then ticked items in tick order", () => {
    const { view } = setup();
    expect(rowTitles(view.container)).toEqual(["Item a", "Item c", "Item b"]);
  });

  it("inserts exactly the previewed pack into this chat", () => {
    const { controller } = setup();
    fireEvent.click(screen.getByText("Preview"));
    const preview = screen.getByText(/Here is context/).textContent;
    fireEvent.click(screen.getByText("Insert into chat"));
    expect(controller.insertHere).toHaveBeenCalledWith(preview);
    expect(preview).toContain("## Instructions\n\nBe brief.");
    expect(preview!.indexOf("### Item a")).toBeLessThan(preview!.indexOf("### Item c"));
  });

  it("reorders for the session with the arrows", () => {
    const { view } = setup();
    fireEvent.click(view.container.querySelectorAll(".aiw-pack-row")[2].querySelector('[aria-label="Move up"]')!);
    expect(rowTitles(view.container)).toEqual(["Item a", "Item b", "Item c"]);
  });

  it("unticks with ✕, and pinned rows can't be removed here", () => {
    const { view, onUntick } = setup();
    const rows = view.container.querySelectorAll(".aiw-pack-row");
    expect(rows[0].querySelector(".aiw-pack-row-remove")).toBeNull();
    fireEvent.click(rows[1].querySelector(".aiw-pack-row-remove")!);
    expect(onUntick).toHaveBeenCalledWith("c");
  });

  it("keeps half-typed instructions as a draft and saves them on blur", async () => {
    const { controller, view } = setup();
    const field = view.container.querySelector(".aiw-pack-instructions") as HTMLTextAreaElement;
    expect(field.value).toBe("Be brief.");
    fireEvent.change(field, { target: { value: "Be very brief." } });
    expect(getInstructionsDraft("p1")).toBe("Be very brief.");
    fireEvent.blur(field);
    await act(async () => {});
    expect(controller.saveInstructions).toHaveBeenCalledWith("p1", "Be very brief.");
  });

  it("opens a new chat on the chosen site with the pack", () => {
    const { controller } = setup();
    fireEvent.click(screen.getByRole("button", { name: "More ways to use the pack" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "New chat in Claude" }));
    expect(controller.newChat).toHaveBeenCalledWith("claude", expect.stringContaining('from my project "Website"'));
  });

  it("offers Copy but not Insert on pages without a chat", () => {
    setup({ canInsertHere: false });
    expect(screen.queryByText("Insert into chat")).toBeNull();
    expect(screen.getByText("Copy pack")).toBeTruthy();
  });

  it("shows the token estimate and warns when the pack is large", () => {
    const big = item("big", 4, { content: "x".repeat(40_000) });
    const { view } = setup({ items: [big], ticked: ["big"] });
    expect(view.container.querySelector(".aiw-pack-tokens--large")).not.toBeNull();
    expect(screen.getByText(/Large \(over 8,000 tokens\)/)).toBeTruthy();
  });

  it("explains how to fill an empty pack", () => {
    setup({ items: [item("a", 1)], ticked: [] });
    expect(screen.getByText(/Nothing here yet/)).toBeTruthy();
  });

  it("goes back to the Items panel", () => {
    const { view } = setup();
    fireEvent.click(view.container.querySelector(".aiw-panel-back-button")!);
    expect(getActivePanel()).toBe("items");
  });

  // v0.13: the pack view offers what the pack bar offers.
  it("replaces the prompt box from the menu", () => {
    const { controller } = setup();
    fireEvent.click(screen.getByRole("button", { name: "More ways to use the pack" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Replace prompt box" }));
    expect(controller.insertHere).toHaveBeenCalledWith(expect.any(String), "replace");
  });
});
