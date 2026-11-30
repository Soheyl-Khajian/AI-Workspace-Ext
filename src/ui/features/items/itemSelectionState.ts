// src/ui/features/items/itemSelectionState.ts
// ------------------------------------------------------------
// ITEM SELECTION STATE (v0.13: general selection)
// ------------------------------------------------------------
//
// Responsibility:
//
// - own the ephemeral set of SELECTED item IDs: what the selection
//   bar acts on (Move, Pin, Delete) AND what joins the context pack. Before v0.13
//   this was "ticked for the context pack" only.
// - the ANCHOR: the last item toggled, where a shift-click range
//   starts
// - expose toggle / range / all / query / clear over that set
//
// IMPORTANT:
//
// - this is MULTI-select batch marking, NOT navigation
// - distinct from sessionState.selectedItemId, which tracks the single
//   item whose detail panel is open (one-at-a-time, drives navigation)
// - selection is runtime-only (never persisted) and is cleared on
//   project switch
//
// IMPORTANT ARCHITECTURE RULES:
//
// - NO DOM access
// - NO rendering logic
// - NO storage access
// - NO async work
//
// This layer ONLY owns selection state.
// ------------------------------------------------------------

const selectedItemIds = new Set<string>();
let anchorId: string | null = null;

export function toggleItemSelection(id: string): void {
  if (selectedItemIds.has(id)) {
    selectedItemIds.delete(id);
  } else {
    selectedItemIds.add(id);
  }
  anchorId = id;
}

/**
 * Shift-click: select every id from the anchor to `id` in the list's
 * order (both included). Without an anchor in the list, a plain toggle.
 */
export function selectItemRange(id: string, orderedIds: string[]): void {
  const from = anchorId === null ? -1 : orderedIds.indexOf(anchorId);
  const to = orderedIds.indexOf(id);
  if (from === -1 || to === -1) {
    toggleItemSelection(id);
    return;
  }
  const [lo, hi] = from < to ? [from, to] : [to, from];
  for (const rangeId of orderedIds.slice(lo, hi + 1)) selectedItemIds.add(rangeId);
  anchorId = id;
}

/** Select exactly these ids (select-all), or none for []. */
export function setItemSelection(ids: string[]): void {
  selectedItemIds.clear();
  for (const id of ids) selectedItemIds.add(id);
  anchorId = null;
}

/** Forget ids that no longer exist (after a delete or a move). */
export function pruneItemSelection(existingIds: string[]): void {
  const keep = new Set(existingIds);
  for (const id of [...selectedItemIds]) if (!keep.has(id)) selectedItemIds.delete(id);
  if (anchorId !== null && !keep.has(anchorId)) anchorId = null;
}

export function isItemSelected(id: string): boolean {
  return selectedItemIds.has(id);
}

export function getSelectedItemIds(): string[] {
  return [...selectedItemIds];
}

export function getSelectedItemsCount(): number {
  return selectedItemIds.size;
}

export function clearItemSelection(): void {
  selectedItemIds.clear();
  anchorId = null;
}
