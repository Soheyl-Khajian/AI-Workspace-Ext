// src/content/injectFloatingUi.ts
//
// Floating UI asset injection (PURE injection flow — no orchestration)
// ------------------------------------------------------------
// Responsibility:
//   Create the shadow-DOM host, load the floating UI stylesheet and
//   HTML root INSIDE its shadow root, then return the mounted root
//   element. See ui/shared/floatingHost.ts for the layout.
//
// IMPORTANT RULES:
//   - This module MUST NOT own startup, messaging, seeding, or UI state.
//     Orchestration lives in bootstrap.ts; UI logic lives in ui/.
//   - Injection MUST stay idempotent: never create a second host,
//     stylesheet or root if one already exists.
//   - Nothing but the host element is added to the page's own DOM;
//     page CSS cannot reach the UI and our CSS cannot reach the page.
// ------------------------------------------------------------

import {
  FLOATING_HOST_ID,
  FLOATING_ROOT_ID,
} from "../ui/shared/floatingHost";

const STYLE_ID = "aiw-floating-style";

// Upper bound on waiting for the stylesheet. Normally it loads in a
// few ms from the extension package; this only guards against a
// load event that never comes, which must never block the mount.
const STYLE_LOAD_TIMEOUT_MS = 1500;

function loadStylesheet(shadow: ShadowRoot): Promise<void> {
  const link = document.createElement("link");
  link.id = STYLE_ID;
  link.rel = "stylesheet";
  link.href = chrome.runtime.getURL("dist/ui/floatingShell.css");

  // Resolve on load OR error: a missing stylesheet must not block the
  // UI from mounting, but waiting for it avoids an unstyled flash.
  const loaded = new Promise<void>((resolve) => {
    link.addEventListener("load", () => resolve(), { once: true });
    link.addEventListener("error", () => resolve(), { once: true });
    setTimeout(resolve, STYLE_LOAD_TIMEOUT_MS);
  });
  shadow.append(link);
  return loaded;
}

export async function injectFloatingAssets(): Promise<HTMLElement> {
  let host = document.getElementById(FLOATING_HOST_ID);
  if (!host) {
    host = document.createElement("div");
    host.id = FLOATING_HOST_ID;
    host.attachShadow({ mode: "open" });
    (document.body ?? document.documentElement).append(host);
  }

  const shadow = host.shadowRoot;
  if (!shadow) {
    throw new Error("floating UI host has no shadow root");
  }

  if (!shadow.getElementById(STYLE_ID)) {
    await loadStylesheet(shadow);
  }

  let root = shadow.getElementById(FLOATING_ROOT_ID);
  if (!root) {
    const response = await fetch(
      chrome.runtime.getURL("dist/ui/floatingShell.html"),
    );
    if (!response.ok) {
      throw new Error(`Failed to load floating HTML (${response.status})`);
    }
    const template = document.createElement("template");
    template.innerHTML = await response.text();
    shadow.append(template.content);
    root = shadow.getElementById(FLOATING_ROOT_ID);
  }

  if (!root) {
    throw new Error("floating UI root not found after injection");
  }

  return root;
}
