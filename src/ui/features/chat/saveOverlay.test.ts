// src/ui/features/chat/saveOverlay.test.ts
/** @vitest-environment jsdom */
// Placement and target rules of the hover save button. jsdom has no
// layout, so geometry is tested through the pure placement functions;
// the live pointer behaviour is checked in Chrome.

import { afterEach, describe, expect, it, vi } from "vitest";
import gemini from "../../../sites/gemini/__fixtures__/complete.html?raw";
import { createAdapter } from "../../../sites/createAdapter";
import { geminiConfig } from "../../../sites/gemini/selectors";
import type { ChatMessage, SiteAdapter } from "../../../sites/types";
import {
  boxPosition,
  createSaveOverlay,
  hoveredBlock,
  overlayTargetFor,
  textPosition,
} from "./saveOverlay";

const size = { width: 60, height: 28 };
const viewport = { width: 1200, height: 800 };

describe("textPosition", () => {
  // A three-line paragraph whose last line is short.
  const lines = [
    { top: 300, bottom: 324, left: 400, right: 900 },
    { top: 324, bottom: 348, left: 400, right: 905 },
    { top: 348, bottom: 372, left: 400, right: 560 },
  ];

  it("sits just right of the text edge, on the line under the pointer", () => {
    expect(textPosition(lines, 330, size, viewport)).toEqual({ top: 322, left: 911 });
    expect(textPosition(lines, 360, size, viewport)).toEqual({ top: 346, left: 911 });
  });

  it("is right after the text for a one-line block", () => {
    expect(textPosition([lines[2]], 360, size, viewport)).toEqual({ top: 346, left: 566 });
  });

  it("uses the nearest line when the pointer is between lines or beside the block", () => {
    expect(textPosition(lines, 290, size, viewport)?.top).toBe(298);
  });

  it("tucks inside the edge when there's no room on the right", () => {
    const wide = [{ top: 300, bottom: 324, left: 400, right: 1180 }];
    expect(textPosition(wide, 310, size, viewport)).toEqual({ top: 298, left: 1112 });
  });

  it("hides when the line is off screen, or there is no text", () => {
    expect(textPosition([{ top: -40, bottom: -16, left: 0, right: 100 }], -20, size, viewport)).toBeNull();
    expect(textPosition([], 0, size, viewport)).toBeNull();
  });
});

describe("boxPosition", () => {
  it("sits inside the box's bottom-right corner", () => {
    expect(boxPosition({ top: 100, bottom: 400, left: 200, right: 900 }, size, viewport)).toEqual({
      top: 364,
      left: 832,
    });
  });

  it("stays at the bottom of the screen while the box continues below it", () => {
    expect(
      boxPosition({ top: 100, bottom: 2000, left: 200, right: 900 }, size, viewport)?.top,
    ).toBe(756);
  });

  it("never rises above the box's top", () => {
    expect(boxPosition({ top: 100, bottom: 120, left: 200, right: 900 }, size, viewport)?.top).toBe(
      108,
    );
  });
});

describe("hoveredBlock", () => {
  it("is the paragraph, list item or table under the pointer, inside the message", () => {
    document.body.innerHTML = `
      <div id="content"><p id="p">Text <b id="b">bold</b></p>
        <ul><li id="li">Item</li></ul><table id="t"><tr><td id="td">x</td></tr></table>
        <span id="loose">no block</span></div>`;
    const content = document.querySelector("#content")!;
    expect(hoveredBlock(document.querySelector("#b")!, content).id).toBe("p");
    expect(hoveredBlock(document.querySelector("#li")!, content).id).toBe("li");
    expect(hoveredBlock(document.querySelector("#td")!, content).id).toBe("t");
    expect(hoveredBlock(document.querySelector("#loose")!, content).id).toBe("content");
  });
});

describe("overlayTargetFor", () => {
  it("prefers the code block, else the hovered block of the message", () => {
    const parsed = new DOMParser().parseFromString(gemini, "text/html");
    document.replaceChild(document.adoptNode(parsed.documentElement), document.documentElement);
    const adapter = createAdapter(geminiConfig);

    const inCode = document.querySelector("code-block pre")!;
    expect(overlayTargetFor(adapter, inCode)).toMatchObject({ kind: "code", placement: "box" });

    const paragraph = document.querySelector("model-response p")!;
    expect(overlayTargetFor(adapter, paragraph)).toMatchObject({
      kind: "message",
      placement: "text",
      anchor: paragraph,
    });

    const cell = document.querySelector("model-response td")!;
    expect(overlayTargetFor(adapter, cell)).toMatchObject({ placement: "box" });

    expect(overlayTargetFor(adapter, document.querySelector("rich-textarea")!)).toBeNull();
  });
});

