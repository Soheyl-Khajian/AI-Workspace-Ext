// src/storage/mergePlan.ts
// ------------------------------------------------------------
// WORKSPACE MERGE PLAN (PURE)
// ------------------------------------------------------------
//
// Responsibility:
// - decide which incoming projects and items to ADD to an existing
//   dataset, without ever changing or removing an existing record
//
// Rules:
// 1. Existing records win: an incoming project or item whose id
//    already exists is skipped (ids are UUIDs, so a collision means
//    "the same record", e.g. the migration ran before).
// 2. Inbox folding: if the existing dataset already has an Inbox,
//    every incoming project named Inbox (with a different id) is
//    NOT added; its items are re-pointed at the existing Inbox, so
//    the user never ends up with two Inboxes. "Which Inbox" uses the
//    same rule as getOrInsertProjectByName: oldest createdAt, then
//    lowest id.
// 3. Everything else rides through verbatim, including items whose
//    project is missing. Dropping data is never this function's call.
//
// IMPORTANT:
// - PURE: inputs -> plan. No storage, no clock, no ids minted.
// ------------------------------------------------------------

import type { Project } from "../models/project";
import type { Item } from "../models/item";

export const INBOX_PROJECT_NAME = "Inbox";

type Snapshot = { projects: Project[]; items: Item[] };

export type WorkspaceMergePlan = {
  /** Incoming projects to insert. */
  projects: Project[];
  /** Incoming items to insert (projectId already re-pointed). */
  items: Item[];
};

function pickCanonicalInbox(projects: Project[]): Project | undefined {
  let match: Project | undefined;
  for (const project of projects) {
    if (project.name !== INBOX_PROJECT_NAME) continue;
    if (
      match === undefined ||
      project.createdAt < match.createdAt ||
      (project.createdAt === match.createdAt && project.id < match.id)
    ) {
      match = project;
    }
  }
  return match;
}

export function planWorkspaceMerge(
  existing: Snapshot,
  incoming: Snapshot,
): WorkspaceMergePlan {
  const existingProjectIds = new Set(existing.projects.map((p) => p.id));
  const existingItemIds = new Set(existing.items.map((i) => i.id));
  const existingInbox = pickCanonicalInbox(existing.projects);

  // incoming project id -> the id its items should point at
  const redirect = new Map<string, string>();
  const projects: Project[] = [];

  for (const project of incoming.projects) {
    if (existingProjectIds.has(project.id)) continue;

    if (
      existingInbox !== undefined &&
      project.name.trim() === INBOX_PROJECT_NAME
    ) {
      redirect.set(project.id, existingInbox.id);
      continue;
    }

    projects.push(project);
  }

  const items: Item[] = [];
  for (const item of incoming.items) {
    if (existingItemIds.has(item.id)) continue;

    const target = redirect.get(item.projectId);
    items.push(target === undefined ? item : { ...item, projectId: target });
  }

  return { projects, items };
}
