// src/content/compareJob.ts
// ------------------------------------------------------------
// COMPARE: THE CHAT-TAB SIDE (v0.14, docs/design/v0.14-compare.md)
// ------------------------------------------------------------
//
// Responsibility:
// - run one Compare job in this chat tab: wait for the prompt box, put
//   the prompt in it, press Send (D16), then watch the reply and report
//   its progress to the Compare tab until it is done
// - say clearly what went wrong when it can't (CompareProblem)
//
// IMPORTANT:
// - Send is pressed ONCE per job and never retried (adapter.send
//   verifies; "not-sent" may still be sending, a second click could
//   send twice). Retry is always the user's click in the Compare tab.
// - Reads the page only through the SiteAdapter.
// - Only Compare jobs come here; nothing else in the extension sends.
//
// Data flow:
//   bootstrap -> initCompareJobs(adapter)
//     -> COMPARE_TAKE_JOB (once, on load) / COMPARE_RUN (later rounds)
//     -> runCompareJob -> COMPARE_PROGRESS ... -> "done" | "problem"
// ------------------------------------------------------------

import type {
  AiwMessage,
  CompareJob,
  CompareProblem,
  CompareProgressMessage,
  CompareStatus,
} from "../background/messages";
import type { ChatMessage, SiteAdapter } from "../sites/types";

export type CompareTimings = {
  /** How long the prompt box may take to appear. */
  composerWaitMs: number;
  /**
   * After it appears, give the site's editor this long to get ready:
   * live (Dec 2026), Gemini's box appeared before its editor took a
   * paste when three new chats loaded at once.
   */
  composerSettleMs: number;
  /** Insert attempts (replace mode, so a retry can't duplicate text). */
  insertAttempts: number;
  /** How often the reply is read while it is written. */
  watchEveryMs: number;
  /** Unchanged this long (and not streaming) = done. */
  doneStableMs: number;
  /**
   * In a HIDDEN tab, unchanged this long = done even if the site still
   * marks the reply as being written: Gemini only clears its marker
   * when the tab is shown (live, Dec 2026).
   */
  hiddenDoneMs: number;
  /** After a settled "done", keep watching this long for late text. */
  afterDoneMs: number;
  /** After an UNSETTLED "done" (hidden tab), keep watching this long. */
  unsettledFollowMs: number;
  /** No reply at all this long after sending = a problem. */
  noReplyMs: number;
  /** A reply that stops growing this long, still "streaming" = stalled. */
  stalledMs: number;
};

export const COMPARE_TIMINGS: CompareTimings = {
  composerWaitMs: 15_000,
  composerSettleMs: 1_000,
  insertAttempts: 3,
  watchEveryMs: 500,
  doneStableMs: 1_500,
  hiddenDoneMs: 10_000,
  afterDoneMs: 60_000,
  unsettledFollowMs: 30 * 60_000,
  noReplyMs: 90_000,
  stalledMs: 60_000,
};

export type CompareJobDeps = {
  adapter: SiteAdapter;
  post: (progress: CompareProgressMessage) => void;
  doc?: Document;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  timings?: Partial<CompareTimings>;
  /** True once a newer job is waiting: stop following late text. */
  superseded?: () => boolean;
};

/** A page that is not a usable chat, judged from what any site shows. */
export function pageProblem(doc: Document): CompareProblem | null {
  if (/just a moment|attention required|verify you are human/i.test(doc.title)) {
    return "site-check";
  }
  const path = doc.location?.pathname ?? "";
  if (/(^|\/)(log-?in|sign-?in|auth)(\/|$)/i.test(path)) return "not-logged-in";
  return null;
}

const assistants = (adapter: SiteAdapter): ChatMessage[] =>
  adapter.listMessages().filter((m) => m.role === "assistant");

