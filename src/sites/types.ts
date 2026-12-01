// src/sites/types.ts
// ------------------------------------------------------------
// SITE ADAPTER CONTRACT
// ------------------------------------------------------------
//
// One adapter per chat site. Everything outside src/sites talks to
// chat pages ONLY through SiteAdapter, so a site redesign is fixed
// in that site's selectors.ts and nowhere else.
//
// An adapter is built by createAdapter() from a SiteConfig: the
// config holds the site's selectors and a few tiny site-specific
// functions; createAdapter holds the shared logic.
// ------------------------------------------------------------

import type { SiteId } from "../models/site";
import type { InsertMode } from "./insertIntoEditor";

export type MessageRole = "user" | "assistant";

export type ChatCodeBlock = {
  el: Element;
  code: string;
  language?: string;
};

export type ChatMessage = {
  el: Element;
  /**
   * The element holding the rendered text. Often the same as `el`;
   * narrower when the site wraps messages in a full-width row
   * (Gemini), which matters for placing UI beside the text.
   */
  contentEl: Element;
  role: MessageRole;
  /** True while the assistant is still writing this message. */
  isStreaming: boolean;
  toMarkdown(): string;
  codeBlocks(): ChatCodeBlock[];
};

export type SiteAdapter = {
  site: SiteId;
  /** The message containing `target`, or null. */
  messageAt(target: Element): ChatMessage | null;
  /** The code block containing `target` (and its message), or null. */
  codeBlockAt(
    target: Element,
  ): { message: ChatMessage; block: ChatCodeBlock } | null;
  /** Every message on the page, in document order. */
  listMessages(): ChatMessage[];
  /** Is this page a conversation (as opposed to a home/settings page)? */
  isConversationPage(): boolean;
  conversation(): { title: string; url: string };
  /** The prompt box, or null if it can't be found. */
  composer(): HTMLElement | null;
  /**
   * Put `text` into the prompt box at the caret's end, without
   * sending it. "failed" means the editor didn't take it (callers
   * fall back to the clipboard).
   */
  /** "replace" (v0.13) replaces what's in the box instead of adding. */
  insertIntoComposer(text: string, mode?: InsertMode): Promise<InsertResult>;
  /** Does the prompt box have text in it now? (v0.13) */
  composerHasText(): boolean;
  /**
   * v0.14 (Compare, D16): press the site's Send button for what is in
   * the prompt box. Only Compare calls this, and only after the user
   * clicked "Ask all three". Verified (a new user message appeared or
   * the box emptied) and NEVER retried: "not-sent" may still mean the
   * site is sending, and a second click could send twice.
   */
  send(options?: SendOptions): Promise<SendResult>;
};

export type InsertResult = "inserted" | "no-composer" | "failed";

/** "no-button": no enabled Send button appeared; nothing was clicked. */
export type SendResult = "sent" | "no-button" | "not-sent";

export type SendOptions = {
  /** How long to wait for the Send button to be enabled (ms). */
  buttonWaitMs?: number;
  /** How long to wait for proof that it sent (ms). */
  verifyMs?: number;
};

/**
 * Everything site-specific. Selectors are CSS selector strings; when a
 * site changes, this is the part that changes.
 */
export type SiteConfig = {
  site: SiteId;
  /**
   * How messages are marked, best scheme first. Each entry is ONE
   * marker scheme (e.g. data-testid="user-message" / "assistant-message")
   * as a selector matching both roles. The adapter uses the first
   * scheme that matches anything on the page and never mixes schemes,
   * so a site that marks a message twice can't make a wrapper look like
   * a message.
   */
  messageSchemes: string[];
  roleOf(messageEl: Element): MessageRole | null;
  /** The element holding the message's rendered text (default: the message). */
  contentOf?(messageEl: Element, role: MessageRole): Element | null;
  /** Only asked for assistant messages. */
  isStreaming(messageEl: Element): boolean;
  /** Matches one code block (container, not the inner <code>). */
  codeBlock: string;
  codeOf(blockEl: Element): { code: string; language?: string };
  /** UI chrome inside messages to drop from saved Markdown. */
  exclude: string[];
  /** Candidate selectors for the prompt box, best first. */
  composer: string[];
  /** Candidate selectors for the Send button, best first (v0.14). */
  sendButton: string[];
  /** Matches location.pathname of a conversation page. */
  conversationPath: RegExp;
  /** Conversation title from the page, or "" if the page has none. */
  title(doc: Document): string;
};
