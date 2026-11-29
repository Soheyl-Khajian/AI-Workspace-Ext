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
// Placement:
// - just OUTSIDE the target's top-right corner, so it never covers
//   the site's own buttons (Copy code etc.); inside the corner only
//   when there's no room on the right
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

const HIDE_DELAY_MS = 350;
const STREAMING_RECHECK_MS = 500;
const GAP_PX = 6;
const EDGE_PX = 8;

export type OverlayTarget =
  | { kind: "message"; anchor: Element; message: ChatMessage }
  | { kind: "code"; anchor: Element; message: ChatMessage; block: ChatCodeBlock };

/** What the button should belong to for a hovered element, if anything. */
export function overlayTargetFor(
  adapter: SiteAdapter,
  el: Element,
): OverlayTarget | null {
  const code = adapter.codeBlockAt(el);
  if (code) {
    return { kind: "code", anchor: code.block.el, message: code.message, block: code.block };
  }
  const message = adapter.messageAt(el);
  // Anchor to the TEXT, not the message wrapper: Gemini's wrapper
  // spans the whole page width, which would park the button far
  // from what it saves.
  return message ? { kind: "message", anchor: message.contentEl, message } : null;
}

type Box = { top: number; right: number; bottom: number };

/**
 * Where to put a button of `size` next to `rect`, inside a viewport of
 * `viewport`. null when the target's top area is scrolled out of view.
 */
export function overlayPosition(
  rect: Box,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
): { top: number; left: number } | null {
  if (rect.bottom < EDGE_PX + size.height || rect.top > viewport.height - EDGE_PX) {
    return null;
  }
  const outside = rect.right + GAP_PX;
  const left =
    outside + size.width <= viewport.width - EDGE_PX
      ? outside
      : rect.right - size.width - EDGE_PX;
  // Stick to the top of the viewport while a tall message is scrolled
  // part-way past it.
  const top = Math.min(Math.max(rect.top, EDGE_PX), rect.bottom - size.height);
  return { top, left };
}

export type SaveOverlayDependencies = {
  rootEl: HTMLElement;
  adapter: SiteAdapter;
  onSaveMessage: (message: ChatMessage) => Promise<void>;
  onSaveCode: (message: ChatMessage, block: ChatCodeBlock) => Promise<void>;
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

  let current: OverlayTarget | null = null;
  let lastPointerTarget: Element | null = null;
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
  }

  function scheduleHide(): void {
    if (hideTimer !== null || current === null) return;
    hideTimer = setTimeout(hide, HIDE_DELAY_MS);
  }

  function place(): void {
    if (!current) return;
    if (!current.anchor.isConnected) {
      hide();
      return;
    }
    const position = overlayPosition(
      current.anchor.getBoundingClientRect(),
      { width: button.offsetWidth || 72, height: button.offsetHeight || 28 },
      { width: window.innerWidth, height: window.innerHeight },
    );
    if (!position) {
      button.hidden = true;
      return;
    }
    button.style.top = `${position.top}px`;
    button.style.left = `${position.left}px`;
    button.hidden = false;
  }

  function show(target: OverlayTarget): void {
    cancelHide();
    current = target;
    // Relabel on EVERY evaluation, not only when the target changes:
    // the same message flips from streaming to finished in place.
    if (!busy) {
      const streaming = target.message.isStreaming;
      button.textContent = streaming
        ? "Still writing…"
        : target.kind === "code"
          ? "Save code"
          : "Save";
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

  function evaluate(): void {
    frame = null;
    const el = lastPointerTarget;
    if (!el) return;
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
    if (event.composedPath().includes(button)) {
      cancelHide();
      return;
    }
    const target = event.target;
    if (!(target instanceof Element) || deps.rootEl.contains(target)) return;
    // Our own UI sits in a shadow root; at document level its events
    // arrive retargeted to the host, which isn't a chat element.
    lastPointerTarget = target;
    if (frame === null) frame = requestAnimationFrame(evaluate);
  }

  function handleScroll(): void {
    if (current && frame === null) frame = requestAnimationFrame(place);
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
    } finally {
      setTimeout(() => {
        busy = false;
        button.disabled = false;
        hide();
      }, 900);
    }
  }

  button.addEventListener("click", () => void handleClick());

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
    },
  };
}
