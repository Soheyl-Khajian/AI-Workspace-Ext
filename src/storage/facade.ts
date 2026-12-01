// src/storage/facade.ts
//
// Responsibility:
// Storage facade: the domain rules over the database.
//
// - Validates and normalizes input before delegating to the repo layer.
// - Owns domain rules (required fields, trimming, immutable-field protection).
// - Never talks to IndexedDB directly; all persistence goes through repos.
// - Records every successful mutation via recordCommit() as its last
//   act before resolving; reads, failed calls, same-target moves, and
//   getOrCreateProjectByName never record (see commitLog.ts).
//
// RUNS ONLY IN THE SERVICE WORKER (since v0.9). The database lives on
// the extension origin; content scripts reach this file through the
// storage client (index.ts) -> message -> storageServer.ts.
//
// Layering: storage client → message → storageServer → facade (this file) → repo → idb
//

import {
  insertProject,
  getAllProjects,
  deleteProject,
  getProjectById,
  getOrInsertProjectByName,
} from "./repo/projectsRepo";
import {
  insertItem,
  getItemsByProjectId,
  deleteItemById,
  deleteItemsByProjectId,
  getItemById,
  getAllItems,
  putItems,
  deleteItemsByIds,
} from "./repo/itemsRepo";
import {
  insertAllData as repoInsertAllData,
  replaceAllData as repoReplaceAllData,
} from "./repo/backupRepo";
import { planWorkspaceMerge } from "./mergePlan";

import type { Project } from "../models/project";
import type { Item, ItemMeta, ItemType } from "../models/item";
import { getCompareSessions, putCompareSession } from "./repo/compareRepo";
import type { StoredCompareSession } from "../models/compare";
import { recordCommit } from "./commitLog";

/* -------------------------------------------------------
   TYPES
------------------------------------------------------- */
/**
 * A raw, format-free snapshot of the entire dataset.
 * Used by export/import; wrapping it into a versioned backup
 * document (schemaVersion, etc.) is the caller's responsibility.
 */
export type WorkspaceSnapshot = {
  projects: Project[];
  items: Item[];
};

/* -------------------------------------------------------
   PROJECTS
------------------------------------------------------- */
export async function createProject(
  name: string,
  description?: string,
): Promise<Project> {
  if (name == null) {
    throw new Error("Project name is required (received null/undefined)");
  }
  const trimmedName = name.trim();
  if (trimmedName.length === 0) {
    throw new Error("Project name cannot be empty");
  }

  const project: Project = {
    id: crypto.randomUUID(),
    name: trimmedName,
    createdAt: Date.now(),
  };

  const trimmedDescription = description?.trim();
  if (trimmedDescription && trimmedDescription.length > 0) {
    project.description = trimmedDescription;
  }

  await insertProject(project);
  recordCommit();
  return project;
}

export async function listProjects(): Promise<Project[]> {
  return getAllProjects();
}

/**
 * Return the existing project with the given name, or create it if none
 * exists — atomically, so concurrent callers cannot create duplicates.
 *
 * Domain rules (id generation, trimming) live here; the atomic get-or-insert
 * mechanics live in the repo. The candidate is only persisted if no project
 * with the trimmed name already exists.
 */
export async function getOrCreateProjectByName(name: string): Promise<Project> {
  if (name == null) {
    throw new Error("Project name is required (received null/undefined)");
  }
  const trimmedName = name.trim();
  if (trimmedName.length === 0) {
    throw new Error("Project name cannot be empty");
  }

  const candidate: Project = {
    id: crypto.randomUUID(),
    name: trimmedName,
    createdAt: Date.now(),
  };

  // Deliberately NO recordCommit() here: every capture path that
  // resolves a project this way immediately follows with createItem,
  // which carries the count. Announcing both would double-charge
  // captures (see the auto-backup mutation definition).
  return getOrInsertProjectByName(trimmedName, candidate);
}

export async function deleteProjectCascade(projectId: string): Promise<void> {
  if (projectId == null) {
    throw new Error("project id is required (null/undefined)");
  }

  const trimmedProjectId = projectId.trim();
  if (trimmedProjectId.length === 0) {
    throw new Error("project id cannot be empty");
  }

  // Delete children first, then the project, so no items are orphaned.
  await deleteItemsByProjectId(trimmedProjectId);
  await deleteProject(trimmedProjectId);
  recordCommit();
}

