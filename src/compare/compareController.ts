// src/compare/compareController.ts
// ------------------------------------------------------------
// COMPARE CONTROLLER (v0.14) — runs a session from the Compare tab
// ------------------------------------------------------------
//
// Responsibility:
// - open one chat tab per site (in the background, next to the
//   Compare tab) and hand each its job when it asks (COMPARE_TAKE_JOB)
// - later rounds go to the same tabs (COMPARE_RUN); a closed tab is
//   replaced by a new chat
// - fold progress into the session, and tell the view
// - Retry, pick, close the chats
//
// IMPORTANT:
// - NO DOM and NO chrome.*: tabs and messages come in as `deps`, so the
//   whole flow is tested without a browser
// - each job is handed out ONCE (a reloaded tab doesn't send again)
// ------------------------------------------------------------

import type { CompareJob, CompareProgressMessage } from "../background/messages";
import { NEW_CHAT_URLS } from "../background/pendingPacks";
import type { SiteId } from "../models/site";
import {
  addRound,
  applyProgress,
  currentRound,
  failAnswer,
  newSession,
  resetAnswer,
  roundText,
  setPick,
  type CompareSession,
} from "./compareSession";

export type CompareDeps = {
  /** Open a background tab next to the Compare tab; its id, or undefined. */
  openTab: (url: string) => Promise<number | undefined>;
  sendToTab: (tabId: number, job: CompareJob) => Promise<void>;
  /** Put text in a chat tab's prompt box without sending (D24); the result. */
  insertInTab: (tabId: number, text: string) => Promise<string | undefined>;
  focusTab: (tabId: number) => void;
  closeTab: (tabId: number) => void;
  newId: () => string;
  now: () => number;
  onChange: (session: CompareSession) => void;
};

export type CompareController = ReturnType<typeof createCompareController>;

export function createCompareController(deps: CompareDeps, projectId: string | null = null) {
  let session = newSession(deps.newId(), projectId, deps.now());
  /** The chat tab of each site, for later rounds. */
  const tabs: Partial<Record<SiteId, number>> = {};
  /** Jobs waiting for their new tab to ask. */
  const pending = new Map<number, CompareJob>();
  /** The first round's context pack, for a Retry in that round. */
  let firstPack: string | undefined;

  const update = (next: CompareSession) => {
    session = next;
    deps.onChange(session);
  };

  async function dispatch(site: SiteId, job: CompareJob, fresh: boolean): Promise<void> {
    const existing = tabs[site];
    if (!fresh && existing !== undefined) {
      try {
        await deps.sendToTab(existing, job);
        return;
      } catch {
        delete tabs[site]; // gone: open a new chat below
      }
    }
    const tabId = await deps.openTab(NEW_CHAT_URLS[site]);
    if (tabId === undefined) {
      update(failAnswer(session, job.round, site, "tab-closed"));
      return;
    }
    tabs[site] = tabId;
    pending.set(tabId, job);
  }

  /**
   * Ask the chosen sites. The first round may carry the context pack;
   * later rounds (D25) carry the previous round's pick to the others.
   */
  async function ask(prompt: string, sites: SiteId[], pack?: string): Promise<void> {
    const previous = currentRound(session);
    const pickSite = previous?.pick;
    const pickMarkdown = pickSite ? previous?.answers[pickSite]?.markdown : undefined;
    update(addRound(session, prompt, sites));
    const round = session.rounds.length - 1;
    if (round === 0) firstPack = pack;
    await Promise.all(
      sites.map((site) => {
        const text = roundText({
          site,
          prompt,
          pack: round === 0 ? pack : undefined,
          previousPick:
            pickSite && pickMarkdown !== undefined ? { site: pickSite, markdown: pickMarkdown } : undefined,
          hasOwnChat: tabs[site] !== undefined,
        });
        return dispatch(site, { sessionId: session.id, round, site, text }, false);
      }),
    );
  }

  /** A chat tab asks for its job. Handed out once. */
  function takeJob(tabId: number | undefined): CompareJob | null {
    if (tabId === undefined) return null;
    const job = pending.get(tabId) ?? null;
    pending.delete(tabId);
    return job;
  }

  function progress(message: CompareProgressMessage): void {
    update(applyProgress(session, message));
  }

  function tabClosed(tabId: number): void {
    pending.delete(tabId);
    const site = (Object.keys(tabs) as SiteId[]).find((s) => tabs[s] === tabId);
    if (!site) return;
    delete tabs[site];
    update(failAnswer(session, session.rounds.length - 1, site, "tab-closed"));
  }

  /**
   * Run one site's answer again, in a NEW chat: the old one may already
   * have the prompt, and sending it there again would duplicate it.
   */
  async function retry(site: SiteId): Promise<void> {
    const round = session.rounds.length - 1;
    const r = session.rounds[round];
    if (!r?.answers[site]) return;
    const old = tabs[site];
    if (old !== undefined) pending.delete(old);
    delete tabs[site];
    update(resetAnswer(session, round, site));
    const previous = session.rounds[round - 1];
    const pickSite = previous?.pick;
    const pickMarkdown = pickSite ? previous?.answers[pickSite]?.markdown : undefined;
    const text = roundText({
      site,
      prompt: r.prompt,
      pack: round === 0 ? firstPack : undefined,
      previousPick: pickSite && pickMarkdown !== undefined ? { site: pickSite, markdown: pickMarkdown } : undefined,
      hasOwnChat: false, // Retry always opens a new chat
    });
    await dispatch(site, { sessionId: session.id, round, site, text }, true);
  }

  function pick(site: SiteId): void {
    update(setPick(session, session.rounds.length - 1, site));
  }

  /**
   * D24: continue with one AI as an ordinary chat: its tab, with the
   * prompt in the box, NOT sent. False when its chat is gone.
   */
  async function continueOnly(site: SiteId, prompt: string): Promise<boolean> {
    const tabId = tabs[site];
    if (tabId === undefined) return false;
    let result: string | undefined;
    try {
      result = await deps.insertInTab(tabId, prompt);
    } catch {
      return false;
    }
    deps.focusTab(tabId);
    return result === "inserted";
  }

  function openChat(site: SiteId): void {
    const tabId = tabs[site];
    if (tabId !== undefined) deps.focusTab(tabId);
  }

  function closeChats(): void {
    for (const site of Object.keys(tabs) as SiteId[]) {
      const tabId = tabs[site];
      if (tabId !== undefined) deps.closeTab(tabId);
      delete tabs[site];
    }
    pending.clear();
  }

  return {
    session: () => session,
    hasChat: (site: SiteId) => tabs[site] !== undefined,
    ask,
    takeJob,
    progress,
    tabClosed,
    retry,
    pick,
    continueOnly,
    openChat,
    closeChats,
  };
}
