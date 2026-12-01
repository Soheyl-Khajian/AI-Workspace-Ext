// src/compare/MarkdownView.tsx
// ------------------------------------------------------------
// SAFE MARKDOWN VIEW (v0.14) — the answers in the Compare tab
// ------------------------------------------------------------
//
// Responsibility:
// - show an answer's Markdown readably: headings, paragraphs, lists,
//   fenced code, tables, **bold**, *italic*, `code`
//
// IMPORTANT:
// - builds React elements only: NO innerHTML, so nothing in an answer
//   (HTML, scripts, links) can run or load anything. HTML in an answer
//   shows as text. Links show as text, not as clickable links.
// - small on purpose; anything it doesn't know shows as a paragraph
// ------------------------------------------------------------

import { Fragment, type ReactNode } from "react";

/** Text to highlight in the answer (from the disagreement map). */
export type Mark = { raw: string; kind: "agree" | "differ" | "only" };

/** Wrap every occurrence of a mark's text in plain `text`. */
function marked(text: string, marks: Mark[], keyBase: string): ReactNode[] {
  if (!marks.length) return [text];
  const out: ReactNode[] = [];
  let rest = text;
  let n = 0;
  for (;;) {
    let first: { at: number; mark: Mark } | null = null;
    for (const mark of marks) {
      const at = rest.indexOf(mark.raw);
      if (at >= 0 && (!first || at < first.at || (at === first.at && mark.raw.length > first.mark.raw.length))) {
        first = { at, mark };
      }
    }
    if (!first) break;
    if (first.at > 0) out.push(rest.slice(0, first.at));
    out.push(
      <mark key={`${keyBase}-${n++}`} className={`aiw-map-mark aiw-map-mark--${first.mark.kind}`}>
        {first.mark.raw}
      </mark>,
    );
    rest = rest.slice(first.at + first.mark.raw.length);
  }
  if (rest) out.push(rest);
  return out;
}

export type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "code"; language: string; code: string }
  | { kind: "table"; header: string[]; rows: string[][] }
  | { kind: "rule" };

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

const isTableDivider = (line: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);
const LIST_ITEM = /^\s*([-*+]|\d+[.)])\s+(.*)$/;

/** Markdown -> blocks. Pure, for tests. */
export function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = line.match(/^\s*(```|~~~)\s*([\w+#.-]*)/);
    if (fence) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) code.push(lines[i++]);
      i++; // closing fence (or end)
      blocks.push({ kind: "code", language: fence[2] ?? "", code: code.join("\n") });
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      blocks.push({ kind: "heading", level: heading[1].length, text: heading[2].trim() });
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ kind: "rule" });
      i++;
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      const header = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(cells(lines[i++]));
      blocks.push({ kind: "table", header, rows });
      continue;
    }
    const item = line.match(LIST_ITEM);
    if (item) {
      const ordered = /\d/.test(item[1]);
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(LIST_ITEM);
        if (m) {
          items.push(m[2]);
          i++;
        } else if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && items.length) {
          items[items.length - 1] += ` ${lines[i].trim()}`; // continuation
          i++;
        } else break;
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !LIST_ITEM.test(lines[i]) &&
      !/^(#{1,6})\s/.test(lines[i]) &&
      !/^\s*(```|~~~)/.test(lines[i])
    ) {
      para.push(lines[i++].trim());
    }
    blocks.push({ kind: "paragraph", text: para.join(" ") });
  }
  return blocks;
}

/** Inline Markdown -> React nodes: `code`, **bold**, *italic*, [text](url) as text. */
export function inline(text: string, marks: Mark[] = []): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(`[^`]+`)|(\*\*[^*]+\*\*|__[^_]+__)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(pattern)) {
    const at = match.index ?? 0;
    if (at > last) out.push(...marked(text.slice(last, at), marks, `t${key++}`));
    const token = match[0];
    if (match[1]) out.push(<code key={key++}>{token.slice(1, -1)}</code>);
    else if (match[2]) out.push(<strong key={key++}>{inline(token.slice(2, -2), marks)}</strong>);
    else if (match[3]) out.push(<em key={key++}>{inline(token.slice(1, -1), marks)}</em>);
    else out.push(...marked(token.replace(/^\[([^\]]+)\]\(([^)]+)\)$/, "$1 ($2)"), marks, `l${key++}`));
    last = at + token.length;
  }
  if (last < text.length) out.push(...marked(text.slice(last), marks, `e${key}`));
  return out;
}

export function MarkdownView({ markdown, marks = [] }: { markdown: string; marks?: Mark[] }) {
  return (
    <div className="aiw-md">
      {parseBlocks(markdown).map((block, i) => {
        switch (block.kind) {
          case "heading": {
            const Tag = `h${Math.min(block.level + 2, 6)}` as "h3";
            return <Tag key={i}>{inline(block.text, marks)}</Tag>;
          }
          case "paragraph":
            return <p key={i}>{inline(block.text, marks)}</p>;
          case "list": {
            const Tag = block.ordered ? "ol" : "ul";
            return (
              <Tag key={i}>
                {block.items.map((item, j) => (
                  <li key={j}>{inline(item, marks)}</li>
                ))}
              </Tag>
            );
          }
          case "code":
            return (
              <pre key={i} data-language={block.language || undefined}>
                <code>{block.code}</code>
              </pre>
            );
          case "table":
            return (
              <div key={i} className="aiw-md__table">
                <table>
                  <thead>
                    <tr>
                      {block.header.map((c, j) => (
                        <th key={j}>{inline(c, marks)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, j) => (
                      <tr key={j}>
                        {row.map((c, k) => (
                          <td key={k}>{inline(c, marks)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "rule":
            return <hr key={i} />;
          default:
            return <Fragment key={i} />;
        }
      })}
    </div>
  );
}