export async function renameProject(
  projectId: string,
  name: string,
): Promise<Project> {
  if (projectId == null) {
    throw new Error("project id is required (null/undefined)");
  }
  const trimmedId = projectId.trim();
  if (trimmedId.length === 0) {
    throw new Error("project id cannot be empty");
  }

  if (name == null) {
    throw new Error("Project name is required (received null/undefined)");
  }
  const trimmedName = name.trim();
  if (trimmedName.length === 0) {
    throw new Error("Project name cannot be empty");
  }

  const existing = await getProjectById(trimmedId);
  if (existing === undefined) {
    throw new Error(`Project not found: ${projectId}`);
  }

  // Re-assert immutable fields after the spread to prevent accidental drift.
  const merged: Project = {
    ...existing,
    name: trimmedName,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: Date.now(),
  };

  await insertProject(merged);
  recordCommit();

  return merged;
}

/**
 * Set or clear a project's standing instructions (v0.11).
 *
 * - Trailing whitespace is trimmed; an empty result removes the field.
 * - Unchanged text is a no-op that records NO commit: the pack view
 *   saves when the field loses focus, which mustn't charge the
 *   auto-backup for an edit that changed nothing.
 */
export async function setProjectInstructions(
  projectId: string,
  instructions: string,
): Promise<Project> {
  if (projectId == null || projectId.trim().length === 0) {
    throw new Error("project id is required");
  }
  if (typeof instructions !== "string") {
    throw new Error("instructions must be text");
  }
  const existing = await getProjectById(projectId.trim());
  if (existing === undefined) {
    throw new Error(`Project not found: ${projectId}`);
  }

  const next = instructions.replace(/\s+$/, "");
  if ((existing.instructions ?? "") === next) return existing;

  const updated: Project = { ...existing, updatedAt: Date.now() };
  if (next.length > 0) updated.instructions = next;
  else delete updated.instructions;

  await insertProject(updated);
  recordCommit();
  return updated;
}

/* -------------------------------------------------------
   ITEMS
------------------------------------------------------- */
export async function createItem(
  projectId: string,
  type: ItemType,
  title: string,
  content: string,
  meta: ItemMeta,
): Promise<Item> {
  if (projectId == null) {
    throw new Error("projectId is required (null/undefined)");
  }

  const trimmedProjectId = projectId.trim();
  if (trimmedProjectId.length === 0) {
    throw new Error("projectId cannot be empty");
  }

  if (!type) {
    throw new Error("Item type is required");
  }

  if (!meta) {
    throw new Error("Item meta is required");
  }

  const normalizedTitle = (title ?? "").trim();
  const normalizedContent = content ?? "";

  const item: Item = {
    id: crypto.randomUUID(),
    projectId: trimmedProjectId,
    type,
    title: normalizedTitle,
    content: normalizedContent,
    createdAt: Date.now(),
    meta,
  };

  await insertItem(item);
  recordCommit();
  return item;
}

/**
 * Retrieve every item across all projects, newest-first.
 *
 * - Sorting lives here because the repo's getAllItems() is
 *   deliberately unordered; newest-first matches the per-project
 *   listing so the UI never disagrees with itself about order.
 * - Consumers: workspace-wide search snapshot (and any future
 *   cross-project views).
 */
export async function listAllItems(): Promise<Item[]> {
  const items = await getAllItems();

  // .sort() mutates in place; safe here because the array is a
  // fresh repo read that no other caller holds.
  items.sort((a, b) => b.createdAt - a.createdAt);

  return items;
}

export async function listItemsByProject(projectId: string): Promise<Item[]> {
  if (projectId == null) {
    throw new Error("projectId is required (null/undefined)");
  }

  const trimmedProjectId = projectId.trim();
  if (trimmedProjectId.length === 0) {
    throw new Error("projectId cannot be empty");
  }

  return getItemsByProjectId(trimmedProjectId);
}

/**
 * Apply a partial update to an existing Item record.
 *
 * Semantics:
 * - Loads the existing item from storage.
 * - Merges mutable fields from partialUpdate into the existing record.
 * - Immutable fields (id, projectId, createdAt) are always preserved
 *   regardless of what partialUpdate contains.
 * - Sets updatedAt to the current timestamp on every successful update.
 * - Persists the merged result using upsert semantics.
 *
 * Failure behavior:
 * - Throws if itemId is null, undefined, or empty.
 * - Throws if no item exists with the given itemId.
 * - Any IndexedDB error propagates as a rejected promise.
 *
 * Returns:
 * - The fully merged, persisted Item record.
 */
export async function updateItem(
  id: string,
  partialUpdate: Partial<Item>,
): Promise<Item> {
  if (id == null) {
    throw new Error("item id is required (null/undefined)");
  }

  const trimmedId = id.trim();
  if (trimmedId.length === 0) {
    throw new Error("item id cannot be empty");
  }

  const existing = await getItemById(trimmedId);
  if (existing === undefined) {
    throw new Error(`Item not found: ${id}`);
  }

  // Merge: apply caller-supplied fields over existing record.
  // Immutable fields are re-asserted after spread to prevent
  // accidental overwrites from partialUpdate.
  const merged: Item = {
    ...existing,
    ...partialUpdate,
    id: existing.id,
    projectId: existing.projectId,
    createdAt: existing.createdAt,
    updatedAt: Date.now(),
  };

  if (partialUpdate.title !== undefined) {
    merged.title = (partialUpdate.title ?? "").trim();
  }
  if (partialUpdate.content !== undefined) {
    merged.content = partialUpdate.content ?? "";
  }

  await insertItem(merged);
  recordCommit();

  return merged;
}

