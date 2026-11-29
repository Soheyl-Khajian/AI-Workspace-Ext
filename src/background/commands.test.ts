// src/background/commands.test.ts

import { describe, expect, it, vi } from "vitest";
import { routeCommand } from "./commands";

function deps(active?: number) {
  return {
    activeTabId: vi.fn(async () => active),
    sendToTab: vi.fn(async () => undefined),
  };
}

describe("routeCommand", () => {
  it("forwards a shortcut to the tab it was pressed in", async () => {
    const d = deps(9);
    await routeCommand("insert-pack", 4, d);
    expect(d.sendToTab).toHaveBeenCalledWith(4, { type: "RUN_COMMAND", command: "insert-pack" });
    expect(d.activeTabId).not.toHaveBeenCalled();
  });

  it("falls back to the active tab", async () => {
    const d = deps(9);
    await routeCommand("toggle-orb", undefined, d);
    expect(d.sendToTab).toHaveBeenCalledWith(9, { type: "RUN_COMMAND", command: "toggle-orb" });
  });

  it("ignores unknown commands and missing tabs", async () => {
    const d = deps(undefined);
    await routeCommand("_execute_action", 4, d);
    await routeCommand("save-selection", undefined, d);
    expect(d.sendToTab).not.toHaveBeenCalled();
  });

  it("swallows tabs without our content script", async () => {
    const d = deps(9);
    d.sendToTab.mockRejectedValue(new Error("Receiving end does not exist"));
    await expect(routeCommand("toggle-orb", 4, d)).resolves.toBeUndefined();
  });
});

import manifestText from "../../manifest.json?raw";
import { SHORTCUT_COMMANDS } from "./commands";

describe("manifest commands", () => {
  const commands = JSON.parse(manifestText).commands as Record<
    string,
    { suggested_key: { default: string }; description: string }
  >;

  it("declare exactly the shortcuts the code handles", () => {
    expect(Object.keys(commands).sort()).toEqual([...SHORTCUT_COMMANDS].sort());
  });

  // Chrome leaves a suggested shortcut UNASSIGNED when it clashes with
  // one of its own, and the key then does Chrome's thing instead. On
  // Chrome 158, Alt+Shift+P and Alt+Shift+C are taken (checked by
  // loading the extension and reading chrome.commands.getAll()); P
  // opened a new tab in a group for the owner (v0.12.1 moved it to L).
  it("suggest keys Chrome actually assigns", () => {
    expect(commands["toggle-orb"].suggested_key.default).toBe("Alt+Shift+O");
    expect(commands["save-selection"].suggested_key.default).toBe("Alt+Shift+S");
    expect(commands["insert-pack"].suggested_key.default).toBe("Alt+Shift+L");
  });
});
