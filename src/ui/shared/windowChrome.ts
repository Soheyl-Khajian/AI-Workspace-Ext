// src/ui/shared/windowChrome.ts
// ------------------------------------------------------------
// WINDOW CHROME CONTEXT (v0.13)
// ------------------------------------------------------------
// What every panel's window frame (FloatingPanelShell) can do that
// isn't the panel's business: close the window, and record where the
// user moved or resized it. Provided once by ReactPanelHost from the
// composition root; the defaults are inert so a shell rendered alone
// (tests, previews) still works.
// ------------------------------------------------------------

import { createContext } from "react";
import type { Geometry } from "../core/windowGeometry";

export type WindowChrome = {
  /** Close the workspace window. */
  close: () => void;
  /** The user finished moving or resizing the window. */
  commitGeometry: (geometry: Geometry) => void;
  /** Put the window back where it opens by default. */
  resetGeometry: () => void;
};

export const WindowChromeContext = createContext<WindowChrome>({
  close: () => {},
  commitGeometry: () => {},
  resetGeometry: () => {},
});
