// src/ui/features/chat/saveOverlay.ts
// ------------------------------------------------------------
// HOVER SAVE BUTTON (OVER CHAT MESSAGES AND CODE BLOCKS)
// ------------------------------------------------------------
//
// Responsibility:
// - show one small "Save" / "Save code" button beside whatever chat
//   message or code block the pointer is over, and run the matching
//   save when it's clicked
//
// Why an overlay and not buttons inside each message:
// - the chat sites are React/Angular apps that own their DOM; nodes
//   we inserted into it would be wiped on re-render, and could break
//   it. The button lives in OUR shadow root (position: fixed) and is
//   only positioned next to the message. The page is never modified.
//
// Placement (v0.10.1), always beside what's under the pointer:
// - text: beside the LINE UNDER THE POINTER in the hovered paragraph /
//   list item / heading, just right of that block's text edge,
//   measured from the browser's own line boxes, so it's next to the
//   words whatever the site's layout (and never behind a site's
//   floating bars: you can't point at a covered line)
// - code blocks and tables: inside their bottom-right corner, clear
//   of the sites' own buttons along the top
// (v0.10 anchored to the whole message's box, which on ChatGPT and
// Claude could be taller than the screen and on Gemini as wide as the
// page, so the button ended up far from the text.)
//
// IMPORTANT:
// - contributes EventBinding[] (document pointermove + scroll), so
//   the composition root registers and tears them down symmetrically
// - one requestAnimationFrame per burst of pointer events: hover
//   hit-testing never runs more than once per frame
// ------------------------------------------------------------

import type { EventBinding } from "../../core/eventBindings";
import { asListener } from "../../core/eventBindings";
import type { ChatCodeBlock, ChatMessage, SiteAdapter } from "../../../sites/types";
import { createIconElement } from "../../shared/icons";

const HIDE_DELAY_MS = 350;
const STREAMING_RECHECK_MS = 500;
const GAP_PX = 6;
const EDGE_PX = 8;

// Text blocks the button can sit beside. The button follows the block
// under the pointer, so it appears next to the text you're reading,
// not at the corner of a message box that may be taller than the
// screen or as wide as the page.
const TEXT_BLOCKS = "p, li, h1, h2, h3, h4, h5, h6, blockquote, dt, dd";
// Boxes the button goes INSIDE (bottom-right): code blocks and tables
// have the sites' own buttons along their top edge.
const BOX_BLOCKS = "table";

export type OverlayTarget =
  | {
      kind: "message";
      /** What the button sits beside: the hovered block in the message. */
      anchor: Element;
      placement: "text" | "box";
      message: ChatMessage;
    }
  | {
      kind: "code";
      anchor: Element;
      placement: "box";
      message: ChatMessage;
      block: ChatCodeBlock;
    };

/** The text block or table under `el`, inside `content`; else `content`. */
export function hoveredBlock(el: Element, content: Element): Element {
  const block = el.closest(`${TEXT_BLOCKS}, ${BOX_BLOCKS}`);
  return block && content.contains(block) ? block : content;
}

/** What the button should belong to for a hovered element, if anything. */
export function overlayTargetFor(
  adapter: SiteAdapter,
  el: Element,
): OverlayTarget | null {
  const code = adapter.codeBlockAt(el);
  if (code) {
    return {
      kind: "code",
      anchor: code.block.el,
      placement: "box",
      message: code.message,
      block: code.block,
    };
  }
  const message = adapter.messageAt(el);
  if (!message) return null;
  const anchor = hoveredBlock(el, message.contentEl);
  return {
    kind: "message",
    anchor,
    placement: anchor.matches(BOX_BLOCKS) ? "box" : "text",
    message,
  };
}

export type Rect = { top: number; right: number; bottom: number; left: number };
type Size = { width: number; height: number };

/**
 * The lines of text inside `el`, top to bottom, from the browser's own
 * line boxes (Range.getClientRects), so they're right however the site
 * lays text out. Empty when `el` renders no text.
 */
