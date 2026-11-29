// src/sites/htmlToMarkdown.test.ts
/** @vitest-environment jsdom */
// ------------------------------------------------------------
// HTML -> MARKDOWN CONTRACT
// ------------------------------------------------------------

import { describe, expect, it } from "vitest";
import { htmlToMarkdown } from "./htmlToMarkdown";

function el(html: string): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host;
}

describe("htmlToMarkdown", () => {
  it("converts paragraphs, lists, emphasis, links and inline code", () => {
    const md = htmlToMarkdown(
      el(`
        <p>Use <strong>merge</strong> sort, <em>usually</em>. See <a href="https://example.com">docs</a>.</p>
        <ul><li>One</li><li>Two</li></ul>
        <ol><li>First</li><li>Second</li></ol>
        <p>Call <code>sorted()</code> here.</p>`),
    );
    expect(md).toBe(
      [
        "Use **merge** sort, *usually*. See [docs](https://example.com).",
        "",
        "-   One",
        "-   Two",
        "",
        "1.  First",
        "2.  Second",
        "",
        "Call `sorted()` here.",
      ].join("\n"),
    );
  });

  it("keeps lists tight when each item wraps a <p>, loose when items have several", () => {
    const tight = htmlToMarkdown(el(`<ul><li><p>One</p></li><li><p>Two</p></li></ul>`));
    expect(tight).toBe("-   One\n-   Two");

    const loose = htmlToMarkdown(
      el(`<ul><li><p>One</p><p>More</p></li><li><p>Two</p></li></ul>`),
    );
    expect(loose).toBe("-   One\n\n    More\n\n-   Two");
  });

  it("converts tables to GFM tables", () => {
    const md = htmlToMarkdown(
      el(`<table><thead><tr><th>Algorithm</th><th>Time</th></tr></thead>
          <tbody><tr><td>Merge</td><td>O(n log n)</td></tr></tbody></table>`),
    );
    expect(md).toContain("| Algorithm | Time |");
    expect(md).toContain("| Merge | O(n log n) |");
  });

  it("replaces adapter code blocks with fenced code carrying the language", () => {
    const root = el(`
      <p>Example:</p>
      <div class="site-code-block">
        <div class="header">python <button>Copy</button></div>
        <pre><code><span class="kw">def</span> f(): <span>pass</span></code></pre>
      </div>`);
    const block = root.querySelector(".site-code-block")!;

    const md = htmlToMarkdown(root, {
      codeBlocks: [{ el: block, code: "def f(): pass\n", language: "python" }],
    });

    expect(md).toBe("Example:\n\n```python\ndef f(): pass\n```");
  });

  it("uses the outer block when code blocks are nested", () => {
    const root = el(`<div class="outer"><div class="inner"><pre>x</pre></div></div>`);
    const md = htmlToMarkdown(root, {
      codeBlocks: [
        { el: root.querySelector(".outer")!, code: "outer", language: "js" },
        { el: root.querySelector(".inner")!, code: "inner" },
      ],
    });
    expect(md).toBe("```js\nouter\n```");
  });

  it("writes KaTeX math once, as TeX", () => {
    const md = htmlToMarkdown(
      el(`<p>Merge sort is
        <span class="katex"><span class="katex-mathml"><math><semantics><mrow><mi>n</mi></mrow>
        <annotation encoding="application/x-tex">O(n \\log n)</annotation></semantics></math></span>
        <span class="katex-html" aria-hidden="true">O(n log n)</span></span> fast.</p>`),
    );
    expect(md).toBe("Merge sort is $O(n \\log n)$ fast.");
  });

  it("keeps display math on its own lines", () => {
    const md = htmlToMarkdown(
      el(`<p>Cost:</p><span class="katex-display"><span class="katex"><math><semantics>
          <annotation encoding="application/x-tex">\\sum_{i=1}^{n} i</annotation></semantics></math></span></span>
          <p>Done.</p>`),
    );
    expect(md).toBe("Cost:\n\n$$\\sum_{i=1}^{n} i$$\n\nDone.");
  });

  it("drops buttons, aria-hidden chrome and adapter exclusions", () => {
    const md = htmlToMarkdown(
      el(`<h5 class="label">You said:</h5><p>Hello</p>
          <span aria-hidden="true">icon</span><button>Copy</button>
          <div class="toolbar">Share</div>`),
      { exclude: [".label", ".toolbar"] },
    );
    expect(md).toBe("Hello");
  });

  it("never modifies the page", () => {
    const root = el(`<p>Keep <button>me</button></p><div class="x"><pre>c</pre></div>`);
    const before = root.innerHTML;
    htmlToMarkdown(root, {
      codeBlocks: [{ el: root.querySelector(".x")!, code: "c" }],
      exclude: ["p"],
    });
    expect(root.innerHTML).toBe(before);
  });
});
