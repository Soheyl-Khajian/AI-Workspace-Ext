/** @vitest-environment jsdom */
// The chat-tab side of Compare, against a fake site. Time is virtual:
// `sleep` advances a clock, so the watch loop runs instantly.
import { describe, expect, it } from "vitest";
import type { CompareJob, CompareProgressMessage } from "../background/messages";
import type { ChatMessage, InsertResult, SendResult, SiteAdapter } from "../sites/types";
import { pageProblem, runCompareJob } from "./compareJob";

const JOB: CompareJob = { sessionId: "s1", round: 0, site: "claude", text: "Plan a trip" };

type Reply = { text: string; streaming: boolean };

/** A fake site. `script(t)` says what the reply looks like at time t (ms after send). */
function fakeSite(opts: {
  composer?: boolean;
  insert?: InsertResult;
  send?: SendResult;
  script?: (t: number) => Reply | null;
  earlierAnswers?: number;
}) {
  const clock = { t: 0, sentAt: -1 };
  const calls = { insert: [] as string[], send: 0 };
  const message = (text: string, streaming: boolean): ChatMessage => ({
    el: document.body,
    contentEl: document.body,
    role: "assistant",
    isStreaming: streaming,
    toMarkdown: () => text,
    codeBlocks: () => [],
  });
  const adapter = {
    site: "claude",
    composer: () => (opts.composer === false ? null : document.body),
    insertIntoComposer: async (text: string) => {
      calls.insert.push(text);
      return opts.insert ?? "inserted";
    },
    send: async () => {
      calls.send += 1;
      clock.sentAt = clock.t;
      return opts.send ?? "sent";
    },
    listMessages: () => {
      const earlier = Array.from({ length: opts.earlierAnswers ?? 0 }, () => message("old answer", false));
      if (clock.sentAt < 0) return earlier;
      const reply = opts.script?.(clock.t - clock.sentAt) ?? null;
      return reply ? [...earlier, message(reply.text, reply.streaming)] : earlier;
    },
  } as unknown as SiteAdapter;
  const posts: CompareProgressMessage[] = [];
  const times: number[] = [];
  const deps = {
    adapter,
    post: (p: CompareProgressMessage) => {
      posts.push(p);
      times.push(clock.t - clock.sentAt);
    },
    now: () => clock.t,
    sleep: async (ms: number) => {
      clock.t += ms;
    },
  };
  return { deps, posts, calls, times };
}

const statuses = (posts: CompareProgressMessage[]) => posts.map((p) => p.status);

