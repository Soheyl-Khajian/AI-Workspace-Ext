// src/sites/createAdapter.ts
// ------------------------------------------------------------
// SHARED ADAPTER LOGIC
// ------------------------------------------------------------
//
// Turns a SiteConfig (selectors + tiny site functions) into a
// SiteAdapter. All the "how do we walk a chat page" logic lives here
// once, so the three sites cannot drift apart in behaviour.
//
// Rules:
// - messages come from ONE marker scheme (the first in
//   config.messageSchemes that matches the page), and a match that
//   contains another match is a container, not a message
// - code blocks are the OUTERMOST matches of config.codeBlock inside a
//   message (a block's inner <pre>/<code> is part of it)
// - read-only: adapters never modify the page
// ------------------------------------------------------------

import type {
  ChatCodeBlock,
  ChatMessage,
  InsertResult,
  SiteAdapter,
  SiteConfig,
} from "./types";
import { htmlToMarkdown } from "./htmlToMarkdown";
import { insertIntoEditor, type InsertMode } from "./insertIntoEditor";
import { SITE_LABELS } from "../models/site";
import { titleFrom } from "./text";

function outermost(el: Element | null, selector: string): Element | null {
  let match = el?.closest(selector) ?? null;
  while (match) {
    const higher: Element | null =
      match.parentElement?.closest(selector) ?? null;
    if (!higher) break;
    match = higher;
  }
  return match;
}

function outermostAll(root: ParentNode, selector: string): Element[] {
  return Array.from(root.querySelectorAll(selector)).filter(
    (el) => !el.parentElement?.closest(selector),
  );
}

export function createAdapter(
  config: SiteConfig,
  doc: Document = document,
): SiteAdapter {
  function codeBlocksIn(content: Element): ChatCodeBlock[] {
    return outermostAll(content, config.codeBlock).map((el) => ({
      el,
      ...config.codeOf(el),
    }));
  }

  function toMessage(el: Element): ChatMessage | null {
    const role = config.roleOf(el);
    if (role === null) return null;
    const content = config.contentOf?.(el, role) ?? el;
    return {
      el,
      contentEl: content,
      role,
      isStreaming: role === "assistant" && config.isStreaming(el),
      codeBlocks: () => codeBlocksIn(content),
      toMarkdown: () =>
        htmlToMarkdown(content, {
          codeBlocks: codeBlocksIn(content),
          exclude: config.exclude,
        }),
    };
  }

  /** The first marker scheme with any match on the page, or null. */
  function activeScheme(): string | null {
    return config.messageSchemes.find((s) => doc.querySelector(s) !== null) ?? null;
  }

  /**
   * A match that CONTAINS another match is a container (e.g. a thread
   * wrapper that happens to carry the same marker), never a message.
   * Treating it as one made the whole conversation a single "message".
   */
  const isContainer = (el: Element, scheme: string) => el.querySelector(scheme) !== null;

  function messageAt(target: Element): ChatMessage | null {
    const scheme = activeScheme();
    if (!scheme) return null;
    const el = target.closest(scheme);
    if (!el || isContainer(el, scheme)) return null;
    return toMessage(el);
  }

  function listMessages(): ChatMessage[] {
    const scheme = activeScheme();
    if (!scheme) return [];
    return Array.from(doc.querySelectorAll(scheme))
      .filter((el) => !isContainer(el, scheme))
      .map(toMessage)
      .filter((m): m is ChatMessage => m !== null);
  }

  function codeBlockAt(target: Element) {
    const blockEl = outermost(target, config.codeBlock);
    if (!blockEl) return null;
    const message = messageAt(blockEl);
    if (!message) return null;
    const block = message.codeBlocks().find((b) => b.el === blockEl);
    return block ? { message, block } : null;
  }

  function conversation() {
    let title = config.title(doc).trim();
    if (!title || title === SITE_LABELS[config.site]) {
      // Untitled (new or incognito) chat: name it after its first prompt.
      const first = listMessages().find((m) => m.role === "user");
      title = first ? titleFrom(first.toMarkdown()) : "";
    }
    return {
      title: title || `${SITE_LABELS[config.site]} conversation`,
      url: doc.location?.href ?? "",
    };
  }

  function composer(): HTMLElement | null {
    for (const selector of config.composer) {
      const el = doc.querySelector<HTMLElement>(selector);
      if (el) return el;
    }
    return null;
  }

  async function insertIntoComposer(
    text: string,
    mode: InsertMode = "append",
  ): Promise<InsertResult> {
    const editor = composer();
    if (!editor) return "no-composer";
    return (await insertIntoEditor(editor, text, mode)) ? "inserted" : "failed";
  }

  function composerHasText(): boolean {
    return (composer()?.textContent ?? "").trim().length > 0;
  }

  return {
    site: config.site,
    messageAt,
    codeBlockAt,
    listMessages,
    isConversationPage: () =>
      config.conversationPath.test(doc.location?.pathname ?? ""),
    conversation,
    composer,
    insertIntoComposer,
    composerHasText,
  };
}
