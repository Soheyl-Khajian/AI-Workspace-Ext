// src/ui/shared/floatingHost.ts
// ------------------------------------------------------------
// FLOATING HOST (SHADOW DOM ANCHOR)
// ------------------------------------------------------------
//
// Since v0.9 the whole floating UI lives inside a shadow root:
//
//   document.body
//   └─ <div id="aiw-host">        <- the ONLY element in the page's DOM
//      └─ #shadow-root (open)
//         ├─ <link floatingShell.css>
//         └─ #aiw-floating-root …
//
// The page's stylesheets cannot reach inside, and ours cannot leak
// out. The flip side: document.getElementById can no longer see our
// elements, so anything that looks them up goes through here.
// ------------------------------------------------------------

export const FLOATING_HOST_ID = "aiw-host";
export const FLOATING_ROOT_ID = "aiw-floating-root";

export function getFloatingHost(): HTMLElement | null {
  return document.getElementById(FLOATING_HOST_ID);
}

export function getFloatingRoot(): HTMLElement | null {
  return getFloatingHost()?.shadowRoot?.getElementById(FLOATING_ROOT_ID) ?? null;
}