/**
 * Pin or unpin an item (v0.11): pinned items are always in their
 * project's context pack. Setting the current value is a no-op with
 * no commit.
 */
export async function setItemPinned(
  itemId: string,
  pinned: boolean,
): Promise<Item> {
  if (itemId == null || itemId.trim().length === 0) {
    throw new Error("item id is required");
  }
  if (typeof pinned !== "boolean") {
    throw new Error("pinned must be true or false");
  }
  const existing = await getItemById(itemId.trim());
  if (existing === undefined) {
    throw new Error(`Item not found: ${itemId}`);
  }
  if ((existing.pinned === true) === pinned) return existing;

  const updated: Item = { ...existing, updatedAt: Date.now() };
  if (pinned) updated.pinned = true;
  else delete updated.pinned;

  await insertItem(updated);
  recordCommit();
  return updated;
}

export async function moveItemToProject(
  itemId: string,
  targetProjectId: string,
): Promise<Item> {
  if (itemId == null) {
    throw new Error("item id is required (null/undefined)");
  }
  const trimmedId = itemId.trim();
  if (trimmedId.length === 0) {
    throw new Error("item id cannot be empty");
  }

  if (targetProjectId == null) {
    throw new Error("target project id is required (null/undefined)");
  }
  const trimmedTargetProjectId = targetProjectId.trim();
  if (trimmedTargetProjectId.length === 0) {
    throw new Error("target project id cannot be empty");
  }

  const existingItem = await getItemById(trimmedId);
  if (existingItem === undefined) {
    throw new Error(`Item not found: ${itemId}`);
  }

  const existingTargetProject = await getProjectById(trimmedTargetProjectId);
  if (existingTargetProject === undefined) {
    throw new Error(`Project not found: ${targetProjectId}`);
  }

  // Same-target move: the desired end state already holds — succeed
  // without rewriting the record, so updatedAt only changes when the
  // item actually moved.
  if (trimmedTargetProjectId === existingItem.projectId) {
    return existingItem;
  }

  // A move touches projectId and updatedAt — nothing else. Everything
  // else rides through from the stored record.
  const merged: Item = {
    ...existingItem,
    projectId: existingTargetProject.id,
    updatedAt: Date.now(),
  };

  await insertItem(merged);
  recordCommit();

  return merged;
}

export async function deleteItem(id: string): Promise<void> {
  if (id == null) {
    throw new Error("item id is required (null/undefined)");
  }

  const trimmedId = id.trim();
  if (trimmedId.length === 0) {
    throw new Error("item id cannot be empty");
  }

  await deleteItemById(trimmedId);
  recordCommit();
}

/* -------------------------------------------------------
   BULK ITEM EDITS (v0.13: selection bar)
   Each is ONE transaction and records at most ONE mutation. Every id
   is checked before anything is written: an unknown id writes nothing.
------------------------------------------------------- */

function normalizeIds(ids: string[]): string[] {
  if (!Array.isArray(ids)) throw new Error("item ids must be a list");
  const out: string[] = [];
  for (const id of ids) {
    if (typeof id !== "string" || id.trim().length === 0) {
      throw new Error("item id cannot be empty");
    }
    const trimmed = id.trim();
    if (!out.includes(trimmed)) out.push(trimmed);
  }
  return out;
}

async function loadItems(ids: string[]): Promise<Item[]> {
  const items: Item[] = [];
  for (const id of ids) {
    const item = await getItemById(id);
    if (item === undefined) throw new Error(`Item not found: ${id}`);
    items.push(item);
  }
  return items;
}

/** Delete several items at once. Returns how many were deleted. */
export async function deleteItems(ids: string[]): Promise<number> {
  const unique = normalizeIds(ids);
  if (unique.length === 0) return 0;
  await loadItems(unique);
  await deleteItemsByIds(unique);
  recordCommit();
  return unique.length;
}

/** Move several items to one project. Items already there are left alone. */
export async function moveItems(ids: string[], targetProjectId: string): Promise<Item[]> {
  const unique = normalizeIds(ids);
  if (targetProjectId == null || targetProjectId.trim().length === 0) {
    throw new Error("target project id cannot be empty");
  }
  const target = await getProjectById(targetProjectId.trim());
  if (target === undefined) throw new Error(`Project not found: ${targetProjectId}`);
  const items = await loadItems(unique);
  const now = Date.now();
  const moved = items
    .filter((item) => item.projectId !== target.id)
    .map((item) => ({ ...item, projectId: target.id, updatedAt: now }));
  if (moved.length === 0) return [];
  await putItems(moved);
  recordCommit();
  return moved;
}

