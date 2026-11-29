// src/ui/features/pack/buildPack.ts
// ------------------------------------------------------------
// CONTEXT PACK (v0.11): WHAT GOES IN, IN WHAT ORDER, AS WHAT TEXT
// ------------------------------------------------------------
//
// Responsibility (all PURE: inputs -> outputs, no DOM, no state, no
// storage, no clock):
// - packOrder: which items are in the pack and in which order
//     pinned items first (oldest first), then ticked items in the
//     order they were ticked; a session order from the ↑ ↓ buttons
//     overrides that for the items it names
// - buildPack: the Markdown text a model reads
// - estimateTokens / packSizeLevel: the rough size shown live
//
// Pack format (agreed in the v0.11 design):
//
//   Here is context for this conversation, from my project "X".
//
//   ## Instructions
//   …
//
//   ## Context
//
//   ### Title (type)
//   …
//
// - one neutral opening line (no product name) so the model knows
//   what the block is
// - YOUR order, not grouped by type; the type rides in each heading
// - empty sections are left out
// ------------------------------------------------------------

import type { Item } from "../../../models/item";

// ------------------------------------------------------------
// ORDER
// ------------------------------------------------------------

export function packOrder(
  projectItems: Item[],
  tickedIds: string[],
  sessionOrder: string[] = [],
): Item[] {
  const byId = new Map(projectItems.map((item) => [item.id, item]));

  const pinned = projectItems
    .filter((item) => item.pinned === true)
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const pinnedIds = new Set(pinned.map((item) => item.id));
  const ticked = tickedIds
    .filter((id) => !pinnedIds.has(id))
    .map((id) => byId.get(id))
    .filter((item): item is Item => item !== undefined);

  const defaultOrder = [...pinned, ...ticked];
  const included = new Set(defaultOrder.map((item) => item.id));

  // Session moves first (for items still in the pack), then anything
  // newly included, in the default order.
  const ordered = sessionOrder
    .filter((id) => included.has(id))
    .map((id) => byId.get(id)!);
  const placed = new Set(ordered.map((item) => item.id));
  for (const item of defaultOrder) {
    if (!placed.has(item.id)) ordered.push(item);
  }
  return ordered;
}

/** The order after moving `id` one step up (-1) or down (+1). */
export function moveInOrder(order: string[], id: string, step: -1 | 1): string[] {
  const index = order.indexOf(id);
  const target = index + step;
  if (index < 0 || target < 0 || target >= order.length) return order;
  const next = [...order];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

// ------------------------------------------------------------
// TEXT
// ------------------------------------------------------------

export function buildPack(input: {
  projectName: string;
  instructions?: string;
  items: Item[];
}): string {
  const instructions = input.instructions?.trim() ?? "";
  if (!instructions && input.items.length === 0) return "";

  const parts = [
    `Here is context for this conversation, from my project "${input.projectName}".`,
  ];

  if (instructions) {
    parts.push("## Instructions", instructions);
  }

  if (input.items.length > 0) {
    parts.push("## Context");
    for (const item of input.items) {
      const title = item.title.trim() || "Untitled";
      parts.push(`### ${title} (${item.type})`);
      if (item.content.trim()) parts.push(item.content.trim());
    }
  }

  return parts.join("\n\n");
}

// ------------------------------------------------------------
// SIZE
// ------------------------------------------------------------

export const LARGE_PACK_TOKENS = 8_000;
export const VERY_LARGE_PACK_TOKENS = 32_000;

// Scripts that tokenizers split roughly one token per character.
const DENSE_SCRIPT =
  /[぀-ヿ㐀-䶿一-鿿가-힯豈-﫿]/g;

/**
 * A rough token count: about 4 characters per token for most text,
 * about 1 per character for Chinese, Japanese and Korean. Deliberately
 * an ESTIMATE (no tokenizer download, no network); the UI says so.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  const dense = text.match(DENSE_SCRIPT)?.length ?? 0;
  return Math.ceil(dense + (text.length - dense) / 4);
}

export type PackSizeLevel = "ok" | "large" | "very-large";

export function packSizeLevel(tokens: number): PackSizeLevel {
  if (tokens > VERY_LARGE_PACK_TOKENS) return "very-large";
  if (tokens > LARGE_PACK_TOKENS) return "large";
  return "ok";
}
