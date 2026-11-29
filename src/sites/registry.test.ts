// src/sites/registry.test.ts
/** @vitest-environment jsdom */

import { describe, expect, it } from "vitest";
import { adapterForPage, siteForUrl } from "./registry";
import { languageLabel, titleFrom } from "./text";
import { createAdapter } from "./createAdapter";
import { chatgptConfig } from "./chatgpt/selectors";
import { claudeConfig } from "./claude/selectors";
import chatgptComplete from "./chatgpt/__fixtures__/complete.html?raw";

const pageAt = (hostname: string) =>
  ({ location: { hostname } }) as unknown as Document;

describe("adapterForPage", () => {
  it.each([
    ["chatgpt.com", "chatgpt"],
    ["claude.ai", "claude"],
    ["gemini.google.com", "gemini"],
  ])("picks the %s adapter", (hostname, site) => {
    expect(adapterForPage(pageAt(hostname))?.site).toBe(site);
  });

  it("returns null for other sites", () => {
    expect(adapterForPage(pageAt("example.com"))).toBeNull();
    expect(adapterForPage(pageAt("chat.openai.com"))).toBeNull();
  });
});

describe("siteForUrl", () => {
  it("names the chat site of a page address", () => {
    expect(siteForUrl("https://claude.ai/chat/abc")).toBe("claude");
    expect(siteForUrl("https://gemini.google.com/app/x")).toBe("gemini");
    expect(siteForUrl("https://chatgpt.com/c/1")).toBe("chatgpt");
  });

  it("is undefined for other or malformed addresses", () => {
    expect(siteForUrl("https://example.com/")).toBeUndefined();
    expect(siteForUrl("")).toBeUndefined();
  });
});

describe("titleFrom", () => {
  it("takes the first non-empty line without Markdown markers", () => {
    expect(titleFrom("\n## Big heading\nbody")).toBe("Big heading");
    expect(titleFrom("-   **Bold** item")).toBe("Bold item");
  });

  it("cuts long lines to 60 characters", () => {
    const title = titleFrom("x".repeat(80));
    expect(title).toBe("x".repeat(60) + "...");
  });
});

describe("languageLabel", () => {
  function block(html: string): Element {
    const div = document.createElement("div");
    div.innerHTML = html;
    return div;
  }

  it("reads a short header label, skipping buttons and code", () => {
    expect(languageLabel(block(`<button>Copy</button><span>C++</span><pre>int x;</pre>`))).toBe("c++");
  });

  it("ignores text that doesn't look like a language name", () => {
    expect(languageLabel(block(`<span>Example output below</span><pre>x</pre>`))).toBeUndefined();
  });
});

describe("message detection", () => {
  function page(html: string): void {
    document.body.innerHTML = html;
  }

  // The likely cause of "the button sits at the top of the page": a
  // wrapper carrying the same marker became one giant "message".
  it("never treats a wrapper that contains messages as a message", () => {
    page(`
      <div data-testid="assistant-message" id="wrapper">
        <div data-testid="user-message" id="u"><p>Question</p></div>
        <div data-testid="assistant-message" id="a"><p>Answer</p></div>
        <div id="gap">between messages</div>
      </div>`);
    const adapter = createAdapter(claudeConfig);

    expect(adapter.listMessages().map((m) => m.el.id)).toEqual(["u", "a"]);
    expect(adapter.messageAt(document.querySelector("#a p")!)?.el.id).toBe("a");
    expect(adapter.messageAt(document.querySelector("#gap")!)).toBeNull();
  });

  it("falls back to the next marker scheme, without mixing schemes", () => {
    page(`
      <div data-cds="UserMessage" id="u"><p>Question</p></div>
      <div data-cds="AssistantMessage" id="a"><p>Answer</p></div>`);
    expect(createAdapter(claudeConfig).listMessages().map((m) => [m.el.id, m.role])).toEqual([
      ["u", "user"],
      ["a", "assistant"],
    ]);
  });

  it("uses only the first scheme when a page carries both", () => {
    page(`
      <div data-cds="AssistantMessage" id="outer">
        <div data-testid="assistant-message" id="inner"><p>Answer</p></div>
      </div>`);
    expect(createAdapter(claudeConfig).listMessages().map((m) => m.el.id)).toEqual(["inner"]);
  });
});

describe("ChatGPT math", () => {
  it("saves KaTeX formulas once, as TeX", () => {
    const parsed = new DOMParser().parseFromString(chatgptComplete, "text/html");
    document.replaceChild(
      document.adoptNode(parsed.documentElement),
      document.documentElement,
    );
    const last = createAdapter(chatgptConfig).listMessages().at(-1)!;
    expect(last.toMarkdown()).toBe(
      "Quick sort is usually fastest, with $O(n \\log n)$ on average.",
    );
  });
});
