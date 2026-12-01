import { describe, expect, it } from "vitest";
import type { CompareJob, CompareProgressMessage } from "../background/messages";
import type { SiteId } from "../models/site";
import { createCompareController } from "./compareController";
import { roundText } from "./compareSession";

function setup() {
  let nextTab = 100;
  const opened: { url: string; tabId: number }[] = [];
  const sent: { tabId: number; job: CompareJob }[] = [];
  const closed: number[] = [];
  const focused: number[] = [];
  const inserted: { tabId: number; text: string }[] = [];
  const controller = createCompareController({
    openTab: async (url) => {
      const tabId = nextTab++;
      opened.push({ url, tabId });
      return tabId;
    },
    sendToTab: async (tabId, job) => {
      sent.push({ tabId, job });
    },
    insertInTab: async (tabId, text) => {
      inserted.push({ tabId, text });
      return "inserted";
    },
    focusTab: (tabId) => focused.push(tabId),
    closeTab: (tabId) => closed.push(tabId),
    newId: () => "s1",
    now: () => 0,
    onChange: () => undefined,
  });
  const tabOf = (site: SiteId) => opened.find((o) => o.url.includes(site === "chatgpt" ? "chatgpt" : site))!.tabId;
  const progress = (site: SiteId, round: number, status: CompareProgressMessage["status"], markdown = "", hidden = false) =>
    controller.progress({ type: "COMPARE_PROGRESS", sessionId: "s1", round, site, status, markdown, chatUrl: `https://${site}/c/1`, hidden });
  return { controller, opened, sent, closed, focused, inserted, tabOf, progress };
}

const ALL: SiteId[] = ["chatgpt", "claude", "gemini"];

describe("Compare controller", () => {
  it("opens one new chat per site and hands each its job once", async () => {
    const t = setup();
    await t.controller.ask("Plan a trip", ALL, "PACK");
    expect(t.opened.map((o) => o.url)).toEqual(["https://chatgpt.com/", "https://claude.ai/new", "https://gemini.google.com/app"]);
    const job = t.controller.takeJob(t.tabOf("claude"));
    expect(job).toEqual({ sessionId: "s1", round: 0, site: "claude", text: "PACK\n\nPlan a trip" });
    // A reloaded tab asking again gets nothing: it must not send twice.
    expect(t.controller.takeJob(t.tabOf("claude"))).toBeNull();
    expect(t.controller.takeJob(999)).toBeNull();
  });

  it("follows each answer to done, counting updates from hidden tabs", async () => {
    const t = setup();
    await t.controller.ask("Plan a trip", ALL);
    t.progress("claude", 0, "writing", "Day 1", true);
    t.progress("claude", 0, "done", "Day 1. Day 2.", true);
    t.progress("claude", 0, "writing", "late update"); // ignored: already done
    const answer = t.controller.session().rounds[0].answers.claude!;
    expect(answer).toMatchObject({ status: "done", markdown: "Day 1. Day 2.", updates: 2, hiddenUpdates: 2 });
    expect(t.controller.session().rounds[0].answers.gemini!.status).toBe("opening");
  });

  it("takes newer text for a done answer, but no step back to writing", async () => {
    const t = setup();
    await t.controller.ask("Plan a trip", ALL);
    t.progress("gemini", 0, "done", "First part");
    t.progress("gemini", 0, "writing", "should not count");
    t.progress("gemini", 0, "done", "First part, then more");
    expect(t.controller.session().rounds[0].answers.gemini).toMatchObject({ status: "done", markdown: "First part, then more" });
  });

  it("ignores progress from another session", async () => {
    const t = setup();
    await t.controller.ask("Plan a trip", ALL);
    t.controller.progress({ type: "COMPARE_PROGRESS", sessionId: "other", round: 0, site: "claude", status: "done", markdown: "x", chatUrl: "", hidden: false });
    expect(t.controller.session().rounds[0].answers.claude!.status).toBe("opening");
  });

  it("sends later rounds to the same chats, with the pick as context for the others (D25)", async () => {
    const t = setup();
    await t.controller.ask("Plan a trip", ALL, "PACK");
    t.progress("claude", 0, "done", "Claude's plan");
    t.controller.pick("claude");
    await t.controller.ask("Make it cheaper", ALL);
    expect(t.opened).toHaveLength(3); // no new tabs
    const text = (site: SiteId) => t.sent.find((s) => s.job.site === site)!.job.text;
    expect(text("claude")).toBe("Make it cheaper");
    expect(text("gemini")).toBe("Here is the answer I chose, from Claude:\n\nClaude's plan\n\n---\n\nNow: Make it cheaper");
    expect(t.sent.every((s) => s.job.round === 1)).toBe(true);
  });

  it("marks an unfinished answer when its tab is closed, and opens a new chat next round", async () => {
    const t = setup();
    await t.controller.ask("Plan a trip", ALL);
    t.controller.tabClosed(t.tabOf("gemini"));
    expect(t.controller.session().rounds[0].answers.gemini).toMatchObject({ status: "problem", problem: "tab-closed" });
    await t.controller.ask("Again", ["gemini"]);
    expect(t.opened.filter((o) => o.url.includes("gemini"))).toHaveLength(2);
  });

  it("retries one site in a new chat, never in the old one", async () => {
    const t = setup();
    await t.controller.ask("Plan a trip", ALL, "PACK");
    t.progress("chatgpt", 0, "problem");
    await t.controller.retry("chatgpt");
    const chatgptTabs = t.opened.filter((o) => o.url.includes("chatgpt"));
    expect(chatgptTabs).toHaveLength(2);
    expect(t.sent).toHaveLength(0);
    expect(t.controller.session().rounds[0].answers.chatgpt!.status).toBe("opening");
    expect(t.controller.takeJob(chatgptTabs[1].tabId)!.text).toBe("PACK\n\nPlan a trip");
  });

  it("continues with one AI by putting the prompt in its chat, unsent (D24)", async () => {
    const t = setup();
    await t.controller.ask("Plan a trip", ALL);
    expect(await t.controller.continueOnly("claude", "Make it cheaper")).toBe(true);
    expect(t.inserted).toEqual([{ tabId: t.tabOf("claude"), text: "Make it cheaper" }]);
    expect(t.focused).toEqual([t.tabOf("claude")]);
    expect(t.sent).toHaveLength(0); // nothing sent
  });

  it("opens and closes the chats", async () => {
    const t = setup();
    await t.controller.ask("Plan a trip", ALL);
    t.controller.openChat("claude");
    expect(t.focused).toEqual([t.tabOf("claude")]);
    t.controller.closeChats();
    expect(t.closed.sort()).toEqual(t.opened.map((o) => o.tabId).sort());
    expect(t.controller.hasChat("claude")).toBe(false);
  });
});

