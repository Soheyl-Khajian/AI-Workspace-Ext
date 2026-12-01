// src/models/compare.ts
// ------------------------------------------------------------
// A STORED COMPARE SESSION (v0.14)
// ------------------------------------------------------------
//
// What a Compare session leaves behind: each round's prompt, the
// answers as they finished, and the pick. Stored in the
// `compareSessions` IndexedDB store (DB v3), one record per session,
// updated as rounds finish and picks are made. The pick itself is ALSO
// saved as an ordinary item in the project, which is what backups
// carry; the sessions feed the leaderboard (roadmap v0.19).
// ------------------------------------------------------------

import type { SiteId } from "./site";

export type StoredAnswer = {
  /** "done", or "problem" when it never finished. */
  status: "done" | "problem";
  markdown: string;
  chatUrl: string;
};

export type StoredRound = {
  prompt: string;
  sites: SiteId[];
  answers: Partial<Record<SiteId, StoredAnswer>>;
  pick?: SiteId;
};

export type StoredCompareSession = {
  id: string;
  /** The project it was asked in (null: none was current). */
  projectId: string | null;
  createdAt: number;
  updatedAt: number;
  rounds: StoredRound[];
};