describe("runCompareJob", () => {
  it("puts the prompt in, sends once, follows the reply, and finishes", async () => {
    const site = fakeSite({
      script: (t) =>
        t < 1000 ? null : t < 3000 ? { text: "Day 1: Alfama", streaming: true } : { text: "Day 1: Alfama. Day 2: Sintra.", streaming: false },
    });
    expect(await runCompareJob(JOB, site.deps)).toBe("done");
    expect(site.calls.insert).toEqual(["Plan a trip"]);
    expect(site.calls.send).toBe(1);
    expect(statuses(site.posts)[0]).toBe("sending");
    expect(site.posts.some((p) => p.status === "writing" && p.markdown === "Day 1: Alfama")).toBe(true);
    const last = site.posts[site.posts.length - 1];
    expect(last).toMatchObject({ status: "done", markdown: "Day 1: Alfama. Day 2: Sintra.", site: "claude", round: 0 });
  });

  it("ignores answers that were already on the page", async () => {
    const site = fakeSite({ earlierAnswers: 2, script: () => ({ text: "New answer", streaming: false }) });
    await runCompareJob(JOB, site.deps);
    expect(site.posts[site.posts.length - 1].markdown).toBe("New answer");
  });

  it("is not done while the site still says it is writing", async () => {
    const site = fakeSite({
      script: (t) => ({ text: "Thinking it over", streaming: t < 20_000 }),
    });
    await runCompareJob(JOB, { ...site.deps, timings: { stalledMs: 60_000 } });
    const doneIndex = site.posts.findIndex((p) => p.status === "done");
    expect(doneIndex).toBeGreaterThan(0);
    // Done only after streaming ended (t ≥ 20 s), not at the first quiet 1.5 s.
    expect(site.times[doneIndex]).toBeGreaterThanOrEqual(20_000);
  });

  // Live, Dec 2026: Gemini keeps its "writing" marker until the tab is shown.
  it("in a hidden tab, calls a reply that stopped changing done despite the marker", async () => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    try {
      const site = fakeSite({ script: (t) => ({ text: t < 3000 ? "Part" : "Part and the rest", streaming: true }) });
      expect(await runCompareJob(JOB, { ...site.deps, timings: { afterDoneMs: 0 } })).toBe("done");
      const doneIndex = site.posts.findIndex((p) => p.status === "done");
      expect(site.posts[doneIndex].markdown).toBe("Part and the rest");
      expect(site.times[doneIndex]).toBeGreaterThanOrEqual(3000 + 10_000);
      expect(site.posts.every((p) => p.hidden)).toBe(true);
    } finally {
      delete (document as unknown as Record<string, unknown>).visibilityState;
    }
  });

  it("keeps following a reply that grows again after it looked done", async () => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    try {
      const site = fakeSite({
        script: (t) => ({ text: t < 20_000 ? "First part" : "First part, then more", streaming: t < 25_000 }),
      });
      await runCompareJob(JOB, site.deps);
      const dones = site.posts.filter((p) => p.status === "done");
      expect([...new Set(dones.map((p) => p.markdown))]).toEqual(["First part", "First part, then more"]);
      // Done while the site still said "writing": unsettled, until it stopped.
      expect(dones[0].unsettled).toBe(true);
      expect(dones[dones.length - 1].unsettled).toBeUndefined();
    } finally {
      delete (document as unknown as Record<string, unknown>).visibilityState;
    }
  });

  it("stops following late text as soon as a newer job is waiting", async () => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    try {
      const site = fakeSite({ script: () => ({ text: "Done text", streaming: true }) });
      let newer = false;
      const started = Date.now();
      const run = runCompareJob(JOB, { ...site.deps, superseded: () => newer });
      newer = true;
      expect(await run).toBe("done");
      // Without `superseded` it would follow for afterDoneMs (60 s of virtual time).
      expect(site.times[site.times.length - 1]).toBeLessThan(15_000);
      expect(Date.now() - started).toBeLessThan(1000);
    } finally {
      delete (document as unknown as Record<string, unknown>).visibilityState;
    }
  });

  it("reports a missing prompt box after waiting for it", async () => {
    const site = fakeSite({ composer: false });
    expect(await runCompareJob(JOB, site.deps)).toBe("problem");
    expect(site.posts[site.posts.length - 1]).toMatchObject({ status: "problem", problem: "no-composer" });
    expect(site.calls.send).toBe(0);
  });

  it("tries the insert again (replace mode), and never sends when it didn't go in", async () => {
    const site = fakeSite({ insert: "failed" });
    await runCompareJob(JOB, site.deps);
    expect(site.posts[site.posts.length - 1].problem).toBe("insert-failed");
    expect(site.calls.insert).toHaveLength(3);
    expect(site.calls.send).toBe(0);
  });

  it("reports a failed send once, without trying again", async () => {
    for (const [result, problem] of [
      ["no-button", "no-send-button"],
      ["not-sent", "not-sent"],
    ] as const) {
      const site = fakeSite({ send: result });
      expect(await runCompareJob(JOB, site.deps)).toBe("problem");
      expect(site.calls.send).toBe(1);
      expect(site.posts[site.posts.length - 1].problem).toBe(problem);
    }
  });

  it("gives up when no reply comes", async () => {
    const site = fakeSite({ script: () => null });
    await runCompareJob(JOB, site.deps);
    expect(site.posts[site.posts.length - 1].problem).toBe("no-reply");
  });

  it("calls a reply that stops growing stalled, keeping what arrived", async () => {
    const site = fakeSite({ script: () => ({ text: "Half an answer", streaming: true }) });
    await runCompareJob(JOB, site.deps);
    expect(site.posts[site.posts.length - 1]).toMatchObject({ problem: "stalled", markdown: "Half an answer" });
  });
});

describe("pageProblem", () => {
  it("recognises a browser check and a login page", () => {
    document.title = "Just a moment...";
    expect(pageProblem(document)).toBe("site-check");
    document.title = "Claude";
    window.history.pushState({}, "", "/login");
    expect(pageProblem(document)).toBe("not-logged-in");
    window.history.pushState({}, "", "/new");
    expect(pageProblem(document)).toBeNull();
  });
});
