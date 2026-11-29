// src/ui/features/chat/adapterHealth.test.ts
/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import claude from "../../../sites/claude/__fixtures__/complete.html?raw";
import { createAdapter } from "../../../sites/createAdapter";
import { claudeConfig } from "../../../sites/claude/selectors";
import type { SiteAdapter } from "../../../sites/types";
import { assessHealth, startHealthMonitor } from "./adapterHealth";
import { buildAdapterReport } from "./devAdapterCheck";

function load(html: string): void {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  document.replaceChild(document.adoptNode(parsed.documentElement), document.documentElement);
}

beforeEach(() => {
  window.history.replaceState({}, "", "/chat/abc");
  load(claude);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("assessHealth", () => {
  it("is healthy when messages and the prompt box are found", () => {
    expect(assessHealth(createAdapter(claudeConfig))).toEqual({
      conversationPage: true,
      messages: 4,
      composer: true,
      ok: true,
    });
  });

  it("is unhealthy on a conversation page where nothing matches", () => {
    document.body.innerHTML = "<main><p>Redesigned page</p></main>";
    expect(assessHealth(createAdapter(claudeConfig)).ok).toBe(false);
  });

  it("doesn't judge pages that aren't conversations", () => {
    document.body.innerHTML = "";
    window.history.replaceState({}, "", "/settings");
    expect(assessHealth(createAdapter(claudeConfig)).ok).toBe(true);
  });

  it("treats an adapter that throws as unhealthy, without throwing", () => {
    const broken = { isConversationPage: () => { throw new Error("bad selector"); } } as unknown as SiteAdapter;
    expect(assessHealth(broken).ok).toBe(false);
  });
});

describe("startHealthMonitor", () => {
  it("marks degraded only after two failed checks, warns once, and recovers", () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const rootEl = document.createElement("div");
    const orbButtonEl = document.createElement("button");
    const saved = document.body.innerHTML;
    document.body.innerHTML = "<main></main>"; // the site "changed"

    const stop = startHealthMonitor({ adapter: createAdapter(claudeConfig), rootEl, orbButtonEl, intervalMs: 1000 });

    vi.advanceTimersByTime(1000);
    expect(rootEl.dataset.adapterHealth).toBeUndefined(); // one miss: maybe still loading
    vi.advanceTimersByTime(1000);
    expect(rootEl.dataset.adapterHealth).toBe("degraded");
    expect(orbButtonEl.title).toBe("Saving from Claude isn't available on this page right now");
    vi.advanceTimersByTime(3000);
    expect(warn).toHaveBeenCalledOnce();

    document.body.innerHTML = saved; // the page is readable again
    vi.advanceTimersByTime(1000);
    expect(rootEl.dataset.adapterHealth).toBeUndefined();
    expect(orbButtonEl.hasAttribute("title")).toBe(false);
    stop();
  });
});

describe("buildAdapterReport", () => {
  it("summarises what the adapter reads, on screen only", () => {
    expect(buildAdapterReport(createAdapter(claudeConfig))).toBe(
      [
        "AI Workspace · adapter check (Claude)",
        "Conversation page: yes",
        "Messages: 4 (2 you, 2 assistant), streaming: 0",
        "Code blocks: 2 (python, javascript)",
        "Prompt box: found",
        "Title: Sorting basics",
        'Last reply as Markdown: 41 chars, starts "Quicksort is usually fastest in practice."',
      ].join("\n"),
    );
  });
});
