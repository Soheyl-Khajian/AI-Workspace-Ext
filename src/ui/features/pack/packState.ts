// src/ui/features/pack/packState.ts
// ------------------------------------------------------------
// CONTEXT PACK RUNTIME STATE (v0.11)
// ------------------------------------------------------------
//
// Responsibility:
// - session-only facts about the pack view that must survive
//   re-renders: the ↑ ↓ order per project, the half-typed
//   instructions per project, and whether the preview is open
//
// IMPORTANT:
// - runtime memory only: the order is deliberately per SESSION (agreed
//   in the v0.11 design); instructions persist only once saved
// - NO storage, NO DOM, NO rendering
// ------------------------------------------------------------

const sessionOrders = new Map<string, string[]>();
const instructionDrafts = new Map<string, string>();
let previewOpen = false;

export function getSessionOrder(projectId: string): string[] {
  return sessionOrders.get(projectId) ?? [];
}

export function setSessionOrder(projectId: string, order: string[]): void {
  sessionOrders.set(projectId, order);
}

/** The unsaved instructions for a project, or undefined if none. */
export function getInstructionsDraft(projectId: string): string | undefined {
  return instructionDrafts.get(projectId);
}

export function setInstructionsDraft(projectId: string, text: string): void {
  instructionDrafts.set(projectId, text);
}

export function clearInstructionsDraft(projectId: string): void {
  instructionDrafts.delete(projectId);
}

export function isPreviewOpen(): boolean {
  return previewOpen;
}

export function setPreviewOpen(open: boolean): void {
  previewOpen = open;
}

/** Test seam and import reset: drop all pack session state. */
export function resetPackState(): void {
  sessionOrders.clear();
  instructionDrafts.clear();
  previewOpen = false;
}
