// src/ui/core/keyboardHandlers.ts
// ------------------------------------------------------------
// KEYBOARD (v0.12): SHORTCUTS AND ESCAPE
// ------------------------------------------------------------
//
// Responsibility:
// - the floating UI's keyboard behaviour, contributed to the
//   composition root as EventBinding[] (registered and torn down
//   symmetrically, like orbHandlers)
//   - SHORTCUT_EVENT "toggle-orb": open / close the WINDOW (v0.13),
//     reopening it on the view it last showed
//   - SHORTCUT_EVENT "insert-pack": deps.insertLastPack()
//   - Escape closes the open row menu, else the orb's menu, else the
//     window (v0.13: the menu and the window are independent).
//     Two paths (v0.12.1; v0.12 only had the first, and clicking a
//     panel never moved focus into it, so Escape almost never
//     reached us):
//     1. pressed INSIDE our UI: handled on our root, AFTER the panels,
//        so a panel that uses Escape itself (search clearing, rename
//        cancelling) stops it first
//     2. pressed in the page WHILE our UI is open: handled first, on
//        the window, unless the focus is in a text field (Escape in
//        the site's prompt box stays the site's); when we act, the
//        site doesn't also get it
//     Never during an inline edit.
//
// IMPORTANT:
// - core module: feature knowledge is injected, as in orbHandlers
// ------------------------------------------------------------

import type { EventBinding } from "./eventBindings";
import { asListener } from "./eventBindings";
import {
  closePanel,
  collapseOrb,
  getActivePanel,
  getLastPanel,
  isOrbExpanded,
  openPanel,
} from "./floatingUiState";
import type { OrbPanelId } from "./types";
import { SHORTCUT_EVENT } from "./workspaceEvents";

function isTextField(target: EventTarget | undefined): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

export type KeyboardDependencies = {
  rootEl: HTMLElement;
  requestRender: () => void;
  hasActiveInlineEdit: () => boolean;
  hasOpenRowMenu: () => boolean;
  closeAllRowMenus: () => void;
  insertLastPack: () => void;
  /** Alt+Shift+C (v0.14): open Compare with the prompt box's text. */
  openCompare: () => void;
  /** The view Alt+Shift+O opens when the window hasn't been open yet. */
  defaultPanel: () => OrbPanelId;
};

export function createKeyboardHandlers(deps: KeyboardDependencies): EventBinding[] {
  function handleShortcut(event: Event): void {
    const command = (event as CustomEvent<string>).detail;
    if (command === "toggle-orb") {
      deps.closeAllRowMenus();
      if (getActivePanel() !== null) closePanel();
      else openPanel(getLastPanel() ?? deps.defaultPanel());
      deps.requestRender();
    } else if (command === "insert-pack") {
      deps.insertLastPack();
    } else if (command === "ask-all") {
      deps.openCompare();
    }
  }

  /** Close one layer. Returns false when nothing was open. */
  function closeOneLayer(): boolean {
    if (deps.hasActiveInlineEdit()) return false;
    if (deps.hasOpenRowMenu()) deps.closeAllRowMenus();
    else if (isOrbExpanded()) collapseOrb();
    else if (getActivePanel() !== null) closePanel();
    else return false;
    deps.requestRender();
    return true;
  }

  // Path 1: from inside our UI (bubble phase on our root).
  function handleEscapeInside(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    if (closeOneLayer()) event.stopPropagation();
  }

  // Path 2: from the page while our UI is open (window, capture phase).
  function handleEscapeFromPage(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    if (event.composedPath().includes(deps.rootEl)) return; // path 1's
    if (!isOrbExpanded() && getActivePanel() === null) return;
    if (isTextField(event.composedPath()[0])) return;
    if (closeOneLayer()) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  return [
    [document, SHORTCUT_EVENT, handleShortcut],
    [deps.rootEl, "keydown", asListener(handleEscapeInside)],
    [window, "keydown", asListener(handleEscapeFromPage), true],
  ];
}
