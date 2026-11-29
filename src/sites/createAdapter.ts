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
// - a message element is the OUTERMOST element matching
//   config.message, so a site that marks a message twice (wrapper and
//   inner part) still yields one message covering the whole thing
// - code blocks are likewise outermost matches of config.codeBlock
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
import { insertIntoEditor } from "./insertIntoEditor";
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

  function messageAt(target: Element): ChatMessage | null {
    const el = outermost(target, config.message);
    return el ? toMessage(el) : null;
  }

  function listMessages(): ChatMessage[] {
    return outermostAll(doc, config.message)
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

  async function insertIntoComposer(text: string): Promise<InsertResult> {
    const editor = composer();
    if (!editor) return "no-composer";
    return (await insertIntoEditor(editor, text)) ? "inserted" : "failed";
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
  };
}
