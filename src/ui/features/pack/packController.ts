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
import { setProjectInstructions } from "../../../storage";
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
};

export type PackController = {
  saveInstructions: (projectId: string, text: string) => Promise<void>;
  copy: (text: string) => Promise<void>;
  insertHere: (text: string) => Promise<void>;
  newChat: (site: SiteId, text: string) => Promise<void>;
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

  async function insertHere(text: string): Promise<void> {
    if (nothingToSend(text)) return;
    if (deps.chat) await deps.chat.insert(text);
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

  return { saveInstructions, copy, insertHere, newChat };
}
