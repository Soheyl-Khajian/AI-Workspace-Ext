// src/ui/features/items/itemsTrimState.ts
// ------------------------------------------------------------
// TRIM MODE STATE (v0.12)
// ------------------------------------------------------------
//
// Responsibility:
// - which conversation item is being trimmed, and which of its
//   messages are marked for removal, so a re-render mid-trim loses
//   nothing (the panel rebuilds from this, never from the DOM)
//
// IMPORTANT:
// - runtime memory only; one item trims at a time
// - indices refer to parseTranscript(...).messages of the text that
//   was in the item's content field when trimming started
// ------------------------------------------------------------

type TrimState = { itemId: string; removed: Set<number> } | null;

let state: TrimState = null;

export function startTrim(itemId: string): void {
  state = { itemId, removed: new Set() };
}

export function getTrimmingItemId(): string | null {
  return state?.itemId ?? null;
}

export function toggleTrimRemoved(index: number): void {
  if (!state) return;
  if (state.removed.has(index)) state.removed.delete(index);
  else state.removed.add(index);
}

export function isTrimRemoved(index: number): boolean {
  return state?.removed.has(index) ?? false;
}

export function getTrimRemovedCount(): number {
  return state?.removed.size ?? 0;
}

export function endTrim(): void {
  state = null;
}
