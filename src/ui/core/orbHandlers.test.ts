// src/ui/core/orbHandlers.test.ts
/** @vitest-environment jsdom */
// ------------------------------------------------------------
// ORB HANDLERS -- OUTSIDE-CLICK INSIDE A SHADOW ROOT
// ------------------------------------------------------------
//
// The floating UI lives in a shadow root (v0.9). The outside-click
// listener sits on the page's document, where event.target is
// retargeted to the shadow host. These tests pin that clicks INSIDE
// the UI still count as inside.
// ------------------------------------------------------------

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { EventBinding } from "./eventBindings";
import { createOrbHandlers } from "./orbHandlers";
import { expandOrb, getActivePanel, openPanel, isOrbExpanded, resetState } from "./floatingUiState";

let bindings: EventBinding[] = [];
let insideButton: HTMLButtonElement;
let orbButton: HTMLButtonElement;

beforeEach(() => {
  resetState();
  const host = document.createElement("div");
  document.body.append(host);
  const shadow = host.attachShadow({ mode: "open" });

  const rootEl = document.createElement("div");
  const orbButtonEl = document.createElement("button");
  orbButton = orbButtonEl;
  insideButton = document.createElement("button");
  rootEl.append(orbButtonEl, insideButton);
  shadow.append(rootEl);

  bindings = createOrbHandlers({
    rootEl,
    orbButtonEl,
    requestRender: () => {},
    hasActiveInlineEdit: () => false,
    hasOpenRowMenu: () => false,
    closeAllRowMenus: () => {},
  });
  for (const [target, type, listener, options] of bindings) {
    target.addEventListener(type, listener, options);
  }
  expandOrb();
});

afterEach(() => {
  for (const [target, type, listener, options] of bindings) {
    target.removeEventListener(type, listener, options);
  }
  document.body.innerHTML = "";
});

const pointerDown = () =>
  new Event("pointerdown", { bubbles: true, composed: true });

describe("outside-click collapse through a shadow root", () => {
  it("keeps the orb open for a click inside the UI", () => {
    insideButton.dispatchEvent(pointerDown());
    expect(isOrbExpanded()).toBe(true);
  });

  it("collapses the orb for a click on the page", () => {
    const pageEl = document.createElement("p");
    document.body.append(pageEl);
    pageEl.dispatchEvent(pointerDown());
    expect(isOrbExpanded()).toBe(false);
  });

  // Owner's review (v0.13): outside clicks close the window too.
  it("closes the window for a click on the page", () => {
    openPanel("projects");
    const pageEl = document.createElement("p");
    document.body.append(pageEl);
    pageEl.dispatchEvent(pointerDown());
    expect(getActivePanel()).toBeNull();
  });

  it("keeps the window open for a click inside it", () => {
    openPanel("projects");
    insideButton.dispatchEvent(pointerDown());
    expect(getActivePanel()).toBe("projects");
  });

  it("a click on the orb closes an open window", () => {
    openPanel("projects");
    orbButton.click();
    expect(getActivePanel()).toBeNull();
    expect(isOrbExpanded()).toBe(false);
    orbButton.click(); // then the orb opens its menu again
    expect(isOrbExpanded()).toBe(true);
  });
});
