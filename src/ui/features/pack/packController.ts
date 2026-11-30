// src/ui/features/pack/packController.ts
// ------------------------------------------------------------
// CONTEXT PACK CONTROLLER (v0.11)
// ------------------------------------------------------------
//
// Responsibility:
// - the pack view's async workflows: save instructions, copy the
//   pack, insert it into this chat, open a new chat with it
//
// IMPORTANT ARCHITECTURE RULES:
// - NO DOM access, NO rendering
// - everything outside this feature is INJECTED by the composition
//   root (reloading projects, the chat bridge, opening a new chat),
//   so the pack feature imports no sibling feature
// ------------------------------------------------------------

import type { SiteId } from "../../../models/site";
import type { ChatBridge } from "../../core/types";
import {
  listItemsByProject,
  listProjects,
  setProjectInstructions,
} from "../../../storage";
import { buildPack, packOrder } from "./buildPack";
import { copyToClipboard } from "../../shared/copyToClipboard";
import { toErrorMessage } from "../../shared/toErrorMessage";
import { clearInstructionsDraft } from "./packState";

export type PackControllerDependencies = {
  notify: (message: string) => void;
  onStateChange: () => void;
  /** Reload projects so saved instructions show everywhere. */
  reloadProjects: () => Promise<void>;
  /** Insert into the prompt box on this page; null without an adapter. */
  chat: ChatBridge | null;
  /** Open a new chat on `site` with `text` waiting in its prompt box. */
  openNewChat: (site: SiteId, text: string) => Promise<void>;
  /** Remember / recall the project whose pack was last built (v0.12). */
  setLastProjectId: (projectId: string) => Promise<void>;
  getLastProjectId: () => Promise<string | null>;
  /** Show the Projects panel (when there's no pack to insert yet). */
  openProjects: () => void;
};

export type PackController = {
  saveInstructions: (projectId: string, text: string) => Promise<void>;
  copy: (text: string) => Promise<void>;
  insertHere: (text: string, mode?: "append" | "replace") => Promise<void>;
  newChat: (site: SiteId, text: string) => Promise<void>;
  /** The pack view was shown for this project (remembered for Alt+Shift+L). */
  remember: (projectId: string) => void;
  /**
   * Alt+Shift+L (v0.12): put the last-built project's STANDING context
   * (instructions + pinned items; ticks belong to the open panel) in
   * this chat's prompt box. Nothing is sent.
   */
  insertLastPack: () => Promise<void>;
};

export function createPackController(deps: PackControllerDependencies): PackController {
  const nothingToSend = (text: string) => {
    if (text.trim()) return false;
    deps.notify("The pack is empty: pin or tick items, or write instructions");
    return true;
  };

  async function saveInstructions(projectId: string, text: string): Promise<void> {
    try {
      await setProjectInstructions(projectId, text);
    } catch (error) {
      // Keep the draft: the text the user typed must not be lost.
      deps.notify(toErrorMessage(error, "Couldn't save the instructions."));
      return;
    }
    clearInstructionsDraft(projectId);
    await deps.reloadProjects();
    deps.onStateChange();
  }

  async function copy(text: string): Promise<void> {
    if (nothingToSend(text)) return;
    deps.notify(
      (await copyToClipboard(text))
        ? "Context pack copied to clipboard"
        : "Couldn't copy to clipboard",
    );
  }

  async function insertHere(text: string, mode: "append" | "replace" = "append"): Promise<void> {
    if (nothingToSend(text)) return;
    if (deps.chat) await deps.chat.insert(text, mode);
    else await copy(text);
  }

  async function newChat(site: SiteId, text: string): Promise<void> {
    if (nothingToSend(text)) return;
    try {
      await deps.openNewChat(site, text);
    } catch (error) {
      deps.notify(toErrorMessage(error, "Couldn't open a new chat."));
    }
  }

  function remember(projectId: string): void {
    void deps.setLastProjectId(projectId).catch(() => {});
  }

  async function insertLastPack(): Promise<void> {
    try {
      const projectId = await deps.getLastProjectId();
      const project = projectId
        ? (await listProjects()).find((p) => p.id === projectId)
        : undefined;
      if (!project) {
        deps.openProjects();
        deps.notify(
          "Pick a project first; then Alt+Shift+L puts its pack in any chat",
        );
        return;
      }
      const items = await listItemsByProject(project.id);
      const text = buildPack({
        projectName: project.name,
        instructions: project.instructions,
        items: packOrder(items, []),
      });
      if (!text) {
        deps.notify(`"${project.name}" has no instructions or pinned items yet`);
        return;
      }
      await insertHere(text);
    } catch (error) {
      deps.notify(toErrorMessage(error, "Couldn't insert the pack."));
    }
  }

  return { saveInstructions, copy, insertHere, newChat, remember, insertLastPack };
}
