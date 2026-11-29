// src/content/runLegacyMigration.ts
// ------------------------------------------------------------
// LEGACY MIGRATION RUNNER (CONTENT SCRIPT)
// ------------------------------------------------------------
//
// Responsibility:
// - on chatgpt.com only, once: read the pre-v0.9 workspace and hand
//   it to the service worker, which snapshots and merges it (see
//   background/legacyMigration.ts for the decision sequence)
// - on success: announce the mutation locally (auto-backup), tell
//   the UI to reload, and confirm with a toast
//
// IMPORTANT:
// - never throws: a failed migration is logged and retried on the
//   next chatgpt.com load (the flag is only set on success)
// - the fast path is one chrome.storage.local read; the legacy
//   database is not even opened once the flag is set
// ------------------------------------------------------------

import type {
  LegacyMigrateMessage,
  LegacyMigrationResult,
} from "../background/messages";
import { LEGACY_MIGRATION_FLAG_KEY } from "../background/legacyMigration";
import { LEGACY_WORKSPACE_HOSTNAME } from "../background/sites";
import { notifyMutation } from "../storage/mutationEvents";
import { WORKSPACE_CHANGED_EVENT } from "../ui/core/workspaceEvents";
import { showToast } from "../ui/shared/showToast";
import { readLegacyWorkspace } from "./legacyWorkspaceReader";

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;

export async function runLegacyMigration(): Promise<void> {
  if (location.hostname !== LEGACY_WORKSPACE_HOSTNAME) return;

  try {
    const flag = await chrome.storage.local.get(LEGACY_MIGRATION_FLAG_KEY);
    if (flag[LEGACY_MIGRATION_FLAG_KEY] !== undefined) return;

    const snapshot = (await readLegacyWorkspace()) ?? {
      projects: [],
      items: [],
    };

    const message: LegacyMigrateMessage = {
      type: "LEGACY_MIGRATE",
      snapshot: snapshot as LegacyMigrateMessage["snapshot"],
    };
    const result = (await chrome.runtime.sendMessage(message)) as
      | LegacyMigrationResult
      | undefined;

    if (result?.status === "failed") {
      console.error("[AIW] Workspace migration failed:", result.error);
      showToast("Couldn't move your workspace yet. Will retry next time.");
      return;
    }

    if (
      result?.status === "migrated" &&
      result.projectsAdded + result.itemsAdded > 0
    ) {
      notifyMutation();
      document.dispatchEvent(new CustomEvent(WORKSPACE_CHANGED_EVENT));
      showToast(
        `Workspace moved: ${plural(result.projectsAdded, "project")}, ${plural(result.itemsAdded, "item")}`,
      );
    }
  } catch (error) {
    console.error("[AIW] Workspace migration failed:", error);
  }
}
