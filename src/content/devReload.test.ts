/** @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { installDevReload, PAGE_RELOAD_DELAY_MS } from "./devReload";

function setup() {
  const send = vi.fn();
  const reloadPage = vi.fn();
  const delays: number[] = [];
  installDevReload({
    doc: document,
    send,
    reloadPage,
    delay: (run, ms) => {
      delays.push(ms);
      run();
    },
  });
  return { send, reloadPage, delays };
}

const press = (init: KeyboardEventInit) =>
  document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));

describe("dev reload (Alt+Shift+R)", () => {
  it("asks the service worker to reload, then reloads the page", () => {
    const { send, reloadPage, delays } = setup();
    press({ altKey: true, shiftKey: true, code: "KeyR" });
    expect(send).toHaveBeenCalledWith({ type: "DEV_RELOAD" });
    expect(delays).toEqual([PAGE_RELOAD_DELAY_MS]);
    expect(reloadPage).toHaveBeenCalledOnce();
  });

  it("ignores other keys and other modifier combinations", () => {
    const { send, reloadPage } = setup();
    press({ shiftKey: true, code: "KeyR" });
    press({ altKey: true, code: "KeyR" });
    press({ altKey: true, shiftKey: true, ctrlKey: true, code: "KeyR" });
    press({ altKey: true, shiftKey: true, code: "KeyA" });
    expect(send).not.toHaveBeenCalled();
    expect(reloadPage).not.toHaveBeenCalled();
  });
});
