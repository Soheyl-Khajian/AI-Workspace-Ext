// src/compare/compareSession.ts
// ------------------------------------------------------------
// COMPARE SESSION MODEL (v0.14) — pure
// ------------------------------------------------------------
//
// Responsibility:
// - the shape of a Compare session: rounds, and per round one answer
//   per site with its status
// - how progress from the chat tabs changes it (applyProgress)
// - the text each site gets in a round (roundText, D25)
//
// IMPORTANT:
// - NO chrome.*, NO DOM, NO storage: plain data in, plain data out
// ------------------------------------------------------------

import type {
  CompareProblem,
  CompareProgressMessage,
  CompareStatus,
} from "../background/messages";
import { SITE_LABELS, type SiteId } from "../models/site";
import type { StoredCompareSession, StoredRound } from "../models/compare";

export type AnswerStatus = "opening" | CompareStatus;

export type Answer = {
  status: AnswerStatus;
  markdown: string;
  chatUrl: string;
  problem?: CompareProblem | "tab-closed";
  /** Done, but the site still marked it as being written (hidden tab). */
  unsettled?: boolean;
  /** Development builds only: the chat tab's diagnostics. */
  debug?: string;
  /** How many updates arrived, and how many of them from a hidden tab. */
  updates: number;
  hiddenUpdates: number;
};

export type Round = {
  prompt: string;
  sites: SiteId[];
  answers: Partial<Record<SiteId, Answer>>;
  pick?: SiteId;
};

export type CompareSession = {
  id: string;
  createdAt: number;
  projectId: string | null;
  rounds: Round[];
};

export function newSession(id: string, projectId: string | null, now: number): CompareSession {
  return { id, createdAt: now, projectId, rounds: [] };
}

const opening = (): Answer => ({ status: "opening", markdown: "", chatUrl: "", updates: 0, hiddenUpdates: 0 });

export function addRound(session: CompareSession, prompt: string, sites: SiteId[]): CompareSession {
  const answers: Partial<Record<SiteId, Answer>> = {};
  for (const site of sites) answers[site] = opening();
  return { ...session, rounds: [...session.rounds, { prompt, sites, answers }] };
}

export const currentRound = (session: CompareSession): Round | null =>
  session.rounds[session.rounds.length - 1] ?? null;

/** Apply one COMPARE_PROGRESS. Anything for another session or round is ignored. */
export function applyProgress(session: CompareSession, progress: CompareProgressMessage): CompareSession {
  if (progress.sessionId !== session.id) return session;
  const round = session.rounds[progress.round];
  const answer = round?.answers[progress.site];
  if (!round || !answer) return session;
  // A finished answer stays finished (a late "writing" can't undo it);
  // a "done" with newer text (the site paused, then wrote more) updates it.
  if (answer.status === "problem") return session;
  if (answer.status === "done" && progress.status !== "done") return session;
  const next: Answer = {
    status: progress.status,
    // "sending" carries no text; keep what we have.
    markdown: progress.markdown || answer.markdown,
    chatUrl: progress.chatUrl || answer.chatUrl,
    problem: progress.problem,
    debug: progress.debug ?? answer.debug,
    unsettled: progress.status === "done" ? progress.unsettled === true : undefined,
    updates: answer.updates + 1,
    hiddenUpdates: answer.hiddenUpdates + (progress.hidden ? 1 : 0),
  };
  return replaceAnswer(session, progress.round, progress.site, next);
}

/** Mark an unfinished answer as a problem (e.g. its tab was closed). */
export function failAnswer(
  session: CompareSession,
  roundIndex: number,
  site: SiteId,
  problem: Answer["problem"],
): CompareSession {
  const answer = session.rounds[roundIndex]?.answers[site];
  if (!answer || answer.status === "done" || answer.status === "problem") return session;
  return replaceAnswer(session, roundIndex, site, { ...answer, status: "problem", problem });
}

/** Start one site's answer again (Retry). */
export function resetAnswer(session: CompareSession, roundIndex: number, site: SiteId): CompareSession {
  if (!session.rounds[roundIndex]?.answers[site]) return session;
  return replaceAnswer(session, roundIndex, site, opening());
}

export function setPick(session: CompareSession, roundIndex: number, site: SiteId): CompareSession {
  const rounds = session.rounds.map((r, i) => (i === roundIndex ? { ...r, pick: site } : r));
  return { ...session, rounds };
}

function replaceAnswer(session: CompareSession, roundIndex: number, site: SiteId, answer: Answer): CompareSession {
  const rounds = session.rounds.map((r, i) =>
    i === roundIndex ? { ...r, answers: { ...r.answers, [site]: answer } } : r,
  );
  return { ...session, rounds };
}

export const isFinished = (a: Answer | undefined) => a?.status === "done" || a?.status === "problem";

/**
 * What one site is sent in a round.
 * - First round: the context pack (if any), then the prompt.
 * - Later rounds (D25): the site whose answer was picked gets just the
 *   prompt (its chat already has that answer); the others first get
 *   the picked answer as context. So does the picked site when its chat
 *   is gone and this is a new one (`hasOwnChat: false`).
 */
export function roundText(input: {
  site: SiteId;
  prompt: string;
  pack?: string;
  previousPick?: { site: SiteId; markdown: string };
  hasOwnChat?: boolean;
}): string {
  const { site, prompt, pack, previousPick, hasOwnChat = true } = input;
  if (previousPick && (previousPick.site !== site || !hasOwnChat)) {
    return (
      `Here is the answer I chose, from ${SITE_LABELS[previousPick.site]}:\n\n` +
      `${previousPick.markdown}\n\n---\n\nNow: ${prompt}`
    );
  }
  if (pack && pack.trim()) return `${pack.trim()}\n\n${prompt}`;
  return prompt;
}

/** What is stored of a session: finished answers and picks only. */
export function toStored(session: CompareSession, now: number): StoredCompareSession {
  const rounds: StoredRound[] = session.rounds.map((round) => {
    const answers: StoredRound["answers"] = {};
    for (const site of round.sites) {
      const a = round.answers[site];
      if (a && (a.status === "done" || a.status === "problem")) {
        answers[site] = { status: a.status, markdown: a.markdown, chatUrl: a.chatUrl };
      }
    }
    return { prompt: round.prompt, sites: round.sites, answers, ...(round.pick ? { pick: round.pick } : {}) };
  });
  return { id: session.id, projectId: session.projectId, createdAt: session.createdAt, updatedAt: now, rounds };
}

/**
 * Changes worth storing: an answer finishing, a pick, a new round. Not
 * every streamed word (each save tells every open tab the workspace
 * changed).
 */
export function storeSignature(session: CompareSession): string {
  return JSON.stringify(
    session.rounds.map((r) => [r.pick ?? null, r.sites.map((s) => (isFinished(r.answers[s]) ? r.answers[s]!.status : "-"))]),
  );
}

/** How often each site's answer was picked, across stored sessions. */
export function pickCounts(sessions: StoredCompareSession[]): Partial<Record<SiteId, number>> {
  const counts: Partial<Record<SiteId, number>> = {};
  for (const s of sessions) for (const r of s.rounds) if (r.pick) counts[r.pick] = (counts[r.pick] ?? 0) + 1;
  return counts;
}
