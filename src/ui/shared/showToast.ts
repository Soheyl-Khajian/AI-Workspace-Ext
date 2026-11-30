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
//
// IMPORTANT:
// - NO state mutation outside this module
// - NO business logic
// - ONE active toast at a time
// ------------------------------------------------------------

import { getFloatingRoot } from "./floatingHost";

const TOAST_DURATION_MS = 4000; // owner's review (v0.13): 2 s was too short
const ACTION_TOAST_DURATION_MS = 8000;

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
      if (activeToastEl === toastEl) activeToastEl = null;
      action.run();
    });
    toastEl.append(button);
  }

  rootEl.append(toastEl);
  activeToastEl = toastEl;

  // Schedule auto-dismiss.
  activeTimeoutId = setTimeout(() => {
    toastEl.remove();
    activeToastEl = null;
    activeTimeoutId = null;
  }, action ? ACTION_TOAST_DURATION_MS : TOAST_DURATION_MS);
}
