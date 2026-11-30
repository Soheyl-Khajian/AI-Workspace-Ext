// src/content/loadFont.ts
// ------------------------------------------------------------
// UI FONT (v0.13)
// ------------------------------------------------------------
//
// Responsibility:
// - register the UI font (Geist, OFL licence: src/ui/fonts) with the
//   page's document, under a name of our own ("AIW Geist") so it can
//   never replace or be replaced by a site's fonts
//
// IMPORTANT:
// - @font-face rules inside a shadow root are ignored by Chrome; a
//   font must be registered on the DOCUMENT. FontFace + document.fonts
//   does that without touching the page's DOM.
// - shipped inside the extension (no network). If it can't load, the
//   UI stays on the system font (root.css's fallback stack); never
//   an error for the user.
// ------------------------------------------------------------

export const UI_FONT_FAMILY = "AIW Geist";
export const UI_FONT_PATH = "dist/ui/fonts/Geist-Variable.woff2";

/** The part of document.fonts we use. */
export type FontRegistry = {
  add(face: FontFace): unknown;
  forEach(callback: (face: FontFace) => void): void;
};

export function loadUiFont(
  fonts: FontRegistry | undefined = document.fonts as unknown as FontRegistry | undefined,
  url?: string,
): void {
  // No font API (test DOMs): the system font it is.
  if (!fonts || typeof FontFace === "undefined") return;
  let registered = false;
  fonts.forEach((face) => {
    if (face.family.replace(/["']/g, "") === UI_FONT_FAMILY) registered = true;
  });
  if (registered) return; // re-mount
  url ??= chrome.runtime.getURL(UI_FONT_PATH);
  const face = new FontFace(UI_FONT_FAMILY, `url("${url}") format("woff2")`, {
    weight: "100 900",
    style: "normal",
    display: "swap",
  });
  fonts.add(face);
  face.load().catch(() => {
    // System font fallback; nothing to report.
  });
}
