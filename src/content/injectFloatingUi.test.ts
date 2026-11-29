// src/content/injectFloatingUi.test.ts
/** @vitest-environment jsdom */
// ------------------------------------------------------------
// FLOATING UI INJECTION -- SHADOW DOM CONTRACT
// ------------------------------------------------------------
// - the page's DOM gains exactly one element: the shadow host
// - stylesheet and root live inside the shadow root
// - injection is idempotent
// ------------------------------------------------------------

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { injectFloatingAssets } from "./injectFloatingUi";
import { getFloatingRoot } from "../ui/shared/floatingHost";

const SHELL_HTML =
  '<div id="aiw-floating-root"><button id="aiw-orb-button"></button></div>';

beforeEach(() => {
  vi.stubGlobal("chrome", {
    runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(SHELL_HTML, { status: 200 })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

// jsdom never loads stylesheets, so fire the load event by hand.
async function inject(): Promise<HTMLElement> {
  const pending = injectFloatingAssets();
  await Promise.resolve();
  document
    .getElementById("aiw-host")
    ?.shadowRoot?.getElementById("aiw-floating-style")
    ?.dispatchEvent(new Event("load"));
  return pending;
}

describe("injectFloatingAssets", () => {
  it("mounts the UI inside a shadow root, adding only the host to the page", async () => {
    const root = await inject();

    expect(document.body.children).toHaveLength(1);
    expect(document.body.firstElementChild?.id).toBe("aiw-host");
    expect(document.head.children).toHaveLength(0);
    expect(document.getElementById("aiw-floating-root")).toBeNull();

    const shadow = document.getElementById("aiw-host")!.shadowRoot!;
    expect(shadow.getElementById("aiw-floating-style")).not.toBeNull();
    expect(root.id).toBe("aiw-floating-root");
    expect(getFloatingRoot()).toBe(root);
  });

  it("is idempotent", async () => {
    const first = await inject();
    const second = await injectFloatingAssets();

    expect(second).toBe(first);
    expect(document.body.children).toHaveLength(1);
    const shadow = document.getElementById("aiw-host")!.shadowRoot!;
    expect(shadow.querySelectorAll("link")).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
