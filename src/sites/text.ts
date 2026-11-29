// src/sites/text.ts
// Small text helpers shared by adapters and the save workflows.

const TITLE_MAX_LENGTH = 60;

/**
 * A one-line title from free text: the first non-empty line with
 * Markdown markers stripped, cut to 60 characters with "...".
 */
export function titleFrom(text: string, max = TITLE_MAX_LENGTH): string {
  const line =
    text
      .split("\n")
      .map((l) =>
        l
          .replace(/^\s*(#{1,6}\s+|[-*+]\s+|\d+\.\s+|>\s*)/, "")
          .replace(/[*_`]/g, "")
          .trim(),
      )
      .find((l) => l.length > 0) ?? "";
  if (line.length <= max) return line;
  return line.slice(0, max) + "...";
}

/**
 * Text of a code element with its line breaks. Editors that render
 * one element per line (CodeMirror's .cm-line) lose the breaks under
 * textContent, so join those lines explicitly.
 */
export function codeText(el: Element): string {
  const lines = el.querySelectorAll(".cm-line");
  if (lines.length > 0) {
    return Array.from(lines, (line) => line.textContent ?? "").join("\n");
  }
  return el.textContent ?? "";
}

/**
 * A short language label ("Python", "js", "C++") from a code block's
 * header text, or undefined. Reads text OUTSIDE the code itself and
 * outside buttons ("Copy", "Run"), and accepts it only if it looks
 * like a language name.
 */
export function languageLabel(blockEl: Element): string | undefined {
  const walker = blockEl.ownerDocument.createTreeWalker(
    blockEl,
    NodeFilter.SHOW_TEXT,
  );
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || parent.closest("pre, code, button, [role='button']")) continue;
    const text = (node.textContent ?? "").trim();
    if (/^[A-Za-z][A-Za-z0-9+#.\-]{0,19}$/.test(text)) return text.toLowerCase();
  }
  return undefined;
}