export function linesOf(el: Element): Rect[] {
  const doc = el.ownerDocument;
  const range = doc.createRange();
  // Absent in layout-less environments (jsdom); every browser has it.
  if (typeof range.getClientRects !== "function") return [];
  // Measure TEXT NODES only. A range over the whole element would also
  // return the boxes of child elements (e.g. a <p> inside an <li>),
  // each as tall as several lines, which skews the line positions.
  const found: DOMRect[] = [];
  const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    range.selectNodeContents(node);
    found.push(...Array.from(range.getClientRects()));
  }
  const rects = found
    .filter((r) => r.width > 1 && r.height > 1)
    .sort((a, b) => a.bottom - b.bottom);
  // Fragments of one line (bold, links, inline code) share a bottom.
  const lines: Rect[] = [];
  for (const r of rects) {
    const line = lines.at(-1);
    if (line && Math.abs(line.bottom - r.bottom) <= 2) {
      line.top = Math.min(line.top, r.top);
      line.left = Math.min(line.left, r.left);
      line.right = Math.max(line.right, r.right);
    } else {
      lines.push({ top: r.top, bottom: r.bottom, left: r.left, right: r.right });
    }
  }
  return lines;
}

const onScreen = (rect: Rect, viewport: Size) =>
  rect.bottom > EDGE_PX && rect.top < viewport.height - EDGE_PX;

/**
 * Beside the line under the pointer: just right of the block's text
 * edge (its longest line), vertically centred on that line. For a
 * one-line block that's right after the text; for a long paragraph,
 * in the margin next to the exact line being pointed at. A line the
 * pointer is on is never hidden behind a site's floating bars.
 * When there's no room on the right, it sits just inside the edge.
 */
export function textPosition(
  lines: Rect[],
  pointerY: number,
  size: Size,
  viewport: Size,
): { top: number; left: number } | null {
  if (lines.length === 0) return null;
  const line =
    lines.find((l) => pointerY >= l.top && pointerY <= l.bottom) ??
    lines.reduce((best, l) =>
      Math.abs((l.top + l.bottom) / 2 - pointerY) <
      Math.abs((best.top + best.bottom) / 2 - pointerY)
        ? l
        : best,
    );
  if (!onScreen(line, viewport)) return null;
  const textRight = Math.max(...lines.map((l) => l.right));
  const outside = textRight + GAP_PX;
  const left =
    outside + size.width <= viewport.width - EDGE_PX
      ? outside
      : textRight - size.width - EDGE_PX;
  return { top: line.top + (line.bottom - line.top - size.height) / 2, left };
}

/**
 * Inside the bottom-right corner of a box (code block, table), clear of
 * the sites' own buttons along the top. While the box's bottom is below
 * the screen, the button stays at the bottom of the screen.
 */
export function boxPosition(
  box: Rect,
  size: Size,
  viewport: Size,
): { top: number; left: number } | null {
  if (!onScreen(box, viewport)) return null;
  const bottom = Math.min(box.bottom, viewport.height - EDGE_PX);
  return {
    top: Math.max(box.top + EDGE_PX, bottom - size.height - EDGE_PX),
    left: box.right - size.width - EDGE_PX,
  };
}

export type SaveOverlayDependencies = {
  rootEl: HTMLElement;
  adapter: SiteAdapter;
  onSaveMessage: (message: ChatMessage) => Promise<void>;
  onSaveCode: (message: ChatMessage, block: ChatCodeBlock) => Promise<void>;
  /** v0.13: the project a save goes into, shown on the button. */
  targetName?: () => string | null;
  /** v0.13: the ▾ picker: projects to save into, and choosing one
      (makes it current). Without these there is no ▾. */
  targets?: () => { id: string; name: string; current: boolean }[];
  onChooseTarget?: (projectId: string) => void;
  /** v0.13: the picker's "New project…" (opens the Projects panel). */
  onNewProject?: () => void;
};

