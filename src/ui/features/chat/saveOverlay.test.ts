// src/ui/features/chat/saveOverlay.test.ts
/** @vitest-environment jsdom */
// Placement and target rules of the hover save button. The live
// pointer behaviour is checked in Chrome; these pin the decisions.

import { afterEach, describe, expect, it, vi } from "vitest";
import gemini from "../../../sites/gemini/__fixtures__/complete.html?raw";
import { createAdapter } from "../../../sites/createAdapter";
import { geminiConfig } from "../../../sites/gemini/selectors";
import type { ChatMessage, SiteAdapter } from "../../../sites/types";
import { createSaveOverlay, overlayPosition, overlayTargetFor } from "./saveOverlay";

const size = { width: 80, height: 28 };
const viewport = { width: 1200, height: 800 };

describe("overlayPosition", () => {
  it("sits just outside the target's top-right corner", () => {
    expect(overlayPosition({ top: 100, right: 700, bottom: 400 }, size, viewport)).toEqual({
      top: 100,
      left: 706,
    });
  });

  it("moves inside the corner when there's no room on the right", () => {
    expect(overlayPosition({ top: 100, right: 1180, bottom: 400 }, size, viewport)).toEqual({
      top: 100,
      left: 1092,
    });
  });

  it("sticks to the top while a tall target is scrolled part-way out", () => {
    expect(overlayPosition({ top: -300, right: 700, bottom: 400 }, size, viewport)?.top).toBe(8);
  });

  it("hides when the target has scrolled out of view", () => {
    expect(overlayPosition({ top: -500, right: 700, bottom: 20 }, size, viewport)).toBeNull();
    expect(overlayPosition({ top: 900, right: 700, bottom: 1200 }, size, viewport)).toBeNull();
  });
});

describe("overlayTargetFor", () => {
  it("prefers the code block over its message, and falls back to the message", () => {
    const parsed = new DOMParser().parseFromString(gemini, "text/html");
    document.replaceChild(document.adoptNode(parsed.documentElement), document.documentElement);
    const adapter = createAdapter(geminiConfig);

    const inCode = document.querySelector("code-block pre")!;
    expect(overlayTargetFor(adapter, inCode)?.kind).toBe("code");

    const inText = document.querySelector("model-response p")!;
    const target = overlayTargetFor(adapter, inText);
    expect(target?.kind).toBe("message");
    // Anchored to the text column, not Gemini's full-width wrapper.
    expect(target?.anchor.tagName.toLowerCase()).toBe("message-content");

    expect(overlayTargetFor(adapter, document.querySelector("rich-textarea")!)).toBeNull();
  });
});

describe("createSaveOverlay", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  // Regression (found in live Chrome on Gemini): a reply that finishes
  // while the pointer rests on it kept saying "Still writing…".
  it("switches from 'Still writing…' to 'Save' when the reply finishes under a resting pointer", () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));

    const messageEl = document.createElement("div");
    messageEl.textContent = "Reply text";
    const rootEl = document.createElement("div");
    document.body.append(messageEl, rootEl);

    let streaming = true;
    const adapter = {
      codeBlockAt: () => null,
      messageAt: (el: Element) =>
        messageEl.contains(el)
          ? ({
              el: messageEl,
              contentEl: messageEl,
              role: "assistant",
              isStreaming: streaming,
              toMarkdown: () => "Reply text",
              codeBlocks: () => [],
            } satisfies ChatMessage)
          : null,
    } as unknown as SiteAdapter;

    const overlay = createSaveOverlay({
      rootEl,
      adapter,
      onSaveMessage: async () => {},
      onSaveCode: async () => {},
    });
    for (const [target, type, listener, options] of overlay.bindings) {
      target.addEventListener(type, listener, options);
    }
    const button = rootEl.querySelector("button")!;

    messageEl.dispatchEvent(new Event("pointermove", { bubbles: true, composed: true }));
    vi.advanceTimersByTime(1);
    expect(button.textContent).toBe("Still writing…");
    expect(button.disabled).toBe(true);

    streaming = false; // the reply finishes; the pointer doesn't move
    vi.advanceTimersByTime(600);
    expect(button.textContent).toBe("Save");
    expect(button.disabled).toBe(false);

    overlay.destroy();
  });
});
