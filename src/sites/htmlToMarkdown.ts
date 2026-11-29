// src/sites/htmlToMarkdown.ts
// ------------------------------------------------------------
// HTML -> MARKDOWN (FOR SAVED CHAT MESSAGES)
// ------------------------------------------------------------
//
// Responsibility:
// - turn one rendered chat message into Markdown that reads well
//   when pasted back into any assistant: headings, lists, tables,
//   fenced code blocks WITH their language, inline code, links, math
//
// How:
// 1. clone the message (the page's DOM is never modified)
// 2. replace each code block the adapter found with a plain
//    <pre><code class="language-x"> holding the adapter's raw code,
//    so site-specific code chrome (headers, copy buttons, syntax
//    spans, line numbers) never reaches the output
// 3. replace KaTeX math with its TeX source ($...$ / $$...$$);
//    otherwise every formula comes out three times (MathML, the TeX
//    annotation, and the visual HTML). Done through placeholder
//    tokens, because Turndown would escape the TeX's backslashes.
// 4. drop the adapter's exclusions (buttons, screen-reader labels,
//    toolbars) and anything aria-hidden
// 5. unwrap single-paragraph list items so lists stay tight
// 6. Turndown + GFM (tables, strikethrough) on what remains
//
// IMPORTANT:
// - read-only with respect to the page: clones, never writes
// ------------------------------------------------------------

import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";

export type CodeBlockSource = {
  el: Element;
  code: string;
  language?: string;
};

export type HtmlToMarkdownOptions = {
  /** Code blocks inside `root`, as the site adapter extracted them. */
  codeBlocks?: CodeBlockSource[];
  /** Selectors for UI chrome to drop before converting. */
  exclude?: string[];
};

const ALWAYS_EXCLUDE = [
  "button",
  "svg",
  "style",
  "script",
  "[aria-hidden='true']",
  ".sr-only",
];

let service: TurndownService | null = null;

function getService(): TurndownService {
  if (service) return service;
  service = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    emDelimiter: "*",
    strongDelimiter: "**",
  });
  service.use(gfm);
  return service;
}

/** Child-index path from `root` down to `el`, or null if not inside. */
function pathTo(root: Element, el: Element): number[] | null {
  const path: number[] = [];
  let node: Element = el;
  while (node !== root) {
    const parent = node.parentElement;
    if (!parent) return null;
    path.unshift(Array.prototype.indexOf.call(parent.children, node));
    node = parent;
  }
  return path;
}

function atPath(root: Element, path: number[]): Element | null {
  let node: Element | null = root;
  for (const index of path) {
    node = node?.children[index] ?? null;
  }
  return node;
}

/**
 * Swap each KaTeX formula for a plain placeholder token and return
 * the TeX each token stands for. The TeX cannot go in as text:
 * Turndown escapes backslashes in text, which would turn `\log` into
 * `\\log`. Tokens are letters and digits only, so they survive
 * untouched and are restored after conversion.
 */
function extractMath(clone: Element): string[] {
  const doc = clone.ownerDocument;
  const formulas: string[] = [];
  for (const katex of Array.from(clone.querySelectorAll(".katex"))) {
    // Already removed along with an enclosing formula.
    if (!clone.contains(katex)) continue;
    const tex = katex
      .querySelector('annotation[encoding="application/x-tex"]')
      ?.textContent?.trim();
    if (!tex) continue;
    const display = katex.closest(".katex-display");
    const token = `AIWMATH${formulas.length}X`;
    formulas.push(display ? `\n\n$$${tex}$$\n\n` : `$${tex}$`);
    (display ?? katex).replaceWith(doc.createTextNode(token));
  }
  return formulas;
}

function restoreMath(markdown: string, formulas: string[]): string {
  return markdown.replace(
    /AIWMATH(\d+)X/g,
    (match, index: string) => formulas[Number(index)] ?? match,
  );
}

/**
 * ChatGPT and Gemini wrap every list item's text in a <p>. Turndown
 * reads that as a "loose" list and puts a blank line between items.
 * A list item whose only element child is one <p> is unwrapped, so
 * those lists come out tight, as they look on screen. Items with
 * several paragraphs are left alone: those really are loose.
 */
function tightenListItems(clone: Element): void {
  for (const li of Array.from(clone.querySelectorAll("li"))) {
    const children = Array.from(li.children);
    if (children.length === 1 && children[0].tagName === "P") {
      children[0].replaceWith(...Array.from(children[0].childNodes));
    }
  }
}

export function htmlToMarkdown(
  root: Element,
  options: HtmlToMarkdownOptions = {},
): string {
  const clone = root.cloneNode(true) as Element;
  const doc = clone.ownerDocument;

  // Resolve every code-block position against the ORIGINAL tree
  // first, then swap them in the clone. Paths are resolved before
  // any replacement, so one swap cannot shift another's path; a
  // block nested inside another block is skipped (the outer one
  // already carries its code).
  const resolved = (options.codeBlocks ?? [])
    .map((block) => ({ block, path: pathTo(root, block.el) }))
    .filter(
      (entry): entry is { block: CodeBlockSource; path: number[] } =>
        entry.path !== null && entry.path.length > 0,
    )
    .map(({ block, path }) => ({ block, target: atPath(clone, path) }));

  for (const { block, target } of resolved) {
    // A target no longer inside the clone sat within a block that
    // was already replaced: the outer block carries the code.
    if (!target || !clone.contains(target)) continue;
    const pre = doc.createElement("pre");
    const code = doc.createElement("code");
    if (block.language) code.className = `language-${block.language}`;
    code.textContent = block.code.replace(/\n$/, "");
    pre.append(code);
    target.replaceWith(pre);
  }

  const formulas = extractMath(clone);

  const exclude = [...ALWAYS_EXCLUDE, ...(options.exclude ?? [])].join(",");
  for (const el of Array.from(clone.querySelectorAll(exclude))) {
    el.remove();
  }

  tightenListItems(clone);

  const markdown = getService().turndown(clone as HTMLElement);
  return restoreMath(markdown, formulas)
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
