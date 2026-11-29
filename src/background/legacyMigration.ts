// src/background/legacyMigration.ts
// ------------------------------------------------------------
// LEGACY WORKSPACE MIGRATION (SERVICE-WORKER SIDE)
// ------------------------------------------------------------
//
// Before v0.9 the workspace lived in IndexedDB on the chatgpt.com
// page origin. Only a content script running on chatgpt.com can
// read it, so that script reads it (content/legacyWorkspaceReader)
// and sends it here. This module decides what happens next:
//
//   1. flag already set            -> "already-done", touch nothing
//   2. normalize the legacy records (see normalizeLegacySnapshot)
//   3. nothing in it               -> set flag, "nothing-to-migrate"
//   4. SAFETY SNAPSHOT of the legacy data into the auto-backup ring
//      (reason "pre-migration"). If that fails: STOP, flag NOT set,
//      the next chatgpt.com load retries. Same rule as import.
//   5. merge into the extension database (facade.mergeWorkspace:
//      non-destructive, existing records win, Inbox folded)
//   6. set the flag (with counts), "migrated"
//
// The legacy database itself is NEVER written or deleted here. It
// stays on chatgpt.com as a rollback path (downgrade to v0.8).
//
// IMPORTANT:
// - every side effect is an injected dependency, so the decision
//   sequence above is unit-tested without chrome.* or IndexedDB
// - the caller runs this inside storageServer.runExclusive, so it
//   can never interleave with a storage call or a second migration
// ------------------------------------------------------------

import type { Item } from "../models/item";
import type { Project } from "../models/project";
import type { BackupDocument } from "../models/backup";
import type { WorkspaceSnapshot } from "../storage/facade";
import type { LegacyMigrationResult } from "./messages";
import { ITEM_TYPES } from "../models/item";

export const LEGACY_MIGRATION_FLAG_KEY = "aiw_legacy_migration";

export type LegacyMigrationFlag = {
  completedAt: number;
  projectsAdded: number;
  itemsAdded: number;
};

export type LegacyMigrationDependencies = {
  readFlag: () => Promise<LegacyMigrationFlag | undefined>;
  writeFlag: (flag: LegacyMigrationFlag) => Promise<void>;
  saveSafetySnapshot: (backup: BackupDocument) => Promise<void>;
  buildBackup: (snapshot: WorkspaceSnapshot) => BackupDocument;
  merge: (
    snapshot: WorkspaceSnapshot,
  ) => Promise<{ projectsAdded: number; itemsAdded: number }>;
  now: () => number;
};

// ------------------------------------------------------------
// NORMALIZATION (PURE)
//
// The legacy store was never validated on the way in, and items
// created before v0.6 predate `type` and `meta` (the v2 schema
// migration only added an index). Normalize them so every migrated
// record satisfies today's model -- and so the pre-migration safety
// snapshot passes parseBackup if it is ever restored.
// ------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function normalizeLegacySnapshot(raw: unknown): WorkspaceSnapshot {
  const source = isRecord(raw) ? raw : {};
  const rawProjects = Array.isArray(source.projects) ? source.projects : [];
  const rawItems = Array.isArray(source.items) ? source.items : [];

  const projects: Project[] = [];
  for (const candidate of rawProjects) {
    if (!isRecord(candidate)) continue;
    if (typeof candidate.id !== "string" || typeof candidate.name !== "string")
      continue;
    const project = { ...candidate } as Project;
    if (typeof project.createdAt !== "number") project.createdAt = 0;
    projects.push(project);
  }

  const items: Item[] = [];
  for (const candidate of rawItems) {
    if (!isRecord(candidate)) continue;
    if (
      typeof candidate.id !== "string" ||
      typeof candidate.projectId !== "string"
    )
      continue;
    const item = { ...candidate } as Item;
    if (!(ITEM_TYPES as readonly string[]).includes(item.type)) {
      item.type = "note";
    }
    if (!isRecord(item.meta)) {
      item.meta = { createdFrom: "manual" };
    }
    if (typeof item.title !== "string") item.title = "";
    if (typeof item.content !== "string") item.content = "";
    if (typeof item.createdAt !== "number") item.createdAt = 0;
    items.push(item);
  }

  return { projects, items };
}

// ------------------------------------------------------------
// MIGRATION WORKFLOW
// ------------------------------------------------------------

export async function migrateLegacyWorkspace(
  raw: unknown,
  deps: LegacyMigrationDependencies,
): Promise<LegacyMigrationResult> {
  try {
    if ((await deps.readFlag()) !== undefined) {
      return { status: "already-done" };
    }

    const legacy = normalizeLegacySnapshot(raw);

    if (legacy.projects.length === 0 && legacy.items.length === 0) {
      await deps.writeFlag({
        completedAt: deps.now(),
        projectsAdded: 0,
        itemsAdded: 0,
      });
      return { status: "nothing-to-migrate" };
    }

    try {
      await deps.saveSafetySnapshot(deps.buildBackup(legacy));
    } catch (error) {
      // Abort unprotected: no merge, no flag -> retried next load.
      return {
        status: "failed",
        error: `Safety snapshot failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      };
    }

    const { projectsAdded, itemsAdded } = await deps.merge(legacy);

    await deps.writeFlag({ completedAt: deps.now(), projectsAdded, itemsAdded });
    return { status: "migrated", projectsAdded, itemsAdded };
  } catch (error) {
    return {
      status: "failed",
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
