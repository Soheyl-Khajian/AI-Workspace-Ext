// src/sites/registry.test.ts
/** @vitest-environment jsdom */

import { describe, expect, it } from "vitest";
import { adapterForPage } from "./registry";
import { languageLabel, titleFrom } from "./text";
import { createAdapter } from "./createAdapter";
import { chatgptConfig } from "./chatgpt/selectors";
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
