// src/storage/index.ts
// ------------------------------------------------------------
// STORAGE CLIENT (PUBLIC STORAGE API FOR CONTENT SCRIPTS)
// ------------------------------------------------------------
//
// Responsibility:
// - the same public storage API the UI has always imported, now
//   answered by the service worker, which owns the database on the
//   extension origin (one workspace across every supported site)
// - each function sends ONE StorageCallMessage and resolves with the
//   facade's return value, or rejects with the facade's own error
//   message (validation text reaches the UI word for word)
// - announces notifyMutation() on the local, UI-facing bus whenever
//   the server reports the call committed a mutation, so auto-backup
//   and every other subscriber behave exactly as before v0.9
//
// IMPORTANT:
// - NO domain rules here: validation, trimming, cascades and Inbox
//   logic stay in facade.ts. This file only forwards.
// - imports from facade/storageServer are TYPE-ONLY: the database
//   code is never bundled into the content script.
//
// Layering: UI / controllers → storage client (this file) → message
//           → storageServer → facade → repo → idb
// ------------------------------------------------------------

import type { Project } from "../models/project";
import type { Item, ItemMeta, ItemType } from "../models/item";
import type { WorkspaceSnapshot } from "./facade";
import type { StoredCompareSession } from "../models/compare";
import type { StorageOp, StorageOps } from "./storageServer";
import { notifyMutation } from "./mutationEvents";
import { getStorageTransport } from "./storageTransport";

export type { WorkspaceSnapshot } from "./facade";

type Result<K extends StorageOp> = Awaited<ReturnType<StorageOps[K]>>;

async function call<K extends StorageOp>(
  op: K,
  ...args: Parameters<StorageOps[K]>
): Promise<Result<K>> {
  const response = await getStorageTransport()({
    type: "STORAGE_CALL",
    op,
    args,
  });

  if (response === undefined || response === null) {
    throw new Error(
      "The extension didn't answer. If it was just updated, reload this page.",
    );
  }
  if (!response.ok) {
    throw new Error(response.error);
  }
  if (response.mutated) {
    notifyMutation();
  }

  return response.value as Result<K>;
}

/* -------------------------------------------------------
   PROJECTS
------------------------------------------------------- */
export function createProject(
  name: string,
  description?: string,
): Promise<Project> {
  return call("createProject", name, description);
}

export function listProjects(): Promise<Project[]> {
  return call("listProjects");
}

export function getOrCreateProjectByName(name: string): Promise<Project> {
  return call("getOrCreateProjectByName", name);
}

export async function deleteProjectCascade(projectId: string): Promise<void> {
  await call("deleteProjectCascade", projectId);
}

export function renameProject(
  projectId: string,
  name: string,
): Promise<Project> {
  return call("renameProject", projectId, name);
}

export function setProjectInstructions(
  projectId: string,
  instructions: string,
): Promise<Project> {
  return call("setProjectInstructions", projectId, instructions);
}

/* -------------------------------------------------------
   ITEMS
------------------------------------------------------- */
export function createItem(
  projectId: string,
  type: ItemType,
  title: string,
  content: string,
  meta: ItemMeta,
): Promise<Item> {
  return call("createItem", projectId, type, title, content, meta);
}

export function listAllItems(): Promise<Item[]> {
  return call("listAllItems");
}

export function listItemsByProject(projectId: string): Promise<Item[]> {
  return call("listItemsByProject", projectId);
}

export function updateItem(
  id: string,
  partialUpdate: Partial<Item>,
): Promise<Item> {
  return call("updateItem", id, partialUpdate);
}

export function moveItemToProject(
  itemId: string,
  targetProjectId: string,
): Promise<Item> {
  return call("moveItemToProject", itemId, targetProjectId);
}

export function setItemPinned(itemId: string, pinned: boolean): Promise<Item> {
  return call("setItemPinned", itemId, pinned);
}

export async function deleteItem(id: string): Promise<void> {
  await call("deleteItem", id);
}

/** v0.13 bulk edits: one transaction, one mutation each. */
export function deleteItems(ids: string[]): Promise<number> {
  return call("deleteItems", ids);
}

export function moveItems(ids: string[], targetProjectId: string): Promise<Item[]> {
  return call("moveItems", ids, targetProjectId);
}

export function setItemsPinned(ids: string[], pinned: boolean): Promise<Item[]> {
  return call("setItemsPinned", ids, pinned);
}

/* -------------------------------------------------------
   COMPARE SESSIONS (v0.14)
------------------------------------------------------- */
export function saveCompareSession(session: StoredCompareSession): Promise<StoredCompareSession> {
  return call("saveCompareSession", session);
}

export function listCompareSessions(projectId?: string): Promise<StoredCompareSession[]> {
  return projectId === undefined ? call("listCompareSessions") : call("listCompareSessions", projectId);
}

/* -------------------------------------------------------
   BACKUP (export / import)
------------------------------------------------------- */
export function exportAllData(): Promise<WorkspaceSnapshot> {
  return call("exportAllData");
}

export async function replaceAllData(
  projects: Project[],
  items: Item[],
): Promise<void> {
  await call("replaceAllData", projects, items);
}
