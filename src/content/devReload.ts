// src/content/devReload.ts
// ------------------------------------------------------------
// DEV-ONLY EXTENSION RELOAD (Alt+Shift+R)
// ------------------------------------------------------------
//
// For the live test bench (roadmap B0): after a new development build,
// Alt+Shift+R on a supported site reloads the extension and then the
// page, so the new build runs without a visit to chrome://extensions
// (which Claude in Chrome cannot open).
//
// Compiled into development builds only: bootstrap calls it behind
// __AIW_DEV__, which release builds define as false, so esbuild drops
// it, and the service worker's DEV_RELOAD listener, from the release.
//
// Flow: keydown -> DEV_RELOAD to the service worker ->
//   chrome.runtime.reload() there; this page reloads a moment later
//   (its content script is cut off from the reloaded extension).
// ------------------------------------------------------------

import type { DevReloadMessage } from "../background/messages";

/** How long the extension gets to reload before the page does. */
// 800 ms sometimes beat the extension's restart: the page came back without us.
export const PAGE_RELOAD_DELAY_MS = 2000;

export function isDevReloadKey(event: KeyboardEvent): boolean {
  return event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey && event.code === "KeyR";
}

export function installDevReload(deps: {
  doc: Document;
  send: (message: DevReloadMessage) => void;
  reloadPage: () => void;
  delay?: (run: () => void, ms: number) => void;
}): void {
  const delay = deps.delay ?? ((run, ms) => void setTimeout(run, ms));
  deps.doc.addEventListener(
    "keydown",
    (event) => {
      if (!isDevReloadKey(event)) return;
      event.preventDefault();
      deps.send({ type: "DEV_RELOAD" });
      delay(deps.reloadPage, PAGE_RELOAD_DELAY_MS);
    },
    true,
  );
}
