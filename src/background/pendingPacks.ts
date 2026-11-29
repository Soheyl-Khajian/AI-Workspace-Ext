// src/background/pendingPacks.ts
// ------------------------------------------------------------
// "NEW CHAT WITH THIS PROJECT" HANDOFF (SERVICE-WORKER SIDE, v0.11)
// ------------------------------------------------------------
//
// A tab can't write into another tab. To open a new chat with a pack
// already in its prompt box:
//
//   pack view --OPEN_CHAT_WITH_PACK--> service worker
//     -> opens the site's new-chat page in a NEW tab
//     -> keeps the text, keyed by that tab's id, for 60 s
//   new tab's content script --TAKE_PENDING_PACK--> service worker
//     -> hands the text over ONCE and deletes it
//
// IMPORTANT:
// - the text is kept in chrome.storage.session: memory only, cleared
//   when the browser closes, never written to disk (injected here as
//   `store`, so the rules are tested without chrome.*)
// - one-shot: a pack is deleted when taken, and ignored once expired
// - nothing is ever sent to the site; the content script only puts
//   the text in the prompt box
// ------------------------------------------------------------

import type { SiteId } from "../models/site";

export const PENDING_PACK_TTL_MS = 60_000;

export const NEW_CHAT_URLS: Record<SiteId, string> = {
  chatgpt: "https://chatgpt.com/",
  claude: "https://claude.ai/new",
  gemini: "https://gemini.google.com/app",
};

type PendingPack = { text: string; expiresAt: number };

export type PendingPackStore = {
  get: (key: string) => Promise<PendingPack | undefined>;
  set: (key: string, value: PendingPack) => Promise<void>;
  remove: (key: string) => Promise<void>;
};

const keyFor = (tabId: number) => `aiw_pending_pack_${tabId}`;

export async function openChatWithPack(
  site: SiteId,
  text: string,
  deps: {
    store: PendingPackStore;
    openTab: (url: string) => Promise<number | undefined>;
    now: () => number;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(site in NEW_CHAT_URLS)) return { ok: false, error: `Unknown site: ${site}` };
  if (!text.trim()) return { ok: false, error: "The pack is empty" };

  const tabId = await deps.openTab(NEW_CHAT_URLS[site]);
  if (tabId === undefined) return { ok: false, error: "Couldn't open a new tab" };

  await deps.store.set(keyFor(tabId), {
    text,
    expiresAt: deps.now() + PENDING_PACK_TTL_MS,
  });
  return { ok: true };
}

/** The pack waiting for this tab, if any. Taken once, then gone. */
export async function takePendingPack(
  tabId: number | undefined,
  deps: { store: PendingPackStore; now: () => number },
): Promise<string | null> {
  if (tabId === undefined) return null;
  const key = keyFor(tabId);
  const pending = await deps.store.get(key);
  if (!pending) return null;
  await deps.store.remove(key);
  return pending.expiresAt >= deps.now() ? pending.text : null;
}
