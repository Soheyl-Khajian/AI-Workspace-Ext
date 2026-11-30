// src/ui/core/orbHandlers.ts
// ------------------------------------------------------------
// ORB EVENT HANDLERS (CORE BINDINGS)
// ------------------------------------------------------------
//
// Responsibility:
//
// - own the orb-level DOM event handlers: orb toggle, outside-click collapse,
//   cross-context re-render on "aiw:projects-updated"
// - contribute EventBinding[] to the floating controller's
//   declarative add/remove table via createOrbHandlers()
//
// IMPORTANT ARCHITECTURE RULES:
//
// - core module: NO imports from features/* — feature knowledge is
//   injected (deps.hasActiveInlineEdit guards outside-click collapse
//   without knowing WHICH feature has an inline edit open;
//   deps.hasOpenRowMenu / deps.closeAllRowMenus layer menu
//   dismissal without knowing WHICH feature owns the menu)
// - core UI state (floatingUiState, sessionState) is imported
//   directly, per the core->core rule
// - NO rendering logic (requests re-render via deps.requestRender)
// - listener lifecycle is owned by the CALLER (register + teardown)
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

type OrbHandlersDependencies = {
  rootEl: HTMLElement;
  orbButtonEl: HTMLElement;
  requestRender: () => void;
  hasActiveInlineEdit: () => boolean;
  hasOpenRowMenu: () => boolean;
  closeAllRowMenus: () => void;
};

export function createOrbHandlers(
  deps: OrbHandlersDependencies,
): EventBinding[] {
  // ----------------------------------------------------------
  // ORB STATE HELPERS
  // ----------------------------------------------------------
  function setOrbExpanded(): void {
    expandOrb();
    deps.requestRender();
  }

  function setOrbCollapsed(): void {
    deps.closeAllRowMenus();
    collapseOrb();
    deps.requestRender();
  }

  // Owner's review (v0.13): the orb closes whatever is open. With the
  // window open, a click on the orb closes it (and the menu); else it
  // opens or closes the menu.
  function toggleOrbVisibility(): void {
    if (getActivePanel() !== null) {
      closeEverything();
      return;
    }
    if (isOrbExpanded()) {
      setOrbCollapsed();
    } else {
      setOrbExpanded();
    }
  }

  function closeEverything(): void {
    deps.closeAllRowMenus();
    collapseOrb();
    closePanel();
    deps.requestRender();
  }

  // ----------------------------------------------------------
  // OUTSIDE CLICK HANDLING (collapse behavior)
  // ----------------------------------------------------------
  function handleDocumentPointerDown(event: PointerEvent): void {
    // composedPath, not event.target: this listener is on the page's
    // document, OUTSIDE our shadow root, where event.target is
    // retargeted to the shadow host for every click inside the UI.
    // target-based containment would read every inside click as
    // outside and collapse the orb.
    const clickedInsideFloatingUi = event.composedPath().includes(deps.rootEl);

    if (clickedInsideFloatingUi) {
      return;
    }

    if (deps.hasActiveInlineEdit()) {
      return;
    }

    if (deps.hasOpenRowMenu()) {
      // Layered dismissal: the first outside click closes only the
      // open row menu; the NEXT one reaches setOrbCollapsed.
      deps.closeAllRowMenus();
      deps.requestRender();
      return;
    }

    // Owner's review (v0.13): a click outside our UI closes the menu
    // AND the window.
    if (isOrbExpanded() || getActivePanel() !== null) closeEverything();
  }

  // ----------------------------------------------------------
  // PROJECTS UPDATED HANDLER (cross-context sync)
  // ----------------------------------------------------------
  //
  // Fired by captureHandler after it syncs projects runtime state.
  // Ensures the projects panel reflects changes (e.g. new Inbox project)
  // without requiring a page refresh.
  // ----------------------------------------------------------
  function handleProjectsUpdated(): void {
    deps.requestRender();
  }

  // ----------------------------------------------------------
  // EVENT BINDINGS
  // ----------------------------------------------------------
  const eventBindings: EventBinding[] = [
    [deps.orbButtonEl, "click", asListener(toggleOrbVisibility)],
    [document, "pointerdown", asListener(handleDocumentPointerDown)],
    [document, "aiw:projects-updated", asListener(handleProjectsUpdated)],
  ];

  return eventBindings;
}
