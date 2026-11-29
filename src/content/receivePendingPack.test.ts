// src/content/receivePendingPack.test.ts
/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InsertResult, SiteAdapter } from "../sites/types";
import { receivePendingPack, waitForComposer } from "./receivePendingPack";

const toasts: string[] = [];
vi.mock("../ui/shared/showToast", () => ({ showToast: (m: string) => toasts.push(m) }));

function adapterWith(
  composer: () => HTMLElement | null,
  insert = vi.fn(async (): Promise<InsertResult> => "inserted"),
) {
  return { composer, insertIntoComposer: insert } as unknown as SiteAdapter & {
    insertIntoComposer: typeof insert;
  };
}

beforeEach(() => {
  toasts.length = 0;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("receivePendingPack", () => {
  it("does nothing when no pack is waiting", async () => {
    vi.stubGlobal("chrome", { runtime: { sendMessage: vi.fn(async () => null) } });
    const adapter = adapterWith(() => document.body);
    await receivePendingPack(adapter);
    expect(adapter.insertIntoComposer).not.toHaveBeenCalled();
    expect(toasts).toEqual([]);
  });

  it("puts a waiting pack in the prompt box and says nothing was sent", async () => {
    const sendMessage = vi.fn(async () => "PACK");
    vi.stubGlobal("chrome", { runtime: { sendMessage } });
    const adapter = adapterWith(() => document.body);
    await receivePendingPack(adapter);
    expect(sendMessage).toHaveBeenCalledWith({ type: "TAKE_PENDING_PACK" });
    expect(adapter.insertIntoComposer).toHaveBeenCalledWith("PACK");
    expect(toasts).toEqual(["Project context is in the prompt box. Nothing has been sent."]);
  });

  it("tells you to use Copy when the editor won't take it", async () => {
    vi.stubGlobal("chrome", { runtime: { sendMessage: vi.fn(async () => "PACK") } });
    await receivePendingPack(adapterWith(() => document.body, vi.fn(async (): Promise<InsertResult> => "failed")));
    expect(toasts).toEqual(["Couldn't put the pack in the prompt box. Open the pack and use Copy."]);
  });

  it("asks nothing on pages without an adapter", async () => {
    const sendMessage = vi.fn();
    vi.stubGlobal("chrome", { runtime: { sendMessage } });
    await receivePendingPack(null);
    expect(sendMessage).not.toHaveBeenCalled();
  });
});

describe("waitForComposer", () => {
  it("waits for the prompt box to appear", async () => {
    let ready = false;
    setTimeout(() => (ready = true), 30);
    expect(await waitForComposer(adapterWith(() => (ready ? document.body : null)), 1000, 5)).toBe(true);
  });

  it("gives up after the timeout", async () => {
    expect(await waitForComposer(adapterWith(() => null), 40, 5)).toBe(false);
  });
});
