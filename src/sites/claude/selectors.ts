// src/sites/claude/selectors.ts
// ------------------------------------------------------------
// CLAUDE (claude.ai) — observed November 2026
// ------------------------------------------------------------
//
// When Claude changes its page, THIS file is what changes.
//
// Hooks observed on the live site:
// - user message:      [data-testid="user-message"]
// - assistant message: [data-testid="assistant-message"]
//   (also marked data-cds="UserMessage" / "AssistantMessage")
// - streaming:         [data-is-streaming="true"] on the message row
//                      ("false" when done)
// - code block:        an element with aria-label="<language> code"
// - prompt box:        [data-cds="ChatComposerEditor"] [contenteditable]
// - send button:       button[data-testid="chat-input-send"] (Dec 2026)
//
// Not observed (known gap): how the "thinking" summary is marked.
// The generic patterns below are a guess; the dev adapter check
// shows whether thinking text leaks into saved messages.
// ------------------------------------------------------------

import type { SiteConfig } from "../types";
import { codeText } from "../text";

const USER = '[data-testid="user-message"], [data-cds="UserMessage"]';
const ASSISTANT =
  '[data-testid="assistant-message"], [data-cds="AssistantMessage"]';

export const claudeConfig: SiteConfig = {
  site: "claude",

  messageSchemes: [
    '[data-testid="user-message"], [data-testid="assistant-message"]',
    '[data-cds="UserMessage"], [data-cds="AssistantMessage"]',
  ],

  roleOf(el) {
    if (el.matches(USER)) return "user";
    if (el.matches(ASSISTANT)) return "assistant";
    return null;
  },

  isStreaming(el) {
    const flag =
      el.closest("[data-is-streaming]") ??
      el.querySelector("[data-is-streaming]");
    return flag?.getAttribute("data-is-streaming") === "true";
  },

  codeBlock: '[aria-label$=" code"]',

  codeOf(block) {
    const label = block.getAttribute("aria-label") ?? "";
    const codeEl = block.querySelector("code") ?? block.querySelector("pre");
    return {
      code: codeEl ? codeText(codeEl) : "",
      language: label.replace(/\s*code$/i, "").trim().toLowerCase() || undefined,
    };
  },

  exclude: [
    '[data-testid="message-actions"]',
    '[data-testid="user-message-actions"]',
    '[data-cds="MessageActions"]',
    '[data-cds="TurnStatus"]',
    "[role='toolbar']",
    "[role='status']",
    '[data-testid*="thinking" i]',
    '[class*="thinking" i]',
    "details",
  ],

  composer: [
    "[data-cds='ChatComposerEditor'] [contenteditable='true']",
    "[data-composer-editor] [contenteditable='true']",
    ".ProseMirror[contenteditable='true']",
    "[contenteditable='true'][role='textbox']",
  ],

  sendButton: [
    'button[data-testid="chat-input-send"]',
    'button[aria-label="Send message"]',
  ],

  conversationPath: /^\/chat\/[^/]+/,

  title(doc) {
    return doc.title.replace(/\s*[-|]\s*Claude\s*$/i, "");
  },
};
