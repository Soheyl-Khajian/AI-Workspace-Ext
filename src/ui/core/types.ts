// src/ui/core/types.ts
// ------------------------------------------------------------
// TYPES
// ------------------------------------------------------------

export type OrbPanelId =
  | "projects"
  | "items"
  | "backup"
  | "search"
  | "pack"
  | "welcome"
  | "settings";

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
  /** Insert into the prompt box, or copy as a fallback. "replace"
      (v0.13) replaces what's in the box instead of adding to it. */
  insert: (text: string, mode?: "append" | "replace") => Promise<unknown>;
};
