// src/ui/features/chat/chatActions.ts
// ------------------------------------------------------------
// CHAT ACTIONS (SAVE FROM / INSERT INTO A CHAT SITE)
// ------------------------------------------------------------
//
// Responsibility:
// - the three save workflows: one message, one code block, the whole
//   conversation. Each builds a title, Markdown content and chat
//   provenance, then hands off to saveToWorkspace (selected project
//   or Inbox, toast, UI reload)
// - "Insert into chat": put text into the site's prompt box, or copy
//   it to the clipboard when that isn't possible
//
// IMPORTANT:
// - talks to the page ONLY through the SiteAdapter
// - never throws to its callers: failures become a toast
// ------------------------------------------------------------

import type { ChatCodeBlock, ChatMessage, SiteAdapter } from "../../../sites/types";
import type { InsertMode } from "../../../sites/insertIntoEditor";
import type { ItemMeta } from "../../../models/item";
import type { SiteId } from "../../../models/site";
import type {
  OpenChatResult,
  OpenChatWithPackMessage,
} from "../../../background/messages";
import { SITE_LABELS } from "../../../models/site";
import { titleFrom } from "../../../sites/text";
import { saveToWorkspace } from "../../../capture/saveToWorkspace";
import { copyToClipboard } from "../../shared/copyToClipboard";
import { formatTranscript, USER_SPEAKER } from "../../shared/transcript";
import { showToast } from "../../shared/showToast";

function provenance(
  adapter: SiteAdapter,
  createdFrom: ItemMeta["createdFrom"],
): ItemMeta {
  const { title, url } = adapter.conversation();
  return { createdFrom, site: adapter.site, sourceUrl: url, sourceTitle: title };
}

async function guarded(work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch (error) {
    console.error("[AIW] Saving from the chat failed:", error);
    showToast("Couldn't save to workspace");
  }
}

export function saveMessage(adapter: SiteAdapter, message: ChatMessage): Promise<void> {
  return guarded(async () => {
    if (message.isStreaming) {
      showToast("Still writing. Save it when the reply is done.");
      return;
    }
    const content = message.toMarkdown();
    if (!content) {
      showToast("Nothing to save in this message");
      return;
    }
    await saveToWorkspace({
      type: "snippet",
      title: titleFrom(content),
      content,
      meta: provenance(adapter, "message"),
    });
  });
}

export function codeTitle(block: ChatCodeBlock, conversationTitle: string): string {
  const kind = block.language ? `Code (${block.language})` : "Code";
  return titleFrom(`${kind} · ${conversationTitle}`);
}

export function saveCodeBlock(
  adapter: SiteAdapter,
  message: ChatMessage,
  block: ChatCodeBlock,
): Promise<void> {
  return guarded(async () => {
    if (message.isStreaming) {
      showToast("Still writing. Save it when the reply is done.");
      return;
    }
    if (!block.code.trim()) {
      showToast("Nothing to save in this code block");
      return;
    }
    const meta = provenance(adapter, "code");
    await saveToWorkspace({
      type: "snippet",
      title: codeTitle(block, meta.sourceTitle ?? ""),
      content: "```" + (block.language ?? "") + "\n" + block.code.replace(/\n$/, "") + "\n```",
      meta,
    });
  });
}

/** The whole conversation as one Markdown transcript. */
export function buildTranscript(adapter: SiteAdapter, messages: ChatMessage[]): string {
  const { title, url } = adapter.conversation();
  const assistant = SITE_LABELS[adapter.site];
  // The format itself is defined once, in ui/shared/transcript.ts,
  // which Split and Trim (v0.12) parse back.
  return formatTranscript({
    header: `# ${title}\n\nSaved from ${assistant} · ${url}`,
    messages: messages.flatMap((message) => {
      const markdown = message.toMarkdown();
      if (!markdown) return [];
      const body = message.isStreaming
        ? `${markdown}\n\n*(still being written when saved)*`
        : markdown;
      const speaker = message.role === "user" ? USER_SPEAKER : assistant;
      return [{ role: message.role, speaker, body }];
    }),
  });
}

export function saveConversation(adapter: SiteAdapter): Promise<void> {
  return guarded(async () => {
    const messages = adapter.listMessages();
    if (messages.length === 0) {
      showToast("No messages found on this page");
      return;
    }
    const meta = provenance(adapter, "conversation");
    await saveToWorkspace({
      type: "conversation",
      title: titleFrom(meta.sourceTitle ?? ""),
      content: buildTranscript(adapter, messages),
      meta,
    });
  });
}

/**
 * Put `text` into the chat's prompt box. Falls back to the clipboard
 * when there's no adapter, no prompt box, or the editor didn't take
 * it. Resolves with what happened, for the caller's UI.
 *
 * v0.13: "append" adds after what's there; when the box wasn't empty,
 * the toast offers "Replace instead". "replace" leaves only `text`
 * (Ctrl+Z in the box brings the old text back). Nothing is sent.
 */
export async function insertIntoChat(
  adapter: SiteAdapter | null,
  text: string,
  mode: InsertMode = "append",
): Promise<"inserted" | "copied" | "failed"> {
  const hadText = adapter?.composerHasText() ?? false;
  const result = adapter ? await adapter.insertIntoComposer(text, mode) : "no-composer";
  if (result === "inserted") {
    if (mode === "replace") {
      showToast(hadText ? "Replaced what was in the prompt box" : "Inserted into the chat");
    } else if (hadText) {
      showToast("Added to your message", {
        label: "Replace instead",
        run: () => void insertIntoChat(adapter, text, "replace"),
      });
    } else {
      showToast("Inserted into the chat");
    }
    return "inserted";
  }
  if (await copyToClipboard(text)) {
    showToast("Couldn't reach the prompt box, so it's copied. Paste with Ctrl+V.");
    return "copied";
  }
  showToast("Couldn't insert or copy the text");
  return "failed";
}

/**
 * Open a new chat on `site` in a new tab, with `text` waiting in its
 * prompt box (v0.11). The service worker carries the text across
 * tabs (background/pendingPacks.ts); the new tab inserts it and never
 * sends it. Throws with a readable message if the tab couldn't open.
 */
export async function openNewChatWithPack(site: SiteId, text: string): Promise<void> {
  const message: OpenChatWithPackMessage = { type: "OPEN_CHAT_WITH_PACK", site, text };
  const result = (await chrome.runtime.sendMessage(message)) as OpenChatResult | undefined;
  if (!result) throw new Error("The extension didn't answer. Reload this page.");
  if (!result.ok) throw new Error(result.error);
}
