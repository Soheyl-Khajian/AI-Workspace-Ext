// src/sites/gemini/selectors.ts
// ------------------------------------------------------------
// GEMINI (gemini.google.com) — observed November 2026
// ------------------------------------------------------------
//
// When Gemini changes its page, THIS file is what changes.
//
// Hooks observed on the live site (Angular custom elements):
// - user message:      <user-query>, text in .query-text
// - assistant message: <model-response>, text in <message-content>
// - streaming:         message-content .markdown[aria-busy="true"]
//                      ("false" plus a .response-footer.complete
//                      when done)
// - code block:        <code-block>; language label in
//                      .code-block-decoration, code in
//                      code[data-test-id="code-content"]
// - prompt box:        rich-textarea .ql-editor (a Quill editor)
// - send button:       button[aria-label="Send message"] (Dec 2026)
// ------------------------------------------------------------

import type { SiteConfig } from "../types";
import { codeText, languageLabel } from "../text";

export const geminiConfig: SiteConfig = {
  site: "gemini",

  messageSchemes: ["user-query, model-response"],

  roleOf(el) {
    const tag = el.tagName.toLowerCase();
    if (tag === "user-query") return "user";
    if (tag === "model-response") return "assistant";
    return null;
  },

  contentOf(el, role) {
    return role === "user"
      ? el.querySelector(".query-text")
      : el.querySelector("message-content");
  },

  isStreaming(el) {
    if (el.querySelector('message-content [aria-busy="true"]')) return true;
    const footer = el.querySelector(".response-footer");
    return footer !== null && !footer.classList.contains("complete");
  },

  codeBlock: "code-block",

  codeOf(block) {
    const codeEl =
      block.querySelector('code[data-test-id="code-content"]') ??
      block.querySelector("pre");
    const decoration = block.querySelector(".code-block-decoration");
    return {
      code: codeEl ? codeText(codeEl) : "",
      language: decoration ? languageLabel(decoration) : undefined,
    };
  },

  exclude: [
    ".cdk-visually-hidden",
    ".code-block-decoration",
    ".table-footer",
    "message-actions",
    "sources-list",
    ".response-footer",
    "thinking-overlay",
  ],

  composer: [
    "rich-textarea .ql-editor[contenteditable='true']",
    "rich-textarea [contenteditable='true']",
  ],

  sendButton: [
    'button[aria-label="Send message"]',
    "button.send-button",
  ],

  conversationPath: /^\/(u\/\d+\/)?(app|gem\/[^/]+)\/[^/]+/,

  title(doc) {
    // The tab title is "Google Gemini" for every chat.
    return doc.title === "Google Gemini" ? "" : doc.title;
  },
};