/** Pin or unpin several items. Items already in that state are left alone. */
export async function setItemsPinned(ids: string[], pinned: boolean): Promise<Item[]> {
  const unique = normalizeIds(ids);
  if (typeof pinned !== "boolean") throw new Error("pinned must be true or false");
  const items = await loadItems(unique);
  const now = Date.now();
  const changed = items
    .filter((item) => (item.pinned === true) !== pinned)
    .map((item) => {
      const updated: Item = { ...item, updatedAt: now };
      if (pinned) updated.pinned = true;
      else delete updated.pinned;
      return updated;
    });
  if (changed.length === 0) return [];
  await putItems(changed);
  recordCommit();
  return changed;
}

/* -------------------------------------------------------
   BACKUP (export / import)
------------------------------------------------------- */
/* -------------------------------------------------------
   COMPARE SESSIONS (v0.14)
------------------------------------------------------- */
const SITES: readonly string[] = ["chatgpt", "claude", "gemini"];

/**
 * Save a Compare session (insert or replace by id). Validated here:
 * the Compare tab is our code, but the record outlives it.
 */
export async function saveCompareSession(session: StoredCompareSession): Promise<StoredCompareSession> {
  if (!session || typeof session.id !== "string" || !session.id.trim()) {
    throw new Error("A Compare session needs an id");
  }
  if (session.projectId !== null && typeof session.projectId !== "string") {
    throw new Error("A Compare session's project must be an id or null");
  }
  if (!Array.isArray(session.rounds)) throw new Error("A Compare session needs its rounds");
  for (const round of session.rounds) {
    if (typeof round.prompt !== "string") throw new Error("Each round needs its prompt");
    if (!Array.isArray(round.sites) || round.sites.some((s) => !SITES.includes(s))) {
      throw new Error("Each round needs known sites");
    }
    if (round.pick !== undefined && !round.sites.includes(round.pick)) {
      throw new Error("A round's pick must be one of its sites");
    }
  }
  const stored: StoredCompareSession = { ...session, updatedAt: Date.now() };
  await putCompareSession(stored);
  recordCommit();
  return stored;
}

/** Compare sessions, newest first: one project's, or all of them. */
export async function listCompareSessions(projectId?: string): Promise<StoredCompareSession[]> {
  return getCompareSessions(projectId);
}

/**
 * Read the entire dataset as a raw snapshot (all projects + all items).
 *
 * - Returns raw records only — no schemaVersion / format metadata.
 *   Wrapping this into a versioned backup document is the caller's job
 *   (see buildBackup), keeping storage free of format concerns.
 */
export async function exportAllData(): Promise<WorkspaceSnapshot> {
  const projects = await listProjects();
  const items = await getAllItems();
  return { projects, items };
}

/**
 * Replace the entire dataset with the provided projects and items.
 *
 * - Destructive: delegates to an atomic, all-or-nothing repo transaction.
 * - Only shallow-guards that inputs are arrays here; structural/shape
 *   validation of untrusted backup files belongs to parseBackup.
 */
export async function replaceAllData(
  projects: Project[],
  items: Item[],
): Promise<void> {
  if (!Array.isArray(projects) || !Array.isArray(items)) {
    throw new Error("replaceAllData requires both projects and items arrays");
  }

  await repoReplaceAllData(projects, items);
  recordCommit();
}

/**
 * Merge an incoming snapshot into the existing dataset WITHOUT
 * removing anything (the v0.9 legacy-workspace migration).
 *
 * - Non-destructive: existing records always win on id collision.
 * - The merge rules (id dedupe, Inbox folding) are planWorkspaceMerge's,
 *   a pure function; this door only reads, plans, and writes the plan
 *   in one atomic transaction.
 * - Records a commit only if something was actually added.
 */
export async function mergeWorkspace(
  incoming: WorkspaceSnapshot,
): Promise<{ projectsAdded: number; itemsAdded: number }> {
  if (!Array.isArray(incoming?.projects) || !Array.isArray(incoming?.items)) {
    throw new Error("mergeWorkspace requires both projects and items arrays");
  }

  const existing = await exportAllData();
  const plan = planWorkspaceMerge(existing, incoming);

  if (plan.projects.length === 0 && plan.items.length === 0) {
    return { projectsAdded: 0, itemsAdded: 0 };
  }

  await repoInsertAllData(plan.projects, plan.items);
  recordCommit();

  return { projectsAdded: plan.projects.length, itemsAdded: plan.items.length };
}
