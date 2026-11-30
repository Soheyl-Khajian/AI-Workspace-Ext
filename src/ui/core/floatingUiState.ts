// src/ui/core/floatingUiState.ts
// ------------------------------------------------------------
// FLOATING UI STATE
// ------------------------------------------------------------
//
// Responsibility:
// - Holds transient runtime state
// - Controls floating UI visibility state
// - Provides safe getters/setters
//
// v0.13: TWO independent things are open or closed.
// - the ORB MENU ("orb expanded"): the small menu above the orb
// - the WINDOW (activePanel !== null): the workspace window, which
//   stays open while the user works in the chat (clicking outside
//   closes only the menu)
// Opening the window closes the menu; closing the menu never closes
// the window. lastPanel remembers what the window showed, so it
// reopens where it was left.
//
// IMPORTANT RULES:
// - NO DOM access, NO rendering, NO storage, NO async, NO business
//   logic: "what is the current UI state?" and nothing else
// ------------------------------------------------------------

import type { OrbPanelId } from "./types";

type FloatingUiState = {
  orbExpanded: boolean;
  activePanel: OrbPanelId | null;
  lastPanel: OrbPanelId | null;
};

const state: FloatingUiState = {
  orbExpanded: false,
  activePanel: null,
  lastPanel: null,
};

// ----------------------------------------------------------
// READ
// ----------------------------------------------------------

/** Is the orb's menu open? */
export function isOrbExpanded(): boolean {
  return state.orbExpanded;
}

/** The window's current view, or null when the window is closed. */
export function getActivePanel(): OrbPanelId | null {
  return state.activePanel;
}

/** What the window showed when it was last open. */
export function getLastPanel(): OrbPanelId | null {
  return state.lastPanel;
}

// ----------------------------------------------------------
// THE ORB MENU
// ----------------------------------------------------------

export function expandOrb(): void {
  state.orbExpanded = true;
}

/** Close the orb's menu. The window, if open, stays open (v0.13). */
export function collapseOrb(): void {
  state.orbExpanded = false;
}

// ----------------------------------------------------------
// THE WINDOW
// ----------------------------------------------------------

/** Show `panel` in the window (opening it if closed); closes the menu. */
export function openPanel(panel: OrbPanelId): void {
  state.activePanel = panel;
  // The welcome is one-off: never the view the window reopens on.
  if (panel !== "welcome") state.lastPanel = panel;
  state.orbExpanded = false;
}

/** Close the window. */
export function closePanel(): void {
  state.activePanel = null;
}

/** Same panel again closes the window; another panel switches to it. */
export function togglePanel(panel: OrbPanelId): void {
  if (state.activePanel === panel) {
    state.activePanel = null;
  } else {
    openPanel(panel);
  }
}

export function resetState(): void {
  state.orbExpanded = false;
  state.activePanel = null;
  state.lastPanel = null;
}
