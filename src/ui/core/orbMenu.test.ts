// src/ui/core/orbMenu.test.ts
/** @vitest-environment jsdom */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createOrbMenu, ORB_MENU_ENTRIES } from "./orbMenu";
import manifestRaw from "../../../manifest.json?raw";

let container: HTMLElement;
const onAction = vi.fn();

beforeEach(() => {
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
  onAction.mockClear();
});

const labels = () =>
  Array.from(container.querySelectorAll(".aiw-orb-menu__label")).map((el) => el.textContent);

describe("orb menu", () => {
  it("is empty while closed", () => {
    createOrbMenu(container, onAction).render({ expanded: false, projectName: "Alpha" });
    expect(container.childElementCount).toBe(0);
  });

  it("lists the current project first, then the actions", () => {
    createOrbMenu(container, onAction).render({ expanded: true, projectName: "Website redesign" });
    expect(labels()).toEqual([
      "Website redesign",
      "Open workspace",
      "Ask all three",
      "Search",
      "Insert context pack",
      "Backup and restore",
      "Settings",
    ]);
    expect(container.querySelector(".aiw-orb-menu__badge")?.textContent).toBe("W");
  });

  it("invites choosing a project when there is none", () => {
    createOrbMenu(container, onAction).render({ expanded: true, projectName: null });
    expect(labels()[0]).toBe("Choose a project");
  });

  it("sends each click to onAction with the entry's id", () => {
    createOrbMenu(container, onAction).render({ expanded: true, projectName: "A" });
    const buttons = container.querySelectorAll<HTMLButtonElement>(".aiw-orb-menu__item");
    buttons.forEach((button) => button.click());
    expect(onAction.mock.calls.map((call) => call[0])).toEqual([
      "project",
      "workspace",
      "compare",
      "search",
      "pack",
      "backup",
      "settings",
    ]);
  });

  it("doesn't rebuild when nothing it shows changed", () => {
    const menu = createOrbMenu(container, onAction);
    menu.render({ expanded: true, projectName: "A" });
    const first = container.firstElementChild;
    menu.render({ expanded: true, projectName: "A" });
    expect(container.firstElementChild).toBe(first);
    menu.render({ expanded: true, projectName: "B" });
    expect(container.firstElementChild).not.toBe(first);
  });

  it("keeps the page's selection when clicked (pointerdown prevented)", () => {
    createOrbMenu(container, onAction).render({ expanded: true, projectName: "A" });
    const event = new Event("pointerdown", { bubbles: true, cancelable: true });
    container.querySelector(".aiw-orb-menu__item")!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("shows the same shortcuts the manifest declares", () => {
    const commands = JSON.parse(manifestRaw).commands as Record<
      string,
      { suggested_key: { default: string } }
    >;
    const declared = Object.values(commands).map((c) => c.suggested_key.default);
    for (const entry of ORB_MENU_ENTRIES) {
      if (entry.shortcut) expect(declared).toContain(entry.shortcut);
    }
  });
});
