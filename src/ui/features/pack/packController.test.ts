// src/ui/features/pack/packController.test.ts

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPackController } from "./packController";
import { getInstructionsDraft, resetPackState, setInstructionsDraft } from "./packState";
import { setProjectInstructions } from "../../../storage";
import { copyToClipboard } from "../../shared/copyToClipboard";

vi.mock("../../../storage", () => ({
  setProjectInstructions: vi.fn(),
  listProjects: vi.fn(async () => [
    { id: "p1", name: "Website", createdAt: 1, instructions: "Be brief." },
  ]),
  listItemsByProject: vi.fn(async () => [
    { id: "a", projectId: "p1", type: "note", title: "Pinned", content: "Keep", createdAt: 1, meta: { createdFrom: "manual" }, pinned: true },
    { id: "b", projectId: "p1", type: "note", title: "Not pinned", content: "Skip", createdAt: 2, meta: { createdFrom: "manual" } },
  ]),
}));
vi.mock("../../shared/copyToClipboard", () => ({ copyToClipboard: vi.fn(async () => true) }));

function setup(chat: { insert: ReturnType<typeof vi.fn> } | null = null) {
  const deps = {
    notify: vi.fn(),
    onStateChange: vi.fn(),
    reloadProjects: vi.fn(async () => {}),
    chat: chat as never,
    openNewChat: vi.fn(async () => {}),
    setLastProjectId: vi.fn(async () => {}),
    getLastProjectId: vi.fn(async (): Promise<string | null> => null),
    openProjects: vi.fn(),
  };
  return { deps, controller: createPackController(deps) };
}

beforeEach(() => {
  resetPackState();
  vi.mocked(setProjectInstructions).mockReset();
  vi.mocked(copyToClipboard).mockClear();
});

describe("packController", () => {
  it("saves instructions, clears the draft and reloads projects", async () => {
    vi.mocked(setProjectInstructions).mockResolvedValue({} as never);
    const { deps, controller } = setup();
    setInstructionsDraft("p1", "Rules");
    await controller.saveInstructions("p1", "Rules");
    expect(setProjectInstructions).toHaveBeenCalledWith("p1", "Rules");
    expect(getInstructionsDraft("p1")).toBeUndefined();
    expect(deps.reloadProjects).toHaveBeenCalled();
  });

  it("keeps the typed draft when saving fails", async () => {
    vi.mocked(setProjectInstructions).mockRejectedValue(new Error("disk full"));
    const { deps, controller } = setup();
    setInstructionsDraft("p1", "Rules");
    await controller.saveInstructions("p1", "Rules");
    expect(getInstructionsDraft("p1")).toBe("Rules");
    expect(deps.notify).toHaveBeenCalledWith("disk full");
  });

  it("inserts through the chat when there is one, else copies", async () => {
    const insert = vi.fn(async () => "inserted");
    await setup({ insert }).controller.insertHere("PACK");
    expect(insert).toHaveBeenCalledWith("PACK", "append");
    await setup({ insert }).controller.insertHere("PACK", "replace");
    expect(insert).toHaveBeenLastCalledWith("PACK", "replace");

    await setup(null).controller.insertHere("PACK");
    expect(copyToClipboard).toHaveBeenCalledWith("PACK");
  });

  it("refuses to send an empty pack, with a hint", async () => {
    const { deps, controller } = setup();
    await controller.copy("  ");
    await controller.newChat("claude", "");
    expect(copyToClipboard).not.toHaveBeenCalled();
    expect(deps.openNewChat).not.toHaveBeenCalled();
    expect(deps.notify).toHaveBeenCalledWith(
      "The pack is empty: pin or tick items, or write instructions",
    );
  });

  it("reports a new chat that couldn't open", async () => {
    const { deps, controller } = setup();
    deps.openNewChat.mockRejectedValue(new Error("Couldn't open a new tab"));
    await controller.newChat("gemini", "PACK");
    expect(deps.openNewChat).toHaveBeenCalledWith("gemini", "PACK");
    expect(deps.notify).toHaveBeenCalledWith("Couldn't open a new tab");
  });

  it("remembers the project whose pack was shown", () => {
    const { deps, controller } = setup();
    controller.remember("p1");
    expect(deps.setLastProjectId).toHaveBeenCalledWith("p1");
  });

  it("Alt+Shift+L inserts the last project's standing context: instructions + pinned only", async () => {
    const insert = vi.fn(async (_text: string) => "inserted");
    const { deps, controller } = setup({ insert });
    deps.getLastProjectId.mockResolvedValue("p1");
    await controller.insertLastPack();
    const text = insert.mock.calls[0][0];
    expect(text).toContain("## Instructions\n\nBe brief.");
    expect(text).toContain("### Pinned (note)");
    expect(text).not.toContain("Not pinned");
  });

  it("Alt+Shift+L with no remembered project opens Projects and explains", async () => {
    const { deps, controller } = setup();
    await controller.insertLastPack();
    expect(deps.openProjects).toHaveBeenCalled();
    expect(deps.notify).toHaveBeenCalledWith(
      "Pick a project first; then Alt+Shift+L puts its pack in any chat",
    );
  });
});
