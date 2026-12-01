// src/sites/chatgpt/selectors.ts
// ------------------------------------------------------------
// CHATGPT (chatgpt.com) — observed November 2026
// ------------------------------------------------------------
//
// When ChatGPT changes its page, THIS file is what changes.
//
// Hooks observed on the live site:
// - user message:      [data-user-message-bubble]
// - assistant message: [data-markdown-text-style="assistant-message"]
// - older layout (kept as a fallback): [data-message-author-role]
// - streaming:         [data-talvt-turn-state="in_progress"] on the
//                      turn ("complete" when done); streaming
//                      markdown also carries [data-markdown-animated]
// - code block:        [data-code-block="true"]; the raw code is in
//                      a [data-chatgpt-copy-code] attribute, the
//                      language as a short label in the block header
// - copy exclusions:   [data-markdown-copy="exclude"] marks UI that
//                      ChatGPT itself leaves out of "Copy"
// - prompt box:        form[data-chatgpt-composer] [contenteditable]
// - send button:       button[aria-label="Send"] (Dec 2026; earlier
//                      data-testid="send-button")
// ------------------------------------------------------------

import type { SiteConfig } from "../types";
import { codeText, languageLabel } from "../text";

const TURN_STATE = "[data-talvt-turn-state]";

export const chatgptConfig: SiteConfig = {
  site: "chatgpt",

  messageSchemes: [
    '[data-user-message-bubble], [data-markdown-text-style="assistant-message"]',
    "[data-message-author-role]",
  ],

  roleOf(el) {
    if (el.matches("[data-user-message-bubble]")) return "user";
    if (el.matches('[data-markdown-text-style="assistant-message"]'))
      return "assistant";
    const role = el.getAttribute("data-message-author-role");
    return role === "user" || role === "assistant" ? role : null;
  },

  isStreaming(el) {
    const state =
      el.closest(TURN_STATE)?.getAttribute("data-talvt-turn-state") ??
      el
        .closest("[data-turn-key]")
        ?.querySelector(TURN_STATE)
        ?.getAttribute("data-talvt-turn-state");
    if (state) return state !== "complete";
    return el.querySelector("[data-markdown-animated], .result-streaming") !== null;
  },

  codeBlock: '[data-code-block="true"]',

  codeOf(block) {
    const copy = block
      .querySelector("[data-chatgpt-copy-code]")
      ?.getAttribute("data-chatgpt-copy-code");
    // Without the copy attribute, read the rendered code: a <code>
    // or <pre>, or the CodeMirror editor ChatGPT uses for some blocks.
    const codeEl = block.querySelector("code, pre, .cm-content");
    return {
      code: copy ?? (codeEl ? codeText(codeEl) : ""),
      language: languageLabel(block),
    };
  },

  exclude: [
    '[data-markdown-copy="exclude"]',
    "[data-conversation-role]",
    "[data-code-block-controls]",
    ".turn-action-controls",
    "[role='status']",
  ],

  composer: [
    "form[data-chatgpt-composer] [contenteditable='true']",
    "#prompt-textarea",
    "[contenteditable='true'][role='textbox']",
  ],

  sendButton: [
    'button[data-testid="send-button"]',
    'button[aria-label="Send"]',
    "#composer-submit-button",
  ],

  conversationPath: /^\/(g\/[^/]+\/)?c\/[^/]+/,

  title(doc) {
    return doc.title.replace(/\s*[-|]\s*ChatGPT\s*$/i, "");
  },
};
