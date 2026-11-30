// src/ui/shared/menuKeys.test.ts
/** @vitest-environment jsdom */

import { beforeEach, describe, expect, it } from "vitest";
import { moveMenuFocus } from "./menuKeys";

let menu: HTMLElement;
const key = (k: string) => {
  const event = new KeyboardEvent("keydown", { key: k, cancelable: true });
  return { handled: moveMenuFocus(event, menu), prevented: event.defaultPrevented };
};
const focused = () => (document.activeElement as HTMLElement).textContent;

beforeEach(() => {
  document.body.innerHTML = `<div id="m">
    <button role="menuitem">A</button><button role="menuitem" disabled>B</button>
    <button role="menuitem">C</button><button>not an item</button></div>`;
  menu = document.getElementById("m")!;
});

describe("moveMenuFocus", () => {
  it("moves down and up through enabled items, wrapping", () => {
    key("ArrowDown");
    expect(focused()).toBe("A");
    key("ArrowDown");
    expect(focused()).toBe("C"); // skips the disabled B
    key("ArrowDown");
    expect(focused()).toBe("A"); // wraps
    key("ArrowUp");
    expect(focused()).toBe("C");
  });

  it("Home and End jump to the ends; other keys are left alone", () => {
    key("End");
    expect(focused()).toBe("C");
    key("Home");
    expect(focused()).toBe("A");
    expect(key("Enter")).toEqual({ handled: false, prevented: false });
  });
});
