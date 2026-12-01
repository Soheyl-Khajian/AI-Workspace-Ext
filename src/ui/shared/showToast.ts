// src/ui/shared/showToast.ts
// ------------------------------------------------------------
// TOAST NOTIFICATION
// ------------------------------------------------------------
//
// Responsibility:
// - display a brief auto-dismissing message in the floating UI
// - replace any currently active toast immediately
// - v0.13: an optional ACTION button (e.g. "Undo" after a save); a
//   toast with an action stays longer and is clickable, plain toasts
//   never block the page
// - stay clear of the window (smoke test 2026-12-01: the toast sat on
//   the window's bottom-right button, e.g. "Use all N items"); see
//   toastPlacement
//
// IMPORTANT:
// - NO state mutation outside this module
// - NO business logic
// - ONE active toast at a time
// ------------------------------------------------------------

import { getFloatingRoot } from "./floatingHost";

const TOAST_DURATION_MS = 4000; // owner's review (v0.13): 2 s was too short
const ACTION_TOAST_DURATION_MS = 8000;
// The window can open, move or resize while a toast shows; a cheap
// check this often keeps the toast clear of it (no layout work when
// nothing overlaps).
const PLACEMENT_CHECK_MS = 200;
const GAP = 8;
const GUTTER = 16;

export type Rect = { left: number; top: number; right: number; bottom: number };
/** Offsets from the viewport's right and bottom edges, as in CSS. */
export type ToastOffset = { right: number; bottom: number };

const overlaps = (a: Rect, b: Rect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * Where the toast goes so it doesn't cover the window. `toast` is its
 * default box (CSS: above the orb, right-aligned). Returns null to keep
 * the default: no window, or no overlap. Otherwise the first that fits:
 * left of the window (same height), above it, below it. Null too when
 * nothing fits; covering beats being pushed off screen.
 */
export function toastPlacement(
  toast: Rect,
  win: Rect | null,
  viewport: { width: number; height: number },
): ToastOffset | null {
  if (!win || !overlaps(toast, win)) return null;
  const width = toast.right - toast.left;
  const height = toast.bottom - toast.top;
  const defaultRight = viewport.width - toast.right;
  const defaultBottom = viewport.height - toast.bottom;
  if (win.left - GAP - width >= GUTTER) {
    return { right: viewport.width - win.left + GAP, bottom: defaultBottom };
  }
  if (win.top - GAP - height >= GUTTER) {
    return { right: defaultRight, bottom: viewport.height - win.top + GAP };
  }
  if (win.bottom + GAP + height <= viewport.height - GUTTER) {
    return { right: defaultRight, bottom: viewport.height - win.bottom - GAP - height };
  }
  return null;
}

const toRect = (r: DOMRect): Rect => ({
  left: r.left,
  top: r.top,
  right: r.right,
  bottom: r.bottom,
});

function placeToast(toastEl: HTMLElement, rootEl: HTMLElement): void {
  const win = rootEl.querySelector<HTMLElement>(".aiw-floating-panel");
  // Measure from the default spot, so a toast that moved aside comes
  // back when the window closes or moves away.
  toastEl.style.removeProperty("right");
  toastEl.style.removeProperty("bottom");
  if (!win) return;
  const place = toastPlacement(
    toRect(toastEl.getBoundingClientRect()),
    toRect(win.getBoundingClientRect()),
    { width: window.innerWidth, height: window.innerHeight },
  );
  if (!place) return;
  toastEl.style.right = `${place.right}px`;
  toastEl.style.bottom = `${place.bottom}px`;
}

export type ToastAction = { label: string; run: () => void };

// ------------------------------------------------------------
// MODULE STATE
// ------------------------------------------------------------
//
// Tracks the currently visible toast and its scheduled removal.
// Kept at module level so any new call can clean up the previous one.
// ------------------------------------------------------------

let activeToastEl: HTMLElement | null = null;
let activeTimeoutId: ReturnType<typeof setTimeout> | null = null;
let activePlacementId: ReturnType<typeof setInterval> | null = null;

function stopPlacement(): void {
  if (activePlacementId !== null) {
    clearInterval(activePlacementId);
    activePlacementId = null;
  }
}

// ------------------------------------------------------------
// PUBLIC API
// ------------------------------------------------------------

export function showToast(message: string, action?: ToastAction): void {
  // Looked up through the shadow host: document.getElementById
  // cannot see inside the shadow root.
  const rootEl = getFloatingRoot();
  if (!rootEl) return;

  // Remove existing toast immediately if one is still showing.
  if (activeToastEl !== null) {
    activeToastEl.remove();
    activeToastEl = null;
  }

  if (activeTimeoutId !== null) {
    clearTimeout(activeTimeoutId);
    activeTimeoutId = null;
  }
  stopPlacement();

  // Build and mount new toast.
  const toastEl = document.createElement("div");
  toastEl.className = action ? "aiw-toast aiw-toast--action" : "aiw-toast";
  toastEl.setAttribute("role", "status");
  const textEl = document.createElement("span");
  textEl.className = "aiw-toast__text";
  textEl.textContent = message;
  toastEl.append(textEl);
  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "aiw-toast__action";
    button.textContent = action.label;
    button.addEventListener("click", () => {
      toastEl.remove();
      if (activeToastEl === toastEl) {
        activeToastEl = null;
        stopPlacement();
      }
      action.run();
    });
    toastEl.append(button);
  }

  rootEl.append(toastEl);
  activeToastEl = toastEl;
  placeToast(toastEl, rootEl);
  activePlacementId = setInterval(() => placeToast(toastEl, rootEl), PLACEMENT_CHECK_MS);

  // Schedule auto-dismiss.
  activeTimeoutId = setTimeout(() => {
    toastEl.remove();
    activeToastEl = null;
    activeTimeoutId = null;
    stopPlacement();
  }, action ? ACTION_TOAST_DURATION_MS : TOAST_DURATION_MS);
}
