// src/ui/core/types.ts
// ------------------------------------------------------------
// TYPES
// ------------------------------------------------------------

export type OrbActionId = "projects" | "backup" | "search";

export type OrbPanelId =
  | "projects"
  | "items"
  | "backup"
  | "search"
  | "pack"
  | "welcome";

/**
 * What the panels may do with the chat on this page. Built by the
 * composition root from the site adapter and handed down as a prop,
 * so no panel imports the chat feature (sibling decoupling rule).
 * null on pages without an adapter.
 */
export type ChatBridge = {
  /** "ChatGPT" / "Claude" / "Gemini", for button labels. */
  siteLabel: string;
  /** Is there a conversation on this page to save right now? */
  canSaveConversation: () => boolean;
  saveConversation: () => Promise<void>;
  /** Insert into the prompt box, or copy as a fallback. */
  insert: (text: string) => Promise<unknown>;
};
