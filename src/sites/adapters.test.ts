// src/sites/adapters.test.ts
/** @vitest-environment jsdom */
// ------------------------------------------------------------
// SITE ADAPTER CONTRACT — ONE SUITE, THREE SITES
// ------------------------------------------------------------
//
// Every adapter must give the same answers about the same
// conversation. The fixtures are hand-written models of each site
// (see the comment at the top of each), and all three model the
// same exchange, so the expectations below are shared.
// ------------------------------------------------------------

import { beforeEach, describe, expect, it } from "vitest";
import type { SiteConfig } from "./types";
import { createAdapter } from "./createAdapter";
import { chatgptConfig } from "./chatgpt/selectors";
import { claudeConfig } from "./claude/selectors";
import { geminiConfig } from "./gemini/selectors";

import chatgptComplete from "./chatgpt/__fixtures__/complete.html?raw";
import chatgptStreaming from "./chatgpt/__fixtures__/streaming.html?raw";
import claudeComplete from "./claude/__fixtures__/complete.html?raw";
import claudeStreaming from "./claude/__fixtures__/streaming.html?raw";
import geminiComplete from "./gemini/__fixtures__/complete.html?raw";
import geminiStreaming from "./gemini/__fixtures__/streaming.html?raw";

type Case = {
  name: string;
  config: SiteConfig;
  complete: string;
  streaming: string;
  conversationPath: string;
  homePath: string;
  title: string;
};

const CASES: Case[] = [
  {
    name: "ChatGPT",
    config: chatgptConfig,
    complete: chatgptComplete,
    streaming: chatgptStreaming,
    conversationPath: "/c/abc-123",
    homePath: "/",
    title: "Sorting Algorithms Overview",
  },
  {
    name: "Claude",
    config: claudeConfig,
    complete: claudeComplete,
    streaming: claudeStreaming,
    conversationPath: "/chat/abc-123",
    homePath: "/new",
    title: "Sorting basics",
  },
  {
    name: "Gemini",
    config: geminiConfig,
    complete: geminiComplete,
    streaming: geminiStreaming,
    conversationPath: "/app/9d0fed4d48c7562e",
    homePath: "/app",
    // Gemini's tab title is always "Google Gemini": fall back to the
    // first prompt.
    title: "Explain sorting with a list, a table and code.",
  },
];

function load(html: string): void {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  document.replaceChild(
    document.adoptNode(parsed.documentElement),
    document.documentElement,
  );
}

const FIRST_ANSWER_PARTS = [
  "Sorting puts items in order. **Merge sort** is a safe default.",
  "-   Bubble sort: simple\n-   Merge sort: stable",
  "1.  Compare\n2.  Swap",
  "| Algorithm | Average |",
  "| Merge | O(n log n) |",
  "```python\ndef bubble_sort(arr):\n    return sorted(arr)\n```",
  "```javascript\nconst sorted = [3, 1, 2].sort();\nconsole.log(sorted);\n```",
  "In Python, `sorted()` returns a new list.",
];

const CHROME_THAT_MUST_NOT_LEAK = [
  "Copy",
  "Run",
  "Edit",
  "said",
  "Response complete",
  "Export to Sheets",
  "Download",
  "content_copy",
];

describe.each(CASES)("$name adapter", (site) => {
  beforeEach(() => {
    window.history.replaceState({}, "", site.conversationPath);
  });

  describe("on a finished conversation", () => {
    beforeEach(() => load(site.complete));

    it("lists four messages in order, with roles", () => {
      const adapter = createAdapter(site.config);
      expect(adapter.listMessages().map((m) => m.role)).toEqual([
        "user",
        "assistant",
        "user",
        "assistant",
      ]);
    });

    it("reports nothing as streaming", () => {
      const adapter = createAdapter(site.config);
      expect(adapter.listMessages().map((m) => m.isStreaming)).toEqual([
        false,
        false,
        false,
        false,
      ]);
    });

    it("saves the user prompt as plain text", () => {
      const [user] = createAdapter(site.config).listMessages();
      expect(user.toMarkdown()).toBe(
        "Explain sorting with a list, a table and code.",
      );
    });

    it("saves the answer as clean Markdown", () => {
      const answer = createAdapter(site.config).listMessages()[1];
      const md = answer.toMarkdown();
      for (const part of FIRST_ANSWER_PARTS) expect(md).toContain(part);
      for (const chrome of CHROME_THAT_MUST_NOT_LEAK)
        expect(md).not.toContain(chrome);
    });

    it("finds both code blocks with language and line breaks", () => {
      const answer = createAdapter(site.config).listMessages()[1];
      expect(
        answer.codeBlocks().map(({ code, language }) => ({ code, language })),
      ).toEqual([
        { code: "def bubble_sort(arr):\n    return sorted(arr)", language: "python" },
        {
          code: "const sorted = [3, 1, 2].sort();\nconsole.log(sorted);",
          language: "javascript",
        },
      ]);
    });

    it("resolves the message and code block under a hovered element", () => {
      const adapter = createAdapter(site.config);
      const answer = adapter.listMessages()[1];
      const insideText = answer.el.querySelector("li, p")!;
      expect(adapter.messageAt(insideText)?.el).toBe(answer.el);

      const block = answer.codeBlocks()[0];
      const insideCode = block.el.querySelector("pre, code, .cm-line")!;
      const hit = adapter.codeBlockAt(insideCode);
      expect(hit?.message.el).toBe(answer.el);
      expect(hit?.block.language).toBe("python");
    });

    it("returns null outside any message", () => {
      const adapter = createAdapter(site.config);
      expect(adapter.messageAt(adapter.composer()!)).toBeNull();
      expect(adapter.codeBlockAt(document.body)).toBeNull();
    });

    it("finds the prompt box", () => {
      const composer = createAdapter(site.config).composer();
      expect(composer?.getAttribute("contenteditable")).toBe("true");
    });

    it("inserts into the prompt box it found", async () => {
      const adapter = createAdapter(site.config);
      const composer = adapter.composer()!;
      // Stand in for the site's editor: accept pasted text.
      composer.addEventListener("paste", (event) => {
        event.preventDefault();
        const text = (event as ClipboardEvent).clipboardData?.getData("text/plain");
        composer.append(document.createTextNode(text ?? ""));
      });
      expect(await adapter.insertIntoComposer("Context pack")).toBe("inserted");
      expect(composer.textContent).toContain("Context pack");
    });

    it("knows the conversation title and URL", () => {
      const { title, url } = createAdapter(site.config).conversation();
      expect(title).toBe(site.title);
      expect(url).toContain(site.conversationPath);
    });

    it("tells conversation pages from other pages", () => {
      const adapter = createAdapter(site.config);
      expect(adapter.isConversationPage()).toBe(true);
      window.history.replaceState({}, "", site.homePath);
      expect(adapter.isConversationPage()).toBe(false);
    });
  });

  describe("while a reply is being written", () => {
    beforeEach(() => load(site.streaming));

    it("flags only the last assistant message as streaming", () => {
      const messages = createAdapter(site.config).listMessages();
      expect(messages.map((m) => [m.role, m.isStreaming])).toEqual([
        ["user", false],
        ["assistant", false],
        ["user", false],
        ["assistant", true],
      ]);
    });

    it("still reads the partial text", () => {
      const last = createAdapter(site.config).listMessages().at(-1)!;
      expect(last.toMarkdown()).toBe(
        "Sorting is one of the oldest problems in computing, and",
      );
    });
  });
});
