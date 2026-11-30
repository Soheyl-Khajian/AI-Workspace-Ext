// src/capture/saveToWorkspace.ts
// ------------------------------------------------------------
// SAVE TO WORKSPACE (SHARED BY EVERY CAPTURE PATH)
// ------------------------------------------------------------
//
// Responsibility:
// - the one rule for WHERE a captured item goes: the selected
//   project, or the Inbox (created on first use) when nothing is
//   selected or the selection is stale
// - create the item, confirm with a toast, and ask the UI to reload
//
// Used by right-click capture (captureHandler) and by the chat-site
// actions (save message / code / conversation).
//
// IMPORTANT:
// - NO DOM access beyond the toast and one document event
// - the reload goes through WORKSPACE_CHANGED_EVENT, which reloads
//   projects AND the selected project's items, so an item saved into
//   the project you're looking at appears immediately
// ------------------------------------------------------------

import type { Project } from "../models/project";
import type { ItemMeta, ItemType } from "../models/item";
import { createItem, deleteItem, getOrCreateProjectByName } from "../storage";
import { INBOX_PROJECT_NAME } from "../storage/mergePlan";
import { getSelectedProjectId } from "../ui/core/sessionState";
import { getProjects } from "../ui/features/projects/projectsState";
import { WORKSPACE_CHANGED_EVENT } from "../ui/core/workspaceEvents";
import { showToast } from "../ui/shared/showToast";

export type SaveRequest = {
  type: ItemType;
  title: string;
  content: string;
  meta: ItemMeta;
};

async function resolveTargetProject(): Promise<Project> {
  const selectedProjectId = getSelectedProjectId();
  if (selectedProjectId !== null) {
    const selected = getProjects().find((p) => p.id === selectedProjectId);
    if (selected) return selected;
  }
  return getOrCreateProjectByName(INBOX_PROJECT_NAME);
}

/** Save one item; resolves with the project it went into. Throws on failure. */
export async function saveToWorkspace(request: SaveRequest): Promise<Project> {
  const target = await resolveTargetProject();
  const item = await createItem(
    target.id,
    request.type,
    request.title,
    request.content,
    request.meta,
  );
  // v0.13: a save is one click, so it gets an Undo.
  showToast(`Saved to ${target.name}`, {
    label: "Undo",
    run: () => {
      void deleteItem(item.id)
        .then(() => {
          showToast("Save undone");
          document.dispatchEvent(new CustomEvent(WORKSPACE_CHANGED_EVENT));
        })
        .catch(() => showToast("Couldn't undo the save."));
    },
  });
  document.dispatchEvent(new CustomEvent(WORKSPACE_CHANGED_EVENT));
  return target;
}
