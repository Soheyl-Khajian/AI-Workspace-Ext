// src/background/pendingPacks.test.ts

import { describe, expect, it, vi } from "vitest";
import {
  NEW_CHAT_URLS,
  PENDING_PACK_TTL_MS,
  openChatWithPack,
  takePendingPack,
  type PendingPackStore,
} from "./pendingPacks";

function memoryStore(): PendingPackStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    get: async (key) => data.get(key) as never,
    set: async (key, value) => void data.set(key, value),
    remove: async (key) => void data.delete(key),
  };
}

describe("openChatWithPack", () => {
  it("opens the site's new-chat page and keeps the pack for that tab", async () => {
    const store = memoryStore();
    const openTab = vi.fn(async () => 42);
    expect(await openChatWithPack("claude", "PACK", { store, openTab, now: () => 1000 })).toEqual({
      ok: true,
    });
    expect(openTab).toHaveBeenCalledWith("https://claude.ai/new");
    expect(store.data.get("aiw_pending_pack_42")).toEqual({
      text: "PACK",
      expiresAt: 1000 + PENDING_PACK_TTL_MS,
    });
  });

  it("knows each site's new-chat page", () => {
    expect(NEW_CHAT_URLS).toEqual({
      chatgpt: "https://chatgpt.com/",
      claude: "https://claude.ai/new",
      gemini: "https://gemini.google.com/app",
    });
  });

  it("refuses empty packs and unknown sites without opening anything", async () => {
    const openTab = vi.fn(async () => 1);
    const deps = { store: memoryStore(), openTab, now: () => 0 };
    expect(await openChatWithPack("claude", "  ", deps)).toMatchObject({ ok: false });
    expect(await openChatWithPack("bard" as never, "x", deps)).toMatchObject({ ok: false });
    expect(openTab).not.toHaveBeenCalled();
  });
});

describe("takePendingPack", () => {
  it("hands the pack over once, then it's gone", async () => {
    const store = memoryStore();
    await openChatWithPack("gemini", "PACK", { store, openTab: async () => 7, now: () => 0 });
    expect(await takePendingPack(7, { store, now: () => 10 })).toBe("PACK");
    expect(await takePendingPack(7, { store, now: () => 20 })).toBeNull();
    expect(store.data.size).toBe(0);
  });

  it("ignores (and deletes) an expired pack", async () => {
    const store = memoryStore();
    await openChatWithPack("gemini", "PACK", { store, openTab: async () => 7, now: () => 0 });
    expect(await takePendingPack(7, { store, now: () => PENDING_PACK_TTL_MS + 1 })).toBeNull();
    expect(store.data.size).toBe(0);
  });

  it("gives other tabs nothing", async () => {
    const store = memoryStore();
    await openChatWithPack("gemini", "PACK", { store, openTab: async () => 7, now: () => 0 });
    expect(await takePendingPack(8, { store, now: () => 1 })).toBeNull();
    expect(await takePendingPack(undefined, { store, now: () => 1 })).toBeNull();
    expect(store.data.size).toBe(1);
  });
});
