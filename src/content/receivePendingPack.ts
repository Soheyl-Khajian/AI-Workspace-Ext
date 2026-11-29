// src/content/receivePendingPack.ts
// ------------------------------------------------------------
// "NEW CHAT WITH THIS PROJECT": THE NEW TAB'S SIDE (v0.11)
// ------------------------------------------------------------
//
// Responsibility:
// - on startup, ask the service worker once whether a context pack is
//   waiting for THIS tab (see background/pendingPacks.ts)
// - if so, wait for the site's prompt box (a fresh tab is still
//   loading), put the pack in it, and confirm with a toast
//
// IMPORTANT:
// - NOTHING IS SENT: the pack only goes into the prompt box
// - never throws; on failure a toast says what to do instead
// ------------------------------------------------------------

import type { TakePendingPackMessage } from "../background/messages";
import type { SiteAdapter } from "../sites/types";
import { showToast } from "../ui/shared/showToast";

const COMPOSER_WAIT_MS = 15_000;
const COMPOSER_POLL_MS = 300;

export async function waitForComposer(
  adapter: SiteAdapter,
  timeoutMs = COMPOSER_WAIT_MS,
  pollMs = COMPOSER_POLL_MS,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (adapter.composer()) return true;
    if (Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}

export async function receivePendingPack(adapter: SiteAdapter | null): Promise<void> {
  if (!adapter) return;
  try {
    const message: TakePendingPackMessage = { type: "TAKE_PENDING_PACK" };
    const text = (await chrome.runtime.sendMessage(message)) as string | null;
    if (!text) return;

    if (!(await waitForComposer(adapter))) {
      showToast("Couldn't find the prompt box. Open the pack and use Copy.");
      return;
    }
    const result = await adapter.insertIntoComposer(text);
    showToast(
      result === "inserted"
        ? "Project context is in the prompt box. Nothing has been sent."
        : "Couldn't put the pack in the prompt box. Open the pack and use Copy.",
    );
  } catch (error) {
    console.error("[AIW] Receiving the context pack failed:", error);
  }
}
