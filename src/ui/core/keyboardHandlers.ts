// src/ui/core/keyboardHandlers.ts
// ------------------------------------------------------------
// KEYBOARD (v0.12): SHORTCUTS AND ESCAPE
// ------------------------------------------------------------
//
// Responsibility:
// - the floating UI's keyboard behaviour, contributed to the
//   composition root as EventBinding[] (registered and torn down
//   symmetrically, like orbHandlers)
//   - SHORTCUT_EVENT "toggle-orb": open / close the orb
//   - SHORTCUT_EVENT "insert-pack": deps.insertLastPack()
//   - Escape INSIDE our UI: close the open row menu, else the panel,
//     else the orb. Never acts on Escape pressed in the site's own
//     page (it belongs to the site), nor during an inline edit
//     (rename handles its own Escape); panels that use Escape
//     themselves stop it before it gets here.
//
// IMPORTANT:
// - core module: feature knowledge is injected, as in orbHandlers
// ------------------------------------------------------------

import type { EventBinding } from "./eventBindings";
import { asListener } from "./eventBindings";
import {
  closePanel,
  collapseOrb,
  expandOrb,
  getActivePanel,
  isOrbExpanded,
} from "./floatingUiState";
import { SHORTCUT_EVENT } from "./workspaceEvents";

export type KeyboardDependencies = {
  rootEl: HTMLElement;
  requestRender: () => void;
  hasActiveInlineEdit: () => boolean;
  hasOpenRowMenu: () => boolean;
  closeAllRowMenus: () => void;
  insertLastPack: () => void;
};

export function createKeyboardHandlers(deps: KeyboardDependencies): EventBinding[] {
  function handleShortcut(event: Event): void {
    const command = (event as CustomEvent<string>).detail;
    if (command === "toggle-orb") {
      if (isOrbExpanded()) {
        deps.closeAllRowMenus();
        collapseOrb();
      } else {
        expandOrb();
      }
      deps.requestRender();
    } else if (command === "insert-pack") {
      deps.insertLastPack();
    }
  }

  function handleEscape(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    if (!event.composedPath().includes(deps.rootEl)) return;
    if (deps.hasActiveInlineEdit()) return;
    if (deps.hasOpenRowMenu()) deps.closeAllRowMenus();
    else if (getActivePanel() !== null) closePanel();
    else if (isOrbExpanded()) collapseOrb();
    else return;
    deps.requestRender();
  }

  return [
    [document, SHORTCUT_EVENT, handleShortcut],
    [document, "keydown", asListener(handleEscape)],
  ];
}