describe("createSaveOverlay", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  function setup(
    isStreaming: (el: Element) => boolean,
    targetName?: () => string | null,
    picker?: Pick<
      Parameters<typeof createSaveOverlay>[0],
      "targets" | "onChooseTarget" | "onSaveMessage" | "onNewProject"
    >,
  ) {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));

    const first = document.createElement("div");
    first.textContent = "First reply";
    first.dataset.msg = "";
    const second = document.createElement("div");
    second.textContent = "Second reply";
    second.dataset.msg = "";
    const rootEl = document.createElement("div");
    document.body.append(first, second, rootEl);

    const messageOf = (el: Element): ChatMessage | null => {
      // Like a real adapter: messages are found by their marker.
      const owner = el.closest("[data-msg]");
      return owner
        ? {
            el: owner,
            contentEl: owner,
            role: "assistant",
            isStreaming: isStreaming(owner),
            toMarkdown: () => owner.textContent ?? "",
            codeBlocks: () => [],
          }
        : null;
    };
    const messageAt = vi.fn(messageOf);
    const adapter = { codeBlockAt: () => null, messageAt } as unknown as SiteAdapter;

    const overlay = createSaveOverlay({
      rootEl,
      adapter,
      onSaveMessage: async () => {},
      onSaveCode: async () => {},
      targetName,
      ...picker,
    });
    for (const [target, type, listener, options] of overlay.bindings) {
      target.addEventListener(type, listener, options);
    }
    const hover = (el: Element) => {
      el.dispatchEvent(new Event("pointermove", { bubbles: true, composed: true }));
      vi.advanceTimersByTime(1);
    };
    return { first, second, overlay, hover, messageAt, button: rootEl.querySelector("button")! };
  }

  // v0.13: the button says where the save goes, and follows changes.
  it("names the project the save goes into", () => {
    let name: string | null = "Website redesign";
    const { first, hover, button } = setup(() => false, () => name);
    hover(first);
    expect(button.textContent).toBe("Save to Website redesign");
    name = "Inbox";
    hover(first);
    expect(button.textContent).toBe("Save to Inbox");
  });

  // v0.13: the ▾ picker saves into another project in one click.
  it("offers ▾: pick a project, it becomes current and the message is saved", async () => {
    let currentName = "Inbox";
    const onSaveMessage = vi.fn(async () => {});
    const onChooseTarget = vi.fn((id: string) => {
      currentName = id === "p2" ? "Thesis" : "Inbox";
    });
    const { first, hover } = setup(() => false, () => currentName, {
      targets: () => [
        { id: "p1", name: "Inbox", current: true },
        { id: "p2", name: "Thesis", current: false },
      ],
      onChooseTarget,
      onSaveMessage,
    });
    hover(first);
    const more = document.querySelector<HTMLButtonElement>(".aiw-save-overlay-more")!;
    more.click(); // (jsdom has no layout, so placement isn't checked here)
    const options = Array.from(
      document.querySelectorAll<HTMLButtonElement>(".aiw-save-picker__option"),
    );
    expect(options.map((o) => o.textContent)).toEqual(["Inbox", "Thesis"]);
    expect(options[0].dataset.current).toBe("true");
    options[1].click();
    await Promise.resolve();
    expect(onChooseTarget).toHaveBeenCalledWith("p2");
    expect(onSaveMessage).toHaveBeenCalledOnce();
    expect(document.querySelector<HTMLElement>(".aiw-save-picker")!.hidden).toBe(true);
  });

  it("the picker's New project… opens the Projects panel instead of saving", () => {
    const onNewProject = vi.fn();
    const onSaveMessage = vi.fn(async () => {});
    const { first, hover } = setup(() => false, () => "Inbox", {
      targets: () => [{ id: "p1", name: "Inbox", current: true }],
      onChooseTarget: vi.fn(),
      onSaveMessage,
      onNewProject,
    } as never);
    hover(first);
    document.querySelector<HTMLButtonElement>(".aiw-save-overlay-more")!.click();
    document.querySelector<HTMLButtonElement>(".aiw-save-picker__new")!.click();
    expect(onNewProject).toHaveBeenCalledOnce();
    expect(onSaveMessage).not.toHaveBeenCalled();
  });

  it("has no ▾ without targets", () => {
    const { first, hover } = setup(() => false);
    hover(first);
    expect(document.querySelector(".aiw-save-overlay-more")).toBeNull();
  });

  // Regression (found in live Chrome on Gemini): a reply that finishes
  // while the pointer rests on it kept saying "Still writing…".
  it("switches from 'Still writing…' to 'Save' when the reply finishes under a resting pointer", () => {
    let streaming = true;
    const { first, hover, button, overlay } = setup(() => streaming);

    hover(first);
    expect(button.textContent).toBe("Still writing…");
    expect(button.disabled).toBe(true);

    streaming = false; // the reply finishes; the pointer doesn't move
    vi.advanceTimersByTime(600);
    expect(button.textContent).toBe("Save");
    expect(button.disabled).toBe(false);
    overlay.destroy();
  });

  // Regression (found live on Gemini while fixing v0.10.1): when a
  // reply finishes, the site REPLACES its paragraph elements. The
  // button held on to the detached one and vanished under a resting
  // pointer. It must re-check what is under the pointer instead.
  it("survives the site replacing the hovered element under a resting pointer", () => {
    let streaming = true;
    const { first, hover, button, overlay, messageAt } = setup(() => streaming);
    let underPointer: Element = first;
    vi.stubGlobal("document", Object.assign(document, { elementFromPoint: () => underPointer }));

    hover(first);
    expect(button.textContent).toBe("Still writing…");

    // The reply finishes and the site swaps in a new element.
    const replacement = first.cloneNode(true) as HTMLElement;
    first.replaceWith(replacement);
    underPointer = replacement;
    streaming = false;
    vi.advanceTimersByTime(600);

    expect(button.textContent).toBe("Save");
    // It looked at the NEW element, not the detached one it remembered.
    expect(messageAt.mock.calls.at(-1)?.[0]).toBe(replacement);
    overlay.destroy();
    delete (document as { elementFromPoint?: unknown }).elementFromPoint;
  });

  // Regression (owner's report on ChatGPT/Claude, v0.10): after
  // scrolling with the button visible, it froze until a page reload.
  it("keeps following the pointer after a scroll", () => {
    const { first, second, hover, button, overlay } = setup((el) => el === first);

    hover(first);
    expect(button.textContent).toBe("Still writing…");

    window.dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(20);

    hover(second);
    expect(button.textContent).toBe("Save");
    overlay.destroy();
  });
});