export async function runCompareJob(job: CompareJob, deps: CompareJobDeps): Promise<CompareStatus> {
  const t: CompareTimings = { ...COMPARE_TIMINGS, ...deps.timings };
  const doc = deps.doc ?? document;
  const now = deps.now ?? Date.now;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const { adapter } = deps;

  const report = (status: CompareStatus, markdown = "", problem?: CompareProblem, unsettled = false) =>
    deps.post({
      ...(unsettled ? { unsettled: true } : {}),
      type: "COMPARE_PROGRESS",
      sessionId: job.sessionId,
      round: job.round,
      site: job.site,
      status,
      markdown,
      chatUrl: doc.location?.href ?? "",
      problem,
      hidden: doc.visibilityState === "hidden",
    });
  const fail = (problem: CompareProblem, markdown = ""): CompareStatus => {
    report("problem", markdown, problem);
    return "problem";
  };
  const devDebug = (): string | undefined => {
    if (!__AIW_DEV__) return undefined;
    const box = adapter.composer();
    const text = box?.textContent ?? "";
    const all = adapter.listMessages();
    return JSON.stringify({
      users: all.filter((m) => m.role === "user").length,
      assistants: all.filter((m) => m.role === "assistant").length,
      lastStreaming: all[all.length - 1]?.isStreaming ?? null,
      visibility: doc.visibilityState,
      box: !!box,
      boxChars: text.length,
      boxStart: text.slice(0, 30),
      focus: doc.hasFocus(),
      active: doc.activeElement?.tagName ?? null,
      boxIsActive: !!box && (doc.activeElement === box || box.contains(doc.activeElement)),
    });
  };

  report("sending");

  // 1. The prompt box (sites render it a moment after load).
  const composerDeadline = now() + t.composerWaitMs;
  while (!adapter.composer()) {
    const problem = pageProblem(doc);
    if (problem && problem !== "site-check") return fail(problem);
    if (now() >= composerDeadline) return fail(problem ?? "no-composer");
    await sleep(250);
  }

  // 2. The prompt. Replace, so nothing left in the box mixes in, and so
  // trying again can't put the text in twice.
  await sleep(t.composerSettleMs);
  const before = assistants(adapter).length;
  let inserted = await adapter.insertIntoComposer(job.text, "replace");
  for (let attempt = 1; inserted === "failed" && attempt < t.insertAttempts; attempt++) {
    await sleep(t.composerSettleMs);
    inserted = await adapter.insertIntoComposer(job.text, "replace");
  }
  if (inserted !== "inserted") {
    if (__AIW_DEV__) {
      deps.post({
        type: "COMPARE_PROGRESS", sessionId: job.sessionId, round: job.round, site: job.site,
        status: "problem", markdown: "", chatUrl: doc.location?.href ?? "",
        problem: inserted === "no-composer" ? "no-composer" : "insert-failed",
        hidden: doc.visibilityState === "hidden", debug: devDebug(),
      });
      return "problem";
    }
    return fail(inserted === "no-composer" ? "no-composer" : "insert-failed");
  }

  // 3. Send (D16): once, verified, never retried.
  const sent = await adapter.send();
  if (sent === "no-button") return fail("no-send-button");
  if (sent === "not-sent") return fail("not-sent");

  // 4. Watch the reply until it is done.
  const sentAt = now();
  let last = "";
  let changedAt = now();
  report("writing");
  let beatAt = now();
  for (;;) {
    await sleep(t.watchEveryMs);
    if (__AIW_DEV__ && now() - beatAt >= 10_000) {
      beatAt = now();
      deps.post({
        type: "COMPARE_PROGRESS", sessionId: job.sessionId, round: job.round, site: job.site,
        status: "writing", markdown: last, chatUrl: doc.location?.href ?? "",
        hidden: doc.visibilityState === "hidden", debug: devDebug(),
      });
    }
    const list = assistants(adapter);
    const reply = list.length > before ? list[list.length - 1] : null;
    const markdown = reply?.toMarkdown().trim() ?? "";

    if (markdown !== last) {
      last = markdown;
      changedAt = now();
      report("writing", markdown);
      continue;
    }
    const quietFor = now() - changedAt;
    const hidden = doc.visibilityState === "hidden";
    if (
      markdown &&
      reply &&
      ((!reply.isStreaming && quietFor >= t.doneStableMs) || (hidden && quietFor >= t.hiddenDoneMs))
    ) {
      // The site may still say it's writing (a hidden tab): unsettled.
      let unsettled = reply.isStreaming;
      report("done", markdown, undefined, unsettled);
      // Follow it: a site that was still writing after all (a long
      // pause), or that finishes rendering once its tab is shown, sends
      // more. An unsettled answer is followed until the site settles.
      const until = now() + (unsettled ? t.unsettledFollowMs : t.afterDoneMs);
      while (now() < until && !deps.superseded?.()) {
        await sleep(t.watchEveryMs);
        const later = assistants(adapter);
        const latest = later.length > before ? later[later.length - 1] : null;
        const text = latest?.toMarkdown().trim() ?? "";
        const settledNow = unsettled && latest !== null && !latest.isStreaming;
        if ((text && text !== last) || settledNow) {
          last = text || last;
          if (settledNow) unsettled = false;
          report("done", last, undefined, unsettled);
        }
        if (latest && !latest.isStreaming && doc.visibilityState !== "hidden") break;
      }
      return "done";
    }
    if (!markdown && now() - sentAt >= t.noReplyMs) return fail("no-reply");
    if (markdown && quietFor >= t.stalledMs) return fail("stalled", markdown);
  }
}

/**
 * Wires this chat tab to Compare: asks once whether the Compare tab
 * opened it with a job, and takes later rounds' jobs as they come.
 * One job at a time; a new round's job waits for the running one.
 */
export function initCompareJobs(adapter: SiteAdapter | null): void {
  if (!adapter || typeof chrome === "undefined" || !chrome.runtime?.sendMessage) return;
  let queue: Promise<unknown> = Promise.resolve();
  let waiting = 0;
  const post = (progress: CompareProgressMessage) =>
    void chrome.runtime.sendMessage(progress).catch(() => undefined);
  const run = (job: CompareJob) => {
    waiting += 1;
    queue = queue
      .then(() => {
        waiting -= 1;
        // A newer job ends the previous one's after-done watching.
        return runCompareJob(job, { adapter, post, superseded: () => waiting > 0 });
      })
      .catch(() => undefined);
  };

  chrome.runtime.onMessage.addListener((message: AiwMessage, _sender, sendResponse) => {
    if (message.type === "COMPARE_RUN") run(message.job);
    // D24: continuing with one AI only puts the prompt in; never sends.
    if (message.type === "COMPARE_INSERT") {
      void adapter.insertIntoComposer(message.text, "replace").then(sendResponse, () => sendResponse("failed"));
      return true;
    }
    return undefined;
  });

  void chrome.runtime
    .sendMessage({ type: "COMPARE_TAKE_JOB" } satisfies AiwMessage)
    .then((job: CompareJob | null | undefined) => {
      if (job) run(job);
    })
    .catch(() => undefined);
}