describe("roundText", () => {
  it("puts the pack above the prompt in the first round", () => {
    expect(roundText({ site: "claude", prompt: "Q", pack: "  P  " })).toBe("P\n\nQ");
    expect(roundText({ site: "claude", prompt: "Q", pack: "  " })).toBe("Q");
  });

  it("gives the picked site's new chat the pick as context", () => {
    const previousPick = { site: "claude" as const, markdown: "A" };
    expect(roundText({ site: "claude", prompt: "Q", previousPick })).toBe("Q");
    expect(roundText({ site: "claude", prompt: "Q", previousPick, hasOwnChat: false })).toContain("Here is the answer I chose, from Claude");
  });
});

describe("stored sessions", () => {
  it("keep finished answers and picks only, and change signature only when that changes", async () => {
    const { toStored, storeSignature, pickCounts } = await import("./compareSession");
    const t = setup();
    await t.controller.ask("Plan a trip", ALL);
    const sig0 = storeSignature(t.controller.session());
    t.progress("claude", 0, "writing", "Day 1");
    expect(storeSignature(t.controller.session())).toBe(sig0);
    t.progress("claude", 0, "done", "Day 1. Day 2.");
    expect(storeSignature(t.controller.session())).not.toBe(sig0);
    t.controller.pick("claude");
    const stored = toStored(t.controller.session(), 5);
    expect(stored.rounds[0]).toEqual({
      prompt: "Plan a trip",
      sites: ALL,
      answers: { claude: { status: "done", markdown: "Day 1. Day 2.", chatUrl: "https://claude/c/1" } },
      pick: "claude",
    });
    expect(pickCounts([stored, stored])).toEqual({ claude: 2 });
  });
});
