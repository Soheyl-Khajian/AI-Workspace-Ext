// src/ui/features/projects/projectsDraftState.ts
// ------------------------------------------------------------
// PROJECTS DRAFT STATE
// ------------------------------------------------------------
//
// Responsibility:
// - hold in-flight (not yet submitted) text for the
//   create-project form
// - survive wipe-rebuild re-renders: the renderer re-hydrates
//   the input from here instead of losing typed text
//
// IMPORTANT:
//
// - null and "" are DIFFERENT facts:
//   null = "no draft — show the source of truth"
//   ""   = "user deliberately cleared the field — keep it empty"
//   Callers must hydrate with `draft ?? fallback`, never truthiness.
// - runtime-only memory state — NOT persistent storage
// - NO DOM access, NO rendering, NO business orchestration
// ------------------------------------------------------------

// ------------------------------------------------------------
// PRIVATE STATE
// ------------------------------------------------------------

type ProjectsDraftState = {
  createName: string | null;
  // v0.13: "New project…" elsewhere asks for the name field's focus;
  // the panel takes it once.
  focusCreate: boolean;
};

const state: ProjectsDraftState = {
  createName: null,
  focusCreate: false,
};

/** Ask the Projects panel to focus its name field when it shows. */
export function requestCreateProjectFocus(): void {
  state.focusCreate = true;
}

/** Read and clear the request (the panel focuses once). */
export function takeCreateProjectFocus(): boolean {
  const requested = state.focusCreate;
  state.focusCreate = false;
  return requested;
}

// ------------------------------------------------------------
// CREATE-PROJECT DRAFT
// ------------------------------------------------------------

export function getCreateProjectNameDraft(): string | null {
  return state.createName;
}

export function setCreateProjectNameDraft(value: string): void {
  state.createName = value;
}

export function clearCreateProjectNameDraft(): void {
  state.createName = null;
}

// ------------------------------------------------------------
// RESET
// ------------------------------------------------------------

export function resetProjectsDraftState(): void {
  state.createName = null;
  state.focusCreate = false;
}
