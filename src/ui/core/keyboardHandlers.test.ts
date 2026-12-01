// src/ui/core/keyboardHandlers.test.ts
/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventBinding } from "./eventBindings";
import { createKeyboardHandlers } from "./keyboardHandlers";
import {
  expandOrb,
  getActivePanel,
  isOrbExpanded,
  openPanel,
  resetState,
} from "./floatingUiState";
import { SHORTCUT_EVENT } from "./workspaceEvents";

let bindings: EventBinding[] = [];
let rootEl: HTMLElement;
let insideButton: HTMLButtonElement;
let menuOpen = false;
let inlineEdit = false;
const deps = {
  requestRender: vi.fn(),
  closeAllRowMenus: vi.fn(() => {
    menuOpen = false;
  }),
  insertLastPack: vi.fn(),
  openCompare: vi.fn(),
  defaultPanel: () => "projects" as const,
};

beforeEach(() => {
  resetState();
  menuOpen = false;
  inlineEdit = false;
  vi.clearAllMocks();
  const host = document.createElement("div");
  document.body.append(host);
  const shadow = host.attachShadow({ mode: "open" });
  rootEl = document.createElement("div");
  insideButton = document.createElement("button");
  rootEl.append(insideButton);
  shadow.append(rootEl);
  bindings = createKeyboardHandlers({
    rootEl,
    hasActiveInlineEdit: () => inlineEdit,
    hasOpenRowMenu: () => menuOpen,
    ...deps,
  });
  for (const [target, type, listener, options] of bindings) target.addEventListener(type, listener, options);
});

afterEach(() => {
  for (const [target, type, listener, options] of bindings) target.removeEventListener(type, listener, options);
  document.body.innerHTML = "";
});

const shortcut = (command: string) =>
  document.dispatchEvent(new CustomEvent(SHORTCUT_EVENT, { detail: command }));
const escapeFrom = (el: Element) =>
  el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));

describe("shortcuts", () => {
  it("toggle-orb opens and closes the window, reopening the last view", () => {
    shortcut("toggle-orb");
    expect(getActivePanel()).toBe("projects");
    shortcut("toggle-orb");
    expect(getActivePanel()).toBeNull();
    openPanel("search");
    shortcut("toggle-orb");
    shortcut("toggle-orb");
    expect(getActivePanel()).toBe("search");
    expect(deps.requestRender).toHaveBeenCalledTimes(4);
  });

  it("toggle-orb never reopens on the one-off welcome", () => {
    openPanel("welcome");
    shortcut("toggle-orb"); // closes
    shortcut("toggle-orb"); // reopens
    expect(getActivePanel()).toBe("projects");
  });

  it("insert-pack inserts the last pack", () => {
    shortcut("insert-pack");
    expect(deps.insertLastPack).toHaveBeenCalledOnce();
  });

  it("ask-all opens Compare (v0.14)", () => {
    shortcut("ask-all");
    expect(deps.openCompare).toHaveBeenCalledOnce();
    expect(deps.insertLastPack).not.toHaveBeenCalled();
  });
});

describe("Escape inside our UI", () => {
  it("closes a row menu, then the orb's menu, then the window", () => {
    openPanel("projects");
    expandOrb();
    menuOpen = true;

    escapeFrom(insideButton);
    expect(deps.closeAllRowMenus).toHaveBeenCalledOnce();
    expect(isOrbExpanded()).toBe(true);

    escapeFrom(insideButton);
    expect(isOrbExpanded()).toBe(false);
    expect(getActivePanel()).toBe("projects");

    escapeFrom(insideButton);
    expect(getActivePanel()).toBeNull();
  });

  it("leaves Escape pressed in the site's page alone", () => {
    openPanel("projects");
    const pageInput = document.createElement("input");
    document.body.append(pageInput);
    escapeFrom(pageInput);
    expect(getActivePanel()).toBe("projects");
    expect(deps.requestRender).not.toHaveBeenCalled();
  });

  it("leaves Escape to an inline edit (rename cancels itself)", () => {
    openPanel("projects");
    inlineEdit = true;
    escapeFrom(insideButton);
    expect(getActivePanel()).toBe("projects");
  });

  it("respects a panel that stopped the Escape (search clearing its query)", () => {
    openPanel("search");
    insideButton.addEventListener("keydown", (event) => event.stopPropagation());
    escapeFrom(insideButton);
    expect(getActivePanel()).toBe("search");
  });

  // Regressions (owner's report, v0.12): Escape "doesn't work at all".
  it("works when focus is on a plain panel area inside our UI", () => {
    openPanel("projects");
    const panelArea = document.createElement("div");
    rootEl.append(panelArea);
    escapeFrom(panelArea);
    expect(getActivePanel()).toBeNull();
  });

  it("closes our UI on Escape from a non-text part of the page while it's open", () => {
    openPanel("projects");
    const pageDiv = document.createElement("div");
    document.body.append(pageDiv);
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true, cancelable: true });
    const siteListener = vi.fn();
    document.addEventListener("keydown", siteListener);
    pageDiv.dispatchEvent(event);
    document.removeEventListener("keydown", siteListener);

    expect(getActivePanel()).toBeNull();
    expect(siteListener).not.toHaveBeenCalled(); // the site didn't also act on it
  });

  it("does nothing on page Escape when our UI is closed", () => {
    const pageDiv = document.createElement("div");
    document.body.append(pageDiv);
    const siteListener = vi.fn();
    document.addEventListener("keydown", siteListener);
    escapeFrom(pageDiv);
    document.removeEventListener("keydown", siteListener);
    expect(siteListener).toHaveBeenCalled();
    expect(deps.requestRender).not.toHaveBeenCalled();
  });
});