export function createSaveOverlay(deps: SaveOverlayDependencies): {
  bindings: EventBinding[];
  destroy: () => void;
} {
  const button = deps.rootEl.ownerDocument.createElement("button");
  button.type = "button";
  button.className = "aiw-save-overlay";
  button.hidden = true;
  deps.rootEl.append(button);

  // v0.13: a chevron beside the pill: save into another project in one go.
  const hasPicker = deps.targets !== undefined && deps.onChooseTarget !== undefined;
  const doc = deps.rootEl.ownerDocument;
  const more = doc.createElement("button");
  more.type = "button";
  more.className = "aiw-save-overlay aiw-save-overlay-more";
  more.setAttribute("aria-label", "Save to another project");
  more.title = "Save to another project";
  // Our line icon, not a text glyph (icon rule, v0.13).
  more.append(createIconElement("chevronDown", 14));
  more.hidden = true;
  const picker = doc.createElement("div");
  picker.className = "aiw-save-picker";
  picker.setAttribute("role", "menu");
  picker.hidden = true;
  if (hasPicker) {
    button.classList.add("aiw-save-overlay--split");
    deps.rootEl.append(more, picker);
  }
  const ours = (el: Element | null) =>
    el === button || el === more || (el !== null && picker.contains(el));

  let current: OverlayTarget | null = null;
  let lastPointerTarget: Element | null = null;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let frame: number | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let refreshTimer: ReturnType<typeof setTimeout> | null = null;
  let busy = false;

  function cancelHide(): void {
    if (hideTimer !== null) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function hide(): void {
    cancelHide();
    if (refreshTimer !== null) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    current = null;
    button.hidden = true;
    more.hidden = true;
    picker.hidden = true;
  }

  function scheduleHide(): void {
    // An open picker stays until a choice, or until the pointer has
    // left our controls for long enough (see handlePointerMove).
    if (hideTimer !== null || current === null) return;
    hideTimer = setTimeout(hide, HIDE_DELAY_MS);
  }

  function place(): void {
    if (!current) return;
    if (!current.anchor.isConnected) {
      // Re-rendered under us (streaming, edits): look again at what's
      // under the pointer instead of disappearing.
      if (frame === null) frame = requestAnimationFrame(evaluate);
      return;
    }
    // Measure the button as it will render (its label decides its
    // width). Unhiding and positioning happen in the same task, so
    // nothing is painted in between.
    button.hidden = false;
    if (hasPicker) more.hidden = button.disabled;
    const moreWidth = hasPicker && !more.hidden ? more.offsetWidth || 24 : 0;
    const size = {
      width: (button.offsetWidth || 72) + moreWidth,
      height: button.offsetHeight || 28,
    };
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const box = current.anchor.getBoundingClientRect();
    let position: { top: number; left: number } | null;
    if (current.placement === "box") {
      position = boxPosition(box, size, viewport);
    } else {
      const lines = linesOf(current.anchor);
      position = textPosition(lines.length > 0 ? lines : [box], lastPointerY, size, viewport);
    }
    if (!position) {
      button.hidden = true;
      more.hidden = true;
      return;
    }
    button.style.top = `${position.top}px`;
    button.style.left = `${position.left}px`;
    if (moreWidth > 0) {
      more.style.top = `${position.top}px`;
      more.style.left = `${position.left + (button.offsetWidth || 72)}px`;
      picker.style.top = `${position.top + size.height + 4}px`;
      picker.style.left = `${position.left}px`;
    }
  }

  function show(target: OverlayTarget): void {
    cancelHide();
    // A different message: an open picker belonged to the old one.
    if (current !== null && current.anchor !== target.anchor) picker.hidden = true;
    current = target;
    // Relabel on EVERY evaluation, not only when the target changes:
    // the same message flips from streaming to finished in place.
    if (!busy) {
      const streaming = target.message.isStreaming;
      const into = deps.targetName?.() ?? null;
      const verb = target.kind === "code" ? "Save code" : "Save";
      button.textContent = streaming ? "Still writing…" : into ? `${verb} to ${into}` : verb;
      button.disabled = streaming;
      button.title = streaming
        ? "Wait until the reply is finished"
        : target.kind === "code"
          ? "Save this code block to your workspace"
          : "Save this message to your workspace";
    }
    place();
    // A reply can finish while the pointer rests on it, with no
    // pointermove to trigger a re-check: poll until it's done.
    if (refreshTimer !== null) clearTimeout(refreshTimer);
    refreshTimer = target.message.isStreaming
      ? setTimeout(() => {
          refreshTimer = null;
          if (current && frame === null) frame = requestAnimationFrame(evaluate);
        }, STREAMING_RECHECK_MS)
      : null;
  }

  /**
   * The page element under the pointer RIGHT NOW. Chat sites replace
   * message elements while they stream and re-render, so a remembered
   * element can be detached from the page; asking the browser what is
   * at the pointer's position survives that. Falls back to the last
   * event target where elementFromPoint is unavailable (jsdom).
   */
  function elementUnderPointer(): Element | null {
    if (typeof document.elementFromPoint === "function") {
      return document.elementFromPoint(lastPointerX, lastPointerY);
    }
    return lastPointerTarget?.isConnected ? lastPointerTarget : null;
  }

  function evaluate(): void {
    frame = null;
    const el = elementUnderPointer();
    // Our own UI reads as the shadow host at document level; look
    // inside it. On the button: keep it. Anywhere else in our UI
    // (the orb, its panels): this isn't a chat message.
    const shadow = deps.rootEl.getRootNode();
    if (el && shadow instanceof ShadowRoot && el === shadow.host) {
      if (ours(shadow.elementFromPoint(lastPointerX, lastPointerY))) return;
      scheduleHide();
      return;
    }
    if (!el || deps.rootEl.contains(el)) {
      scheduleHide();
      return;
    }
    try {
      const target = overlayTargetFor(deps.adapter, el);
      if (target) show(target);
      else scheduleHide();
    } catch (error) {
      // A broken selector must disable the button, never the page.
      console.warn("[AIW] Save button disabled on this page:", error);
      hide();
    }
  }

  function handlePointerMove(event: PointerEvent): void {
    const path = event.composedPath();
    if (path.includes(button) || path.includes(more) || path.includes(picker)) {
      cancelHide();
      return;
    }
    const target = event.target;
    if (!(target instanceof Element) || deps.rootEl.contains(target)) return;
    // Our own UI sits in a shadow root; at document level its events
    // arrive retargeted to the host, which isn't a chat element.
    lastPointerTarget = target;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    if (frame === null) frame = requestAnimationFrame(evaluate);
  }

  function handleScroll(): void {
    // The frame MUST be released when it runs. Scheduling `place`
    // directly left `frame` set forever after the first scroll, so
    // every later hover thought a check was already pending and the
    // button froze until the page was reloaded.
    if (current && frame === null) {
      frame = requestAnimationFrame(() => {
        frame = null;
        place();
      });
    }
  }

  async function handleClick(): Promise<void> {
    const target = current;
    if (!target || busy || target.message.isStreaming) return;
    busy = true;
    button.disabled = true;
    try {
      if (target.kind === "code") await deps.onSaveCode(target.message, target.block);
      else await deps.onSaveMessage(target.message);
      button.textContent = "Saved ✓";
      // A success state, not the greyed "unavailable" look disabled
      // buttons get (see panels/overlay.css).
      button.dataset.state = "saved";
    } finally {
      setTimeout(() => {
        busy = false;
        button.disabled = false;
        delete button.dataset.state;
        hide();
      }, 900);
    }
  }

  button.addEventListener("click", () => void handleClick());

  function openPicker(): void {
    if (!deps.targets || busy) return;
    picker.textContent = "";
    for (const target of deps.targets()) {
      const option = doc.createElement("button");
      option.type = "button";
      option.className = "aiw-save-picker__option";
      option.setAttribute("role", "menuitem");
      option.textContent = target.name;
      if (target.current) option.dataset.current = "true";
      option.addEventListener("click", () => {
        picker.hidden = true;
        deps.onChooseTarget?.(target.id);
        void handleClick();
      });
      picker.append(option);
    }
    if (picker.childElementCount === 0) {
      const empty = doc.createElement("div");
      empty.className = "aiw-save-picker__empty";
      empty.textContent = "No projects yet: saves go to the Inbox";
      picker.append(empty);
    }
    if (deps.onNewProject) {
      const create = doc.createElement("button");
      create.type = "button";
      create.className = "aiw-save-picker__option aiw-save-picker__new";
      create.setAttribute("role", "menuitem");
      create.textContent = "New project…";
      create.addEventListener("click", () => {
        hide();
        deps.onNewProject?.();
      });
      picker.append(create);
    }
    picker.hidden = false;
  }

  more.addEventListener("click", () => {
    if (picker.hidden) openPicker();
    else picker.hidden = true;
  });

  const bindings: EventBinding[] = [
    [document, "pointermove", asListener(handlePointerMove), { passive: true }],
    // Capture: chat sites scroll an inner container, and scroll
    // events don't bubble.
    [window, "scroll", handleScroll, { capture: true, passive: true }],
  ];

  return {
    bindings,
    destroy() {
      hide();
      if (frame !== null) cancelAnimationFrame(frame);
      button.remove();
      more.remove();
      picker.remove();
    },
  };
}
