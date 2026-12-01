// src/storage/storageServer.ts
// ------------------------------------------------------------
// STORAGE SERVER (SERVICE-WORKER SIDE OF THE STORAGE RPC)
// ------------------------------------------------------------
//
// Responsibility:
// - the explicit table of facade operations a content script may
//   call (STORAGE_OPS); nothing outside it is reachable by message
// - run each call ONE AT A TIME (runExclusive) and answer with a
//   serializable StorageCallResponse: the value, or the error's
//   message, plus whether the call committed a mutation
//
// IMPORTANT:
// - NO chrome.* calls: the service worker owns messaging and
//   broadcasting; this module is plain async code, so tests drive it
//   in-process (see src/test/storageTransport.setup.ts)
// - errors never escape: a rejected facade call becomes
//   { ok: false, error } so the client can rethrow it word for word
//
// Why one at a time:
// - "did this call mutate" is read off the commit counter before and
//   after the call; with calls serialized that answer is exact
// - every tab on every site now shares ONE database, so serializing
//   also removes cross-tab interleaving (e.g. two tabs racing to
//   create the Inbox)
// ------------------------------------------------------------

import * as facade from "./facade";
import { getCommitCount } from "./commitLog";

export const STORAGE_OPS = {
  createProject: facade.createProject,
  listProjects: facade.listProjects,
  getOrCreateProjectByName: facade.getOrCreateProjectByName,
  deleteProjectCascade: facade.deleteProjectCascade,
  renameProject: facade.renameProject,
  setProjectInstructions: facade.setProjectInstructions,
  createItem: facade.createItem,
  listAllItems: facade.listAllItems,
  listItemsByProject: facade.listItemsByProject,
  updateItem: facade.updateItem,
  moveItemToProject: facade.moveItemToProject,
  deleteItem: facade.deleteItem,
  setItemPinned: facade.setItemPinned,
  deleteItems: facade.deleteItems,
  moveItems: facade.moveItems,
  setItemsPinned: facade.setItemsPinned,
  exportAllData: facade.exportAllData,
  replaceAllData: facade.replaceAllData,
  saveCompareSession: facade.saveCompareSession,
  listCompareSessions: facade.listCompareSessions,
} as const;

export type StorageOps = typeof STORAGE_OPS;
export type StorageOp = keyof StorageOps;

export type StorageCallResponse =
  | { ok: true; value: unknown; mutated: boolean }
  | { ok: false; error: string };

// ------------------------------------------------------------
// EXCLUSIVE QUEUE
// ------------------------------------------------------------

let tail: Promise<unknown> = Promise.resolve();

/**
 * Run `task` after every previously queued task has settled. A
 * failing task never blocks the ones behind it. Also used by the
 * legacy migration, so it can never interleave with a storage call.
 */
export function runExclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = tail.then(task, task);
  tail = run.catch(() => undefined);
  return run;
}

// ------------------------------------------------------------
// DISPATCH
// ------------------------------------------------------------

function isStorageOp(op: unknown): op is StorageOp {
  return (
    typeof op === "string" &&
    Object.prototype.hasOwnProperty.call(STORAGE_OPS, op)
  );
}

export function handleStorageCall(
  op: unknown,
  args: unknown,
): Promise<StorageCallResponse> {
  return runExclusive(async (): Promise<StorageCallResponse> => {
    if (!isStorageOp(op)) {
      return { ok: false, error: `Unknown storage operation: ${String(op)}` };
    }
    if (!Array.isArray(args)) {
      return { ok: false, error: `Invalid arguments for ${op}` };
    }

    const before = getCommitCount();
    try {
      const fn = STORAGE_OPS[op] as (...a: unknown[]) => Promise<unknown>;
      const value = await fn(...args);
      return {
        ok: true,
        value: value ?? null,
        mutated: getCommitCount() !== before,
      };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });
}
