// src/ui/features/pack/packController.test.ts

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPackController } from "./packController";
import { getInstructionsDraft, resetPackState, setInstructionsDraft } from "./packState";
import { setProjectInstructions } from "../../../storage";
import { copyToClipboard } from "../../shared/copyToClipboard";

vi.mock("../../../storage", () => ({ setProjectInstructions: vi.fn() }));
vi.mock("../../shared/copyToClipboard", () => ({ copyToClipboard: vi.fn(async () => true) }));

function setup(chat: { insert: ReturnType<typeof vi.fn> } | null = null) {
  const deps = {
    notify: vi.fn(),
    onStateChange: vi.fn(),
    reloadProjects: vi.fn(async () => {}),
    chat: chat as never,
    openNewChat: vi.fn(async () => {}),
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
    expect(insert).toHaveBeenCalledWith("PACK");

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
});
